package interceptor

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"sync"
	"testing"
	"time"

	"goditing-wails/internal/models"
	"goditing-wails/internal/storage"
	"goditing-wails/internal/utils/logger"
)

func TestMain(m *testing.M) {
	logger.InitGlobalLogger(logger.Config{Level: logger.ErrorLevel})
	os.Exit(m.Run())
}

func newTestInterceptor(t *testing.T) (*RequestInterceptor, *storage.SQLiteStorage) {
	t.Helper()

	dbPath := filepath.Join(t.TempDir(), "interceptor-test.db")
	st, err := storage.NewSQLiteStorage(storage.Config{DBPath: dbPath})
	if err != nil {
		t.Fatalf("create storage: %v", err)
	}
	t.Cleanup(func() { _ = st.Close() })

	if err := st.EnsureDefaultProject(); err != nil {
		t.Fatalf("ensure default project: %v", err)
	}

	return NewRequestInterceptor(st, 1, 1), st
}

func testRequest(method, rawURL string) *http.Request {
	req := httptest.NewRequest(method, rawURL, nil)
	req.Header.Set("User-Agent", "interceptor-test")
	return req
}

func testResponse() *http.Response {
	return &http.Response{
		StatusCode: http.StatusOK,
		Status:     "200 OK",
		Header:     make(http.Header),
	}
}

type captureRecorder struct {
	mu                     sync.Mutex
	requestIDsByURL        map[string]int64
	responseCountByRequest map[int64]int
}

func newCaptureRecorder() *captureRecorder {
	return &captureRecorder{
		requestIDsByURL:        make(map[string]int64),
		responseCountByRequest: make(map[int64]int),
	}
}

func (r *captureRecorder) recordRequest(req *models.Request) {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.requestIDsByURL[req.URL] = req.ID
}

func (r *captureRecorder) recordResponse(resp *models.Response) {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.responseCountByRequest[resp.RequestID]++
}

func (r *captureRecorder) requestID(rawURL string) int64 {
	r.mu.Lock()
	defer r.mu.Unlock()
	return r.requestIDsByURL[rawURL]
}

func (r *captureRecorder) responseCount(requestID int64) int {
	r.mu.Lock()
	defer r.mu.Unlock()
	return r.responseCountByRequest[requestID]
}

func (r *captureRecorder) respondedRequestCount() int {
	r.mu.Lock()
	defer r.mu.Unlock()
	return len(r.responseCountByRequest)
}

func TestConcurrentUniqueURLs(t *testing.T) {
	ri, _ := newTestInterceptor(t)
	rec := newCaptureRecorder()
	ri.SetIPCCallbacks(rec.recordRequest, rec.recordResponse)

	const n = 100
	var wg sync.WaitGroup
	errCh := make(chan error, n)

	for idx := 0; idx < n; idx++ {
		wg.Add(1)
		go func(idx int) {
			defer wg.Done()

			rawURL := fmt.Sprintf("https://example.com/unique/%d", idx)
			req := testRequest(http.MethodGet, rawURL)
			if err := ri.InterceptRequest(req, nil); err != nil {
				errCh <- fmt.Errorf("intercept request %s: %w", rawURL, err)
				return
			}
			if err := ri.InterceptResponse(req, testResponse(), []byte("ok")); err != nil {
				errCh <- fmt.Errorf("intercept response %s: %w", rawURL, err)
				return
			}

			requestID := rec.requestID(rawURL)
			if requestID == 0 {
				errCh <- fmt.Errorf("request %s was not recorded", rawURL)
				return
			}
			if got := rec.responseCount(requestID); got != 1 {
				errCh <- fmt.Errorf("request %s got %d responses", rawURL, got)
			}
		}(idx)
	}

	wg.Wait()
	close(errCh)
	for err := range errCh {
		t.Error(err)
	}

	if got := rec.respondedRequestCount(); got != n {
		t.Errorf("responses attached to %d requests, want %d", got, n)
	}
}

func TestSameURLFIFO(t *testing.T) {
	ri, _ := newTestInterceptor(t)

	var requestOrder []int64
	var responseOrder []int64
	ri.SetIPCCallbacks(
		func(req *models.Request) { requestOrder = append(requestOrder, req.ID) },
		func(resp *models.Response) { responseOrder = append(responseOrder, resp.RequestID) },
	)

	rawURL := "https://example.com/ordered"
	first := testRequest(http.MethodGet, rawURL)
	second := testRequest(http.MethodGet, rawURL)

	if err := ri.InterceptRequest(first, nil); err != nil {
		t.Fatalf("intercept first request: %v", err)
	}
	if err := ri.InterceptRequest(second, nil); err != nil {
		t.Fatalf("intercept second request: %v", err)
	}

	if err := ri.InterceptResponse(first, testResponse(), []byte("first")); err != nil {
		t.Fatalf("intercept first response: %v", err)
	}
	if err := ri.InterceptResponse(second, testResponse(), []byte("second")); err != nil {
		t.Fatalf("intercept second response: %v", err)
	}

	if len(requestOrder) != 2 || len(responseOrder) != 2 {
		t.Fatalf("unexpected capture counts: requests=%d responses=%d", len(requestOrder), len(responseOrder))
	}
	for idx := range requestOrder {
		if responseOrder[idx] != requestOrder[idx] {
			t.Fatalf("response %d attached to request %d, want %d", idx, responseOrder[idx], requestOrder[idx])
		}
	}
}

func TestConcurrentSameURLNoFatal(t *testing.T) {
	ri, st := newTestInterceptor(t)
	rec := newCaptureRecorder()
	ri.SetIPCCallbacks(rec.recordRequest, rec.recordResponse)

	const n = 100
	rawURL := "https://example.com/same"

	var wg sync.WaitGroup
	errCh := make(chan error, n)

	for idx := 0; idx < n; idx++ {
		wg.Add(1)
		go func() {
			defer wg.Done()

			req := testRequest(http.MethodGet, rawURL)
			if err := ri.InterceptRequest(req, nil); err != nil {
				errCh <- fmt.Errorf("intercept request: %w", err)
				return
			}
			if err := ri.InterceptResponse(req, testResponse(), []byte("ok")); err != nil {
				errCh <- fmt.Errorf("intercept response: %w", err)
			}
		}()
	}

	wg.Wait()
	close(errCh)
	for err := range errCh {
		t.Error(err)
	}

	requests, err := st.GetRequestsByProject(1, n*2, 0)
	if err != nil {
		t.Fatalf("get requests: %v", err)
	}
	if len(requests) != n {
		t.Errorf("stored %d requests, want %d", len(requests), n)
	}

	if got := rec.respondedRequestCount(); got != n {
		t.Errorf("responses attached to %d distinct requests, want %d", got, n)
	}
	for requestID, count := range rec.responseCountByRequest {
		if count != 1 {
			t.Errorf("request %d got %d responses", requestID, count)
		}
	}
}

func TestDisableInterceptReleasesPending(t *testing.T) {
	ri, st := newTestInterceptor(t)
	ri.EnableIntercept()

	const n = 10
	var wg sync.WaitGroup
	errCh := make(chan error, n)

	for idx := 0; idx < n; idx++ {
		wg.Add(1)
		go func(idx int) {
			defer wg.Done()
			req := testRequest(http.MethodGet, fmt.Sprintf("https://example.com/pending/%d", idx))
			if err := ri.InterceptRequest(req, nil); err != nil {
				errCh <- err
			}
		}(idx)
	}

	deadline := time.Now().Add(5 * time.Second)
	for len(ri.GetInterceptQueue()) < n {
		if time.Now().After(deadline) {
			t.Fatalf("intercept queue did not reach %d entries", n)
		}
		time.Sleep(5 * time.Millisecond)
	}

	var readerWG sync.WaitGroup
	readerWG.Add(2)
	go func() {
		defer readerWG.Done()
		for idx := 0; idx < 100; idx++ {
			_ = ri.GetInterceptQueue()
		}
	}()
	go func() {
		defer readerWG.Done()
		for _, intercepted := range ri.GetInterceptQueue() {
			_ = ri.ModifyInterceptedRequest(intercepted.ID, &models.ModifiedRequest{
				Method: http.MethodGet,
				URL:    "https://example.com/modified",
			})
		}
	}()

	ri.DisableIntercept()

	done := make(chan struct{})
	go func() {
		wg.Wait()
		close(done)
	}()
	select {
	case <-done:
	case <-time.After(5 * time.Second):
		t.Fatal("intercepted requests were not released after disabling interception")
	}

	readerWG.Wait()
	close(errCh)
	for err := range errCh {
		t.Error(err)
	}

	if queue := ri.GetInterceptQueue(); len(queue) != 0 {
		t.Errorf("intercept queue still holds %d entries", len(queue))
	}

	requests, err := st.GetRequestsByProject(1, n+1, 0)
	if err != nil {
		t.Fatalf("get requests: %v", err)
	}
	if len(requests) != n {
		t.Errorf("stored %d requests, want %d", len(requests), n)
	}
}

func TestMappingCleanupBounded(t *testing.T) {
	ri, _ := newTestInterceptor(t)
	ri.mappingTTL = time.Minute
	ri.mappingCleanupInterval = 10

	for idx := 0; idx < 100; idx++ {
		req := testRequest(http.MethodGet, fmt.Sprintf("https://example.com/old/%d", idx))
		ri.registerRequestMapping(req, time.Now().Add(-2*time.Minute), int64(idx+1))
	}

	ri.mappingMu.Lock()
	size := len(ri.requestMapping)
	ri.mappingMu.Unlock()
	if size >= 100 {
		t.Fatalf("stale mappings were not cleaned up, size=%d", size)
	}

	ri.CleanupRequestMapping()

	ri.mappingMu.Lock()
	remaining := len(ri.requestMapping)
	ri.mappingMu.Unlock()
	if remaining != 0 {
		t.Errorf("remaining mappings after cleanup: %d", remaining)
	}
}

func TestFallbackWhenMappingMissing(t *testing.T) {
	ri, st := newTestInterceptor(t)

	rawURL := "https://example.com/fallback"
	req := testRequest(http.MethodGet, rawURL)
	stored := &models.Request{
		ProjectID: 1,
		Method:    http.MethodGet,
		URL:       rawURL,
		Host:      req.URL.Host,
		Path:      req.URL.Path,
		Query:     req.URL.RawQuery,
		Headers:   map[string]string{},
		Timestamp: time.Now(),
	}
	if err := st.CreateRequest(stored); err != nil {
		t.Fatalf("create request: %v", err)
	}

	var responseRequestID int64
	ri.SetIPCCallbacks(nil, func(resp *models.Response) {
		responseRequestID = resp.RequestID
	})

	if err := ri.InterceptResponse(req, testResponse(), []byte("ok")); err != nil {
		t.Fatalf("intercept response: %v", err)
	}
	if responseRequestID != stored.ID {
		t.Errorf("response attached to request %d, want %d", responseRequestID, stored.ID)
	}
}
