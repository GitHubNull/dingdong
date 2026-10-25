package replay

import (
	"context"
	"fmt"
	"sync"
	"time"

	"goditing-wails/internal/models"
	"goditing-wails/internal/storage"

	"github.com/sirupsen/logrus"
)

// SessionManager manages a batch replay session
type SessionManager struct {
	ID        string
	ProjectID int64
	Requests  []*ReplayRequest
	Config    *BatchReplayConfig
	
	// Status tracking
	Status         string                `json:"status"`         // pending, running, completed, failed, stopped
	TotalCount     int                   `json:"total_count"`
	CompletedCount int                   `json:"completed_count"`
	SuccessCount   int                   `json:"success_count"`
	FailureCount   int                   `json:"failure_count"`
	StartTime      *time.Time            `json:"start_time"`
	EndTime        *time.Time            `json:"end_time"`
	
	// Internal state
	mutex          sync.RWMutex
	stopChan       chan struct{}
	stopped        bool
	results        []*ExecutionResult
	progressCallback func(progress *ProgressInfo)
	storage         *storage.SQLiteStorage
}

// NewSessionManager creates a new session manager
func NewSessionManager(sessionID string, projectID int64, requests []*ReplayRequest, config *BatchReplayConfig) *SessionManager {
	return &SessionManager{
		ID:        sessionID,
		ProjectID: projectID,
		Requests:  requests,
		Config:    config,
		Status:    "pending",
		TotalCount: len(requests),
		stopChan:  make(chan struct{}),
		results:   make([]*ExecutionResult, len(requests)),
	}
}

// SetStorage sets the storage instance for persisting replay records
func (sm *SessionManager) SetStorage(storage *storage.SQLiteStorage) {
	sm.storage = storage
}

// SetProgressCallback sets the progress callback function
func (sm *SessionManager) SetProgressCallback(callback func(progress *ProgressInfo)) {
	sm.progressCallback = callback
}

// Execute starts the session execution
func (sm *SessionManager) Execute(ctx context.Context, executor *RequestExecutor) *SessionResult {
	sm.mutex.Lock()
	if sm.Status != "pending" {
		sm.mutex.Unlock()
		return &SessionResult{
			SessionID:     sm.ID,
			Success:       false,
			ErrorSummary:  []string{"Session already executed or in progress"},
		}
	}
	
	sm.Status = "running"
	now := time.Now()
	sm.StartTime = &now
	sm.mutex.Unlock()

	logrus.WithFields(logrus.Fields{
		"session_id":     sm.ID,
		"project_id":     sm.ProjectID,
		"total_requests": sm.TotalCount,
		"mode":           sm.Config.Mode,
		"concurrency":    sm.Config.Concurrency,
	}).Info("Starting replay session execution")

	// Create a context with timeout if specified
	execCtx := ctx
	if sm.Config.Timeout > 0 {
		var cancel context.CancelFunc
		execCtx, cancel = context.WithTimeout(ctx, sm.Config.Timeout)
		defer cancel()
	}

	// Execute requests based on mode
	var sessionResult *SessionResult
	switch sm.Config.Mode {
	case "sequential":
		sessionResult = sm.executeSequential(execCtx, executor)
	case "parallel":
		sessionResult = sm.executeParallel(execCtx, executor)
	case "burst":
		sessionResult = sm.executeBurst(execCtx, executor)
	default:
		sessionResult = sm.executeSequential(execCtx, executor) // Default to sequential
	}

	// Update final status
	sm.mutex.Lock()
	endTime := time.Now()
	sm.EndTime = &endTime
	if sessionResult.Success {
		sm.Status = "completed"
	} else if sm.stopped {
		sm.Status = "stopped"
	} else {
		sm.Status = "failed"
	}
	sm.mutex.Unlock()

	// Calculate session duration
	if sm.StartTime != nil {
		sessionResult.Duration = endTime.Sub(*sm.StartTime)
	}

	logrus.WithFields(logrus.Fields{
		"session_id":     sm.ID,
		"status":         sm.Status,
		"total_requests": sessionResult.TotalRequests,
		"success_count":  sessionResult.SuccessCount,
		"failure_count":  sessionResult.FailureCount,
		"duration":       sessionResult.Duration,
	}).Info("Replay session execution completed")

	return sessionResult
}

// executeSequential executes requests one by one
func (sm *SessionManager) executeSequential(ctx context.Context, executor *RequestExecutor) *SessionResult {
	var errorSummary []string
	var totalBytes int64
	var totalDuration time.Duration
	
	for i, request := range sm.Requests {
		// Check if stopped
		select {
		case <-sm.stopChan:
			sm.stopped = true
			return sm.buildSessionResult(errorSummary, totalBytes, totalDuration)
		case <-ctx.Done():
			errorSummary = append(errorSummary, "Session cancelled by context")
			return sm.buildSessionResult(errorSummary, totalBytes, totalDuration)
		default:
		}

		// Apply delay if configured
		if i > 0 && sm.Config.Delay > 0 {
			time.Sleep(sm.Config.Delay)
		}

		// Execute request with retry logic
		result := sm.executeWithRetry(ctx, executor, request, i)
		sm.results[i] = result
		
		// Update counters
		sm.mutex.Lock()
		sm.CompletedCount++
		if result.Success {
			sm.SuccessCount++
		} else {
			sm.FailureCount++
			if result.ErrorMessage != "" {
				errorSummary = append(errorSummary, fmt.Sprintf("Request %d: %s", i+1, result.ErrorMessage))
			}
			
			// Handle failure strategy
			if sm.Config.FailureStrategy == "stop" {
				sm.mutex.Unlock()
				return sm.buildSessionResult(errorSummary, totalBytes, totalDuration)
			}
		}
		sm.mutex.Unlock()

		// Accumulate metrics
		totalBytes += result.ResponseSize
		totalDuration += result.Duration

		// Store replay record if storage is available
		sm.storeReplayRecord(request, result)

		// Send progress update
		sm.sendProgressUpdate()
	}

	return sm.buildSessionResult(errorSummary, totalBytes, totalDuration)
}

// executeParallel executes requests in parallel with concurrency control
func (sm *SessionManager) executeParallel(ctx context.Context, executor *RequestExecutor) *SessionResult {
	concurrency := sm.Config.Concurrency
	if concurrency <= 0 {
		concurrency = 5 // Default concurrency
	}

	var errorSummary []string
	var totalBytes int64
	var totalDuration time.Duration
	var mu sync.Mutex
	
	semaphore := make(chan struct{}, concurrency)
	var wg sync.WaitGroup

	for i, request := range sm.Requests {
		wg.Add(1)
		go func(index int, req *ReplayRequest) {
			defer wg.Done()
			
			// Acquire semaphore
			select {
			case semaphore <- struct{}{}:
			case <-sm.stopChan:
				return
			case <-ctx.Done():
				return
			}
			defer func() { <-semaphore }()

			// Check if stopped
			select {
			case <-sm.stopChan:
				return
			case <-ctx.Done():
				return
			default:
			}

			// Execute request with retry
			result := sm.executeWithRetry(ctx, executor, req, index)
			sm.results[index] = result

			// Update counters thread-safely
			mu.Lock()
			sm.mutex.Lock()
			sm.CompletedCount++
			if result.Success {
				sm.SuccessCount++
			} else {
				sm.FailureCount++
				if result.ErrorMessage != "" {
					errorSummary = append(errorSummary, fmt.Sprintf("Request %d: %s", index+1, result.ErrorMessage))
				}
			}
			sm.mutex.Unlock()
			
			totalBytes += result.ResponseSize
			totalDuration += result.Duration
			mu.Unlock()

			// Store replay record
			sm.storeReplayRecord(req, result)

			// Send progress update
			sm.sendProgressUpdate()
		}(i, request)
	}

	wg.Wait()
	return sm.buildSessionResult(errorSummary, totalBytes, totalDuration)
}

// executeBurst executes all requests at once (no concurrency limit)
func (sm *SessionManager) executeBurst(ctx context.Context, executor *RequestExecutor) *SessionResult {
	// Burst mode executes all requests simultaneously
	results, err := executor.ExecuteRequestBatch(ctx, sm.Requests, len(sm.Requests))
	
	var errorSummary []string
	var totalBytes int64
	var totalDuration time.Duration
	
	if err != nil {
		errorSummary = append(errorSummary, err.Error())
	}

	// Process results
	for i, result := range results {
		if result != nil {
			sm.results[i] = result
			sm.CompletedCount++
			
			if result.Success {
				sm.SuccessCount++
			} else {
				sm.FailureCount++
				if result.ErrorMessage != "" {
					errorSummary = append(errorSummary, fmt.Sprintf("Request %d: %s", i+1, result.ErrorMessage))
				}
			}
			
			totalBytes += result.ResponseSize
			totalDuration += result.Duration
			
			// Store replay record
			sm.storeReplayRecord(sm.Requests[i], result)
		}
	}

	return sm.buildSessionResult(errorSummary, totalBytes, totalDuration)
}

// executeWithRetry executes a request with retry logic
func (sm *SessionManager) executeWithRetry(ctx context.Context, executor *RequestExecutor, request *ReplayRequest, index int) *ExecutionResult {
	var lastResult *ExecutionResult
	
	maxRetries := sm.Config.RetryCount
	if maxRetries <= 0 {
		maxRetries = 1 // At least one attempt
	}

	for attempt := 0; attempt < maxRetries; attempt++ {
		result, err := executor.ExecuteRequest(ctx, request)
		if err != nil {
			lastResult = &ExecutionResult{
				StartTime:    time.Now(),
				EndTime:      time.Now(),
				Success:      false,
				ErrorMessage: err.Error(),
			}
			continue
		}

		lastResult = result
		
		// If successful or not retrying failures, return
		if result.Success || sm.Config.FailureStrategy != "retry" {
			break
		}

		// Wait before retry
		if attempt < maxRetries-1 {
			time.Sleep(500 * time.Millisecond)
		}
	}

	return lastResult
}

// storeReplayRecord stores a replay record in the database
func (sm *SessionManager) storeReplayRecord(request *ReplayRequest, result *ExecutionResult) {
	if sm.storage == nil {
		return
	}

	record := &models.ReplayRecord{
		ProjectID:     sm.ProjectID,
		OriginalReqID: request.OriginalRequestID,
		Method:        request.Method,
		URL:           request.URL,
		Host:          extractHost(request.URL),
		Path:          extractPath(request.URL),
		Query:         extractQuery(request.URL),
		Headers:       request.Headers,
		Body:          request.Body,
		ReplayCount:   1,
		Concurrency:   sm.Config.Concurrency,
		Delay:         int64(sm.Config.Delay.Milliseconds()),
		Timeout:       int64(sm.Config.Timeout.Seconds()),
		ExecutedAt:    result.StartTime,
		Duration:      result.Duration.Milliseconds(),
		StatusCode:    result.StatusCode,
		ResponseSize:  result.ResponseSize,
		ResponseBody:  result.ResponseBody,
		Success:       result.Success,
		ErrorMessage:  result.ErrorMessage,
	}

	if err := sm.storage.CreateReplayRecord(record); err != nil {
		logrus.WithError(err).Error("Failed to store replay record")
	}
}

// buildSessionResult creates the final session result
func (sm *SessionManager) buildSessionResult(errorSummary []string, totalBytes int64, totalDuration time.Duration) *SessionResult {
	averageTime := time.Duration(0)
	if sm.CompletedCount > 0 {
		averageTime = totalDuration / time.Duration(sm.CompletedCount)
	}

	return &SessionResult{
		SessionID:     sm.ID,
		Success:       sm.FailureCount == 0 && sm.CompletedCount == sm.TotalCount,
		TotalRequests: sm.TotalCount,
		SuccessCount:  sm.SuccessCount,
		FailureCount:  sm.FailureCount,
		AverageTime:   averageTime,
		TotalBytes:    totalBytes,
		ErrorSummary:  errorSummary,
	}
}

// sendProgressUpdate sends a progress update via callback
func (sm *SessionManager) sendProgressUpdate() {
	if sm.progressCallback == nil {
		return
	}

	progress := sm.GetProgress()
	sm.progressCallback(progress)
}

// GetProgress returns the current progress information
func (sm *SessionManager) GetProgress() *ProgressInfo {
	sm.mutex.RLock()
	defer sm.mutex.RUnlock()

	progress := &ProgressInfo{
		SessionID:      sm.ID,
		TotalRequests:  sm.TotalCount,
		CompletedCount: sm.CompletedCount,
		SuccessCount:   sm.SuccessCount,
		FailureCount:   sm.FailureCount,
	}

	if sm.StartTime != nil {
		progress.StartTime = *sm.StartTime
		
		// Calculate estimated end time
		if sm.CompletedCount > 0 {
			elapsed := time.Since(*sm.StartTime)
			estimatedTotal := elapsed * time.Duration(sm.TotalCount) / time.Duration(sm.CompletedCount)
			progress.EstimatedEnd = sm.StartTime.Add(estimatedTotal)
		}

		// Calculate current speed (requests per second)
		elapsed := time.Since(*sm.StartTime)
		if elapsed.Seconds() > 0 {
			progress.CurrentSpeed = float64(sm.CompletedCount) / elapsed.Seconds()
		}
	}

	return progress
}

// Stop stops the session execution
func (sm *SessionManager) Stop() {
	sm.mutex.Lock()
	defer sm.mutex.Unlock()
	
	if !sm.stopped {
		close(sm.stopChan)
		sm.stopped = true
		if sm.Status == "running" {
			sm.Status = "stopped"
		}
	}
}

// GetResults returns the execution results
func (sm *SessionManager) GetResults() []*ExecutionResult {
	sm.mutex.RLock()
	defer sm.mutex.RUnlock()
	
	// Return a copy to avoid race conditions
	results := make([]*ExecutionResult, len(sm.results))
	copy(results, sm.results)
	return results
}

// IsRunning returns whether the session is currently running
func (sm *SessionManager) IsRunning() bool {
	sm.mutex.RLock()
	defer sm.mutex.RUnlock()
	return sm.Status == "running"
}

// IsCompleted returns whether the session has completed
func (sm *SessionManager) IsCompleted() bool {
	sm.mutex.RLock()
	defer sm.mutex.RUnlock()
	return sm.Status == "completed" || sm.Status == "failed" || sm.Status == "stopped"
}