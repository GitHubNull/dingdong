package interceptor

import (
	"errors"
	"fmt"
	"net/http"
	"time"

	"goditing-wails/internal/models"
	"goditing-wails/internal/utils/logger"
)

const (
	defaultMappingTTL             = 5 * time.Minute
	defaultMappingCleanupInterval = uint64(256)
	maxMappingCandidateAttempts   = 8
	fallbackScanLimit             = 20
)

var errNoMatchingRequest = errors.New("no matching request found for response")

// requestKey 直接携带 method/url，避免从拼接字符串反解 URL
type requestKey struct {
	method    string
	url       string
	startedAt int64
	seq       uint64
}

func (i *RequestInterceptor) registerRequestMapping(req *http.Request, startedAt time.Time, requestID int64) {
	i.mappingMu.Lock()
	defer i.mappingMu.Unlock()

	if i.requestMapping == nil {
		i.requestMapping = make(map[requestKey]int64)
	}
	if i.mappingTTL <= 0 {
		i.mappingTTL = defaultMappingTTL
	}
	if i.mappingCleanupInterval == 0 {
		i.mappingCleanupInterval = defaultMappingCleanupInterval
	}

	i.mappingSeq++
	key := requestKey{
		method:    req.Method,
		url:       req.URL.String(),
		startedAt: startedAt.UnixNano(),
		seq:       i.mappingSeq,
	}
	i.requestMapping[key] = requestID

	i.requestsSinceMappingCleanup++
	if i.requestsSinceMappingCleanup >= i.mappingCleanupInterval {
		i.requestsSinceMappingCleanup = 0
		i.cleanupMappingsLocked(time.Now())
	}
}

// takeOldestMapping 取走同 method+URL 中最早注册的一条映射，保证同 URL 并发时按 FIFO 匹配
func (i *RequestInterceptor) takeOldestMapping(method, rawURL string) (requestKey, int64, bool) {
	i.mappingMu.Lock()
	defer i.mappingMu.Unlock()

	var best requestKey
	var bestID int64
	found := false

	for key, requestID := range i.requestMapping {
		if key.method != method || key.url != rawURL {
			continue
		}
		if !found ||
			key.startedAt < best.startedAt ||
			(key.startedAt == best.startedAt && key.seq < best.seq) {
			best = key
			bestID = requestID
			found = true
		}
	}

	if found {
		delete(i.requestMapping, best)
	}
	return best, bestID, found
}

func (i *RequestInterceptor) resolveMatchingRequest(req *http.Request, projectID int64) (*models.Request, error) {
	method := req.Method
	rawURL := req.URL.String()

	for attempt := 0; attempt < maxMappingCandidateAttempts; attempt++ {
		key, requestID, ok := i.takeOldestMapping(method, rawURL)
		if !ok {
			break
		}

		// 锁外查库，避免 SQLite I/O 阻塞其他请求
		request, err := i.storage.GetRequest(requestID)
		if err == nil && request != nil {
			return request, nil
		}

		logger.Warn("Discarding unusable request mapping", map[string]interface{}{
			"method":     key.method,
			"url":        key.url,
			"request_id": requestID,
			"error":      errorString(err),
		})
	}

	return i.findFallbackPendingRequest(method, rawURL, projectID)
}

func (i *RequestInterceptor) findFallbackPendingRequest(method, rawURL string, projectID int64) (*models.Request, error) {
	requests, err := i.storage.GetRequestsByProject(projectID, fallbackScanLimit, 0)
	if err != nil {
		logger.Error("Failed to get recent requests", map[string]interface{}{"error": err.Error()})
		return nil, fmt.Errorf("failed to get recent requests: %w", err)
	}

	// 查询结果按时间倒序，持续覆盖后得到窗口内最老的待响应请求
	var candidate *models.Request
	for _, request := range requests {
		if request.Method != method || request.URL != rawURL {
			continue
		}
		existingResp, err := i.storage.GetResponseByRequest(request.ID)
		if err != nil {
			continue
		}
		if existingResp == nil {
			candidate = request
		}
	}

	if candidate == nil {
		return nil, errNoMatchingRequest
	}
	return candidate, nil
}

// CleanupRequestMapping removes old request mappings to prevent memory leaks
func (i *RequestInterceptor) CleanupRequestMapping() {
	i.mappingMu.Lock()
	defer i.mappingMu.Unlock()
	i.cleanupMappingsLocked(time.Now())
}

func (i *RequestInterceptor) cleanupMappingsLocked(now time.Time) {
	ttl := i.mappingTTL
	if ttl <= 0 {
		ttl = defaultMappingTTL
	}
	cutoffTime := now.Add(-ttl).UnixNano()

	for key := range i.requestMapping {
		if key.startedAt < cutoffTime {
			delete(i.requestMapping, key)
		}
	}
}

func errorString(err error) string {
	if err == nil {
		return ""
	}
	return err.Error()
}
