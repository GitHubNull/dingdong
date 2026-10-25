package replay

import (
	"context"
	"fmt"
	"net/url"
	"sync"
	"time"

	"goditing-wails/internal/models"
	"goditing-wails/internal/storage"

	"github.com/sirupsen/logrus"
)

// ReplayService manages request replay operations
type ReplayService struct {
	storage    *storage.SQLiteStorage
	executor   *RequestExecutor
	sessions   map[string]*SessionManager
	mutex      sync.RWMutex
	
	// Event callbacks
	onProgress func(sessionID string, progress *ProgressInfo)
	onComplete func(sessionID string, result *SessionResult)
}

// ProgressInfo represents replay progress information
type ProgressInfo struct {
	SessionID      string    `json:"session_id"`
	TotalRequests  int       `json:"total_requests"`
	CompletedCount int       `json:"completed_count"`
	SuccessCount   int       `json:"success_count"`
	FailureCount   int       `json:"failure_count"`
	StartTime      time.Time `json:"start_time"`
	EstimatedEnd   time.Time `json:"estimated_end"`
	CurrentSpeed   float64   `json:"current_speed"` // requests per second
}

// SessionResult represents the final result of a replay session
type SessionResult struct {
	SessionID      string        `json:"session_id"`
	Success        bool          `json:"success"`
	TotalRequests  int           `json:"total_requests"`
	SuccessCount   int           `json:"success_count"`
	FailureCount   int           `json:"failure_count"`
	Duration       time.Duration `json:"duration"`
	AverageTime    time.Duration `json:"average_time"`
	TotalBytes     int64         `json:"total_bytes"`
	ErrorSummary   []string      `json:"error_summary"`
}

// ReplayRequest represents a single replay request configuration
type ReplayRequest struct {
	OriginalRequestID int64                 `json:"original_request_id"`
	Method            string                `json:"method"`
	URL               string                `json:"url"`
	Headers           map[string]string     `json:"headers"`
	Body              []byte                `json:"body"`
	Modifications     *RequestModifications `json:"modifications,omitempty"`
}

// RequestModifications represents modifications to apply to the request
type RequestModifications struct {
	Headers map[string]string `json:"headers,omitempty"`
	Body    string            `json:"body,omitempty"`
	URL     string            `json:"url,omitempty"`
	Method  string            `json:"method,omitempty"`
}

// BatchReplayConfig represents configuration for batch replay
type BatchReplayConfig struct {
	Mode            string        `json:"mode"`             // "sequential", "parallel", "burst"
	Concurrency     int           `json:"concurrency"`      // for parallel mode
	Delay           time.Duration `json:"delay"`            // delay between requests
	Timeout         time.Duration `json:"timeout"`          // timeout per request
	FailureStrategy string        `json:"failure_strategy"` // "continue", "stop", "retry"
	RetryCount      int           `json:"retry_count"`      // retry attempts
	RandomOrder     bool          `json:"random_order"`     // randomize request order
}

// NewReplayService creates a new replay service
func NewReplayService(storage *storage.SQLiteStorage) *ReplayService {
	service := &ReplayService{
		storage:  storage,
		executor: NewRequestExecutor(),
		sessions: make(map[string]*SessionManager),
	}
	
	return service
}

// SetProgressCallback sets the progress callback function
func (s *ReplayService) SetProgressCallback(callback func(sessionID string, progress *ProgressInfo)) {
	s.onProgress = callback
}

// SetCompleteCallback sets the completion callback function
func (s *ReplayService) SetCompleteCallback(callback func(sessionID string, result *SessionResult)) {
	s.onComplete = callback
}

// ReplaySingleRequest replays a single request
func (s *ReplayService) ReplaySingleRequest(ctx context.Context, projectID int64, req *ReplayRequest) (*models.ReplayRecord, error) {
	logrus.WithFields(logrus.Fields{
		"project_id": projectID,
		"method":     req.Method,
		"url":        req.URL,
	}).Info("Starting single request replay")

	// Apply modifications if provided
	finalReq := s.applyModifications(req)

	// Execute the request
	result, err := s.executor.ExecuteRequest(ctx, finalReq)
	if err != nil {
		logrus.WithError(err).Error("Failed to execute replay request")
		return nil, fmt.Errorf("failed to execute request: %w", err)
	}

	// Create replay record
	record := &models.ReplayRecord{
		ProjectID:     projectID,
		OriginalReqID: req.OriginalRequestID,
		Method:        finalReq.Method,
		URL:           finalReq.URL,
		Host:          extractHost(finalReq.URL),
		Path:          extractPath(finalReq.URL),
		Query:         extractQuery(finalReq.URL),
		Headers:       finalReq.Headers,
		Body:          finalReq.Body,
		ReplayCount:   1,
		Concurrency:   1,
		Delay:         0,
		Timeout:       int64(result.Duration.Seconds()),
		ExecutedAt:    result.StartTime,
		Duration:      result.Duration.Milliseconds(),
		StatusCode:    result.StatusCode,
		ResponseSize:  int64(len(result.ResponseBody)),
		ResponseBody:  result.ResponseBody,
		Success:       result.Success,
		ErrorMessage:  result.ErrorMessage,
	}

	// Store in database
	if err := s.storage.CreateReplayRecord(record); err != nil {
		logrus.WithError(err).Error("Failed to store replay record")
		return nil, fmt.Errorf("failed to store replay record: %w", err)
	}

	logrus.WithFields(logrus.Fields{
		"record_id":   record.ID,
		"status_code": record.StatusCode,
		"duration":    record.Duration,
		"success":     record.Success,
	}).Info("Single request replay completed")

	return record, nil
}

// ReplayBatch replays multiple requests with the specified configuration
func (s *ReplayService) ReplayBatch(ctx context.Context, projectID int64, requests []*ReplayRequest, config *BatchReplayConfig) (string, error) {
	sessionID := s.generateSessionID()
	
	logrus.WithFields(logrus.Fields{
		"session_id": sessionID,
		"project_id": projectID,
		"count":      len(requests),
		"mode":       config.Mode,
	}).Info("Starting batch replay")

	// Create session manager
	sessionManager := NewSessionManager(sessionID, projectID, requests, config)
	
	s.mutex.Lock()
	s.sessions[sessionID] = sessionManager
	s.mutex.Unlock()

	// Start batch replay in goroutine
	go s.executeBatchReplay(ctx, sessionManager)

	return sessionID, nil
}

// GetSessionProgress returns the current progress of a replay session
func (s *ReplayService) GetSessionProgress(sessionID string) (*ProgressInfo, error) {
	s.mutex.RLock()
	session, exists := s.sessions[sessionID]
	s.mutex.RUnlock()

	if !exists {
		return nil, fmt.Errorf("session not found: %s", sessionID)
	}

	return session.GetProgress(), nil
}

// StopSession stops a running replay session
func (s *ReplayService) StopSession(sessionID string) error {
	s.mutex.RLock()
	session, exists := s.sessions[sessionID]
	s.mutex.RUnlock()

	if !exists {
		return fmt.Errorf("session not found: %s", sessionID)
	}

	session.Stop()
	
	logrus.WithField("session_id", sessionID).Info("Replay session stopped")
	return nil
}

// GetReplayHistory returns replay history for a project
func (s *ReplayService) GetReplayHistory(projectID int64, limit, offset int) ([]*models.ReplayRecord, error) {
	return s.storage.GetReplayRecordsByProject(projectID, limit, offset)
}

// DeleteReplayRecord deletes a replay record
func (s *ReplayService) DeleteReplayRecord(id int64) error {
	return s.storage.DeleteReplayRecord(id)
}

// executeBatchReplay executes a batch replay session
func (s *ReplayService) executeBatchReplay(ctx context.Context, session *SessionManager) {
	defer func() {
		s.mutex.Lock()
		delete(s.sessions, session.ID)
		s.mutex.Unlock()
	}()

	// Execute the batch
	result := session.Execute(ctx, s.executor)

	// Store session result if needed
	// This could be extended to store session metadata in database

	// Notify completion
	if s.onComplete != nil {
		s.onComplete(session.ID, result)
	}

	logrus.WithFields(logrus.Fields{
		"session_id":     session.ID,
		"success":        result.Success,
		"total_requests": result.TotalRequests,
		"success_count":  result.SuccessCount,
		"failure_count":  result.FailureCount,
		"duration":       result.Duration,
	}).Info("Batch replay completed")
}

// applyModifications applies modifications to a replay request
func (s *ReplayService) applyModifications(req *ReplayRequest) *ReplayRequest {
	if req.Modifications == nil {
		return req
	}

	finalReq := &ReplayRequest{
		OriginalRequestID: req.OriginalRequestID,
		Method:            req.Method,
		URL:               req.URL,
		Headers:           make(map[string]string),
		Body:              req.Body,
	}

	// Copy original headers
	for k, v := range req.Headers {
		finalReq.Headers[k] = v
	}

	// Apply modifications
	if req.Modifications.Method != "" {
		finalReq.Method = req.Modifications.Method
	}
	if req.Modifications.URL != "" {
		finalReq.URL = req.Modifications.URL
	}
	if req.Modifications.Body != "" {
		finalReq.Body = []byte(req.Modifications.Body)
	}
	if req.Modifications.Headers != nil {
		for k, v := range req.Modifications.Headers {
			finalReq.Headers[k] = v
		}
	}

	return finalReq
}

// generateSessionID generates a unique session ID
func (s *ReplayService) generateSessionID() string {
	return fmt.Sprintf("session_%d_%d", time.Now().UnixNano(), len(s.sessions))
}

// Helper functions for URL parsing
func extractHost(urlStr string) string {
	if parsed, err := url.Parse(urlStr); err == nil {
		return parsed.Host
	}
	return ""
}

func extractPath(urlStr string) string {
	if parsed, err := url.Parse(urlStr); err == nil {
		return parsed.Path
	}
	return ""
}

func extractQuery(urlStr string) string {
	if parsed, err := url.Parse(urlStr); err == nil {
		return parsed.RawQuery
	}
	return ""
}