package models

import (
	"time"
)

// ReplayRecord represents a request replay execution record
type ReplayRecord struct {
	ID           int64             `json:"id" db:"id"`
	ProjectID    int64             `json:"project_id" db:"project_id"`
	OriginalReqID int64            `json:"original_request_id" db:"original_request_id"`
	Method       string            `json:"method" db:"method"`
	URL          string            `json:"url" db:"url"`
	Host         string            `json:"host" db:"host"`
	Path         string            `json:"path" db:"path"`
	Query        string            `json:"query" db:"query"`
	Headers      map[string]string `json:"headers" db:"headers"`
	Body         []byte            `json:"body" db:"body"`
	
	// Replay configuration
	ReplayCount   int   `json:"replay_count" db:"replay_count"`
	Concurrency   int   `json:"concurrency" db:"concurrency"`
	Delay         int64 `json:"delay" db:"delay"` // milliseconds
	Timeout       int64 `json:"timeout" db:"timeout"` // seconds
	
	// Execution results
	ExecutedAt    time.Time `json:"executed_at" db:"executed_at"`
	Duration      int64     `json:"duration" db:"duration"` // milliseconds
	StatusCode    int       `json:"status_code" db:"status_code"`
	ResponseSize  int64     `json:"response_size" db:"response_size"`
	ResponseBody  []byte    `json:"response_body" db:"response_body"`
	Success       bool      `json:"success" db:"success"`
	ErrorMessage  string    `json:"error_message" db:"error_message"`
	
	CreatedAt time.Time `json:"created_at" db:"created_at"`
	UpdatedAt time.Time `json:"updated_at" db:"updated_at"`
}

// ReplaySession represents a batch replay session
type ReplaySession struct {
	ID           int64     `json:"id" db:"id"`
	ProjectID    int64     `json:"project_id" db:"project_id"`
	Name         string    `json:"name" db:"name"`
	Description  string    `json:"description" db:"description"`
	
	// Configuration
	Mode         string `json:"mode" db:"mode"` // parallel, sequential, burst
	Interval     int64  `json:"interval" db:"interval"` // milliseconds
	FailureStrategy string `json:"failure_strategy" db:"failure_strategy"` // continue, stop, retry
	RandomOrder  bool   `json:"random_order" db:"random_order"`
	
	// Status
	Status       string    `json:"status" db:"status"` // pending, running, completed, failed
	TotalCount   int       `json:"total_count" db:"total_count"`
	CompletedCount int     `json:"completed_count" db:"completed_count"`
	SuccessCount int       `json:"success_count" db:"success_count"`
	FailureCount int       `json:"failure_count" db:"failure_count"`
	
	StartTime    *time.Time `json:"start_time" db:"start_time"`
	EndTime      *time.Time `json:"end_time" db:"end_time"`
	CreatedAt    time.Time  `json:"created_at" db:"created_at"`
	UpdatedAt    time.Time  `json:"updated_at" db:"updated_at"`
}