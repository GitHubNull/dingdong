package replay

import (
	"bytes"
	"context"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"time"

	"github.com/sirupsen/logrus"
)

// RequestExecutor handles the actual execution of HTTP requests for replay
type RequestExecutor struct {
	client   *http.Client
	userAgent string
}

// ExecutionResult represents the result of a request execution
type ExecutionResult struct {
	StartTime    time.Time     `json:"start_time"`
	EndTime      time.Time     `json:"end_time"`
	Duration     time.Duration `json:"duration"`
	StatusCode   int           `json:"status_code"`
	Success      bool          `json:"success"`
	ResponseBody []byte        `json:"response_body"`
	ResponseHeaders map[string]string `json:"response_headers"`
	ErrorMessage string        `json:"error_message"`
	RequestSize  int64         `json:"request_size"`
	ResponseSize int64         `json:"response_size"`
}

// NewRequestExecutor creates a new request executor with default configuration
func NewRequestExecutor() *RequestExecutor {
	return &RequestExecutor{
		client: &http.Client{
			Timeout: 30 * time.Second,
			Transport: &http.Transport{
				MaxIdleConns:        100,
				MaxIdleConnsPerHost: 10,
				IdleConnTimeout:     90 * time.Second,
			},
		},
		userAgent: "Goditing-Proxy-Replay/1.0",
	}
}

// NewRequestExecutorWithConfig creates a new request executor with custom configuration
func NewRequestExecutorWithConfig(timeout time.Duration, userAgent string) *RequestExecutor {
	return &RequestExecutor{
		client: &http.Client{
			Timeout: timeout,
			Transport: &http.Transport{
				MaxIdleConns:        100,
				MaxIdleConnsPerHost: 10,
				IdleConnTimeout:     90 * time.Second,
			},
		},
		userAgent: userAgent,
	}
}

// ExecuteRequest executes a single replay request
func (e *RequestExecutor) ExecuteRequest(ctx context.Context, replayReq *ReplayRequest) (*ExecutionResult, error) {
	startTime := time.Now()
	
	logrus.WithFields(logrus.Fields{
		"method": replayReq.Method,
		"url":    replayReq.URL,
	}).Debug("Executing replay request")

	// Validate URL
	_, err := url.Parse(replayReq.URL)
	if err != nil {
		return &ExecutionResult{
			StartTime:    startTime,
			EndTime:      time.Now(),
			Duration:     time.Since(startTime),
			Success:      false,
			ErrorMessage: fmt.Sprintf("Invalid URL: %v", err),
		}, nil
	}

	// Create HTTP request
	var bodyReader io.Reader
	requestSize := int64(0)
	if replayReq.Body != nil && len(replayReq.Body) > 0 {
		bodyReader = bytes.NewReader(replayReq.Body)
		requestSize = int64(len(replayReq.Body))
	}

	httpReq, err := http.NewRequestWithContext(ctx, replayReq.Method, replayReq.URL, bodyReader)
	if err != nil {
		return &ExecutionResult{
			StartTime:    startTime,
			EndTime:      time.Now(),
			Duration:     time.Since(startTime),
			Success:      false,
			ErrorMessage: fmt.Sprintf("Failed to create HTTP request: %v", err),
			RequestSize:  requestSize,
		}, nil
	}

	// Set headers
	for key, value := range replayReq.Headers {
		httpReq.Header.Set(key, value)
	}

	// Set User-Agent if not provided
	if httpReq.Header.Get("User-Agent") == "" {
		httpReq.Header.Set("User-Agent", e.userAgent)
	}

	// Execute the request
	resp, err := e.client.Do(httpReq)
	endTime := time.Now()
	duration := endTime.Sub(startTime)

	if err != nil {
		return &ExecutionResult{
			StartTime:    startTime,
			EndTime:      endTime,
			Duration:     duration,
			Success:      false,
			ErrorMessage: fmt.Sprintf("Request execution failed: %v", err),
			RequestSize:  requestSize,
		}, nil
	}
	defer resp.Body.Close()

	// Read response body
	responseBody, err := io.ReadAll(resp.Body)
	if err != nil {
		return &ExecutionResult{
			StartTime:    startTime,
			EndTime:      endTime,
			Duration:     duration,
			StatusCode:   resp.StatusCode,
			Success:      false,
			ErrorMessage: fmt.Sprintf("Failed to read response body: %v", err),
			RequestSize:  requestSize,
			ResponseSize: 0,
		}, nil
	}

	// Extract response headers
	responseHeaders := make(map[string]string)
	for key, values := range resp.Header {
		if len(values) > 0 {
			responseHeaders[key] = values[0] // Take the first value
		}
	}

	// Determine success based on status code
	success := resp.StatusCode >= 200 && resp.StatusCode < 400

	result := &ExecutionResult{
		StartTime:       startTime,
		EndTime:         endTime,
		Duration:        duration,
		StatusCode:      resp.StatusCode,
		Success:         success,
		ResponseBody:    responseBody,
		ResponseHeaders: responseHeaders,
		RequestSize:     requestSize,
		ResponseSize:    int64(len(responseBody)),
	}

	// Add error message for unsuccessful responses
	if !success {
		result.ErrorMessage = fmt.Sprintf("HTTP %d: %s", resp.StatusCode, resp.Status)
	}

	logrus.WithFields(logrus.Fields{
		"method":       replayReq.Method,
		"url":          replayReq.URL,
		"status_code":  resp.StatusCode,
		"duration_ms":  duration.Milliseconds(),
		"success":      success,
		"request_size": requestSize,
		"response_size": len(responseBody),
	}).Debug("Replay request completed")

	return result, nil
}

// ExecuteRequestBatch executes multiple requests concurrently
func (e *RequestExecutor) ExecuteRequestBatch(ctx context.Context, requests []*ReplayRequest, concurrency int) ([]*ExecutionResult, error) {
	if concurrency <= 0 {
		concurrency = 1
	}
	if concurrency > len(requests) {
		concurrency = len(requests)
	}

	results := make([]*ExecutionResult, len(requests))
	semaphore := make(chan struct{}, concurrency)
	errChan := make(chan error, len(requests))
	
	logrus.WithFields(logrus.Fields{
		"total_requests": len(requests),
		"concurrency":    concurrency,
	}).Info("Starting batch request execution")

	// Execute requests with concurrency control
	for i, req := range requests {
		go func(index int, request *ReplayRequest) {
			semaphore <- struct{}{} // Acquire semaphore
			defer func() { <-semaphore }() // Release semaphore

			result, err := e.ExecuteRequest(ctx, request)
			if err != nil {
				errChan <- fmt.Errorf("request %d failed: %w", index, err)
				return
			}
			
			results[index] = result
			errChan <- nil
		}(i, req)
	}

	// Wait for all requests to complete
	var lastError error
	for i := 0; i < len(requests); i++ {
		if err := <-errChan; err != nil {
			lastError = err
			logrus.WithError(err).Error("Batch request execution error")
		}
	}

	// Count successful executions
	successCount := 0
	for _, result := range results {
		if result != nil && result.Success {
			successCount++
		}
	}

	logrus.WithFields(logrus.Fields{
		"total_requests":   len(requests),
		"success_count":    successCount,
		"failure_count":    len(requests) - successCount,
		"has_errors":       lastError != nil,
	}).Info("Batch request execution completed")

	return results, lastError
}

// SetTimeout sets the HTTP client timeout
func (e *RequestExecutor) SetTimeout(timeout time.Duration) {
	e.client.Timeout = timeout
}

// SetUserAgent sets the default User-Agent header
func (e *RequestExecutor) SetUserAgent(userAgent string) {
	e.userAgent = userAgent
}

// Close cleans up the executor resources
func (e *RequestExecutor) Close() error {
	// Close idle connections
	if transport, ok := e.client.Transport.(*http.Transport); ok {
		transport.CloseIdleConnections()
	}
	return nil
}