package models

import (
	"net/http"
	"strings"
	"time"
)

// ModifiedRequest holds user modifications to an intercepted request
type ModifiedRequest struct {
	Method      string            `json:"method"`
	URL         string            `json:"url"`
	Headers     map[string]string `json:"headers"`
	Body        string            `json:"body"`
	ContentType string            `json:"content_type"`
}

// ModifiedResponse holds user modifications to a response
type ModifiedResponse struct {
	StatusCode  int               `json:"status_code"`
	Status      string            `json:"status"`
	Headers     map[string]string `json:"headers"`
	Body        string            `json:"body"`
	ContentType string            `json:"content_type"`
}

// InterceptedRequest represents a request waiting for user action
type InterceptedRequest struct {
	ID               string
	Request          *http.Request
	Body             []byte
	Timestamp        time.Time
	ResponseChan     chan InterceptAction
	Done             chan bool
	
	// Enhanced modification support
	ModifiedRequest  *ModifiedRequest  `json:"modified_request,omitempty"`
	ModifiedResponse *ModifiedResponse `json:"modified_response,omitempty"`
	IsModified       bool              `json:"is_modified"`
	ModificationTime time.Time         `json:"modification_time,omitempty"`
}

// InterceptAction defines the action to take on an intercepted request
type InterceptAction struct {
	Action string // "forward", "drop", "forward_modified", "modify_response"
	
	// Additional data for modification actions
	ModifiedRequest  *ModifiedRequest  `json:"modified_request,omitempty"`
	ModifiedResponse *ModifiedResponse `json:"modified_response,omitempty"`
}

// InterceptResult holds the result of request interception
type InterceptResult struct {
	Action          string            // "forward", "drop", "forward_modified"
	ModifiedRequest *ModifiedRequest  // nil if not modified
	Error           error             // error if any
}

// InterceptedRequestView is a JSON-safe representation for API/WebSocket communication
type InterceptedRequestView struct {
	ID               string                 `json:"id"`
	Method           string                 `json:"method"`
	URL              string                 `json:"url"`
	Headers          map[string]string      `json:"headers"`
	Body             string                 `json:"body"`
	Timestamp        time.Time              `json:"timestamp"`
	ModifiedRequest  *ModifiedRequest       `json:"modified_request,omitempty"`
	ModifiedResponse *ModifiedResponse      `json:"modified_response,omitempty"`
	IsModified       bool                   `json:"is_modified"`
	ModificationTime time.Time              `json:"modification_time,omitempty"`
}

// ToView converts InterceptedRequest to JSON-safe InterceptedRequestView
func (ir *InterceptedRequest) ToView() *InterceptedRequestView {
	if ir == nil {
		return nil
	}
	
	// Convert request headers to map
	headers := make(map[string]string)
	if ir.Request != nil {
		for key, values := range ir.Request.Header {
			if len(values) > 0 {
				headers[key] = strings.Join(values, ", ")
			}
		}
	}
	
	// Convert body to string
	bodyStr := ""
	if ir.Body != nil {
		bodyStr = string(ir.Body)
	}
	
	// Get method and URL safely
	method := "GET"
	url := ""
	if ir.Request != nil {
		method = ir.Request.Method
		url = ir.Request.URL.String()
	}
	
	return &InterceptedRequestView{
		ID:               ir.ID,
		Method:           method,
		URL:              url,
		Headers:          headers,
		Body:             bodyStr,
		Timestamp:        ir.Timestamp,
		ModifiedRequest:  ir.ModifiedRequest,
		ModifiedResponse: ir.ModifiedResponse,
		IsModified:       ir.IsModified,
		ModificationTime: ir.ModificationTime,
	}
}

// ConvertInterceptedRequestsToViews converts a slice of InterceptedRequest to InterceptedRequestView
func ConvertInterceptedRequestsToViews(requests []*InterceptedRequest) []*InterceptedRequestView {
	views := make([]*InterceptedRequestView, len(requests))
	for i, req := range requests {
		views[i] = req.ToView()
	}
	return views
}