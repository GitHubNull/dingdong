// Package response 提供统一的API响应格式
package response

import (
	"encoding/json"
	"net/http"
	"time"
)

// APIResponse 统一的API响应结构
type APIResponse struct {
	Success   bool        `json:"success"`
	Data      interface{} `json:"data,omitempty"`
	Message   string      `json:"message,omitempty"`
	Error     *APIError   `json:"error,omitempty"`
	Timestamp string      `json:"timestamp"`
	RequestID string      `json:"request_id,omitempty"`
}

// APIError 错误信息结构
type APIError struct {
	Code    string      `json:"code"`
	Message string      `json:"message"`
	Details interface{} `json:"details,omitempty"`
}

// PaginatedResponse 分页响应结构
type PaginatedResponse struct {
	Success    bool        `json:"success"`
	Data       interface{} `json:"data"`
	Pagination Pagination  `json:"pagination"`
	Message    string      `json:"message,omitempty"`
	Timestamp  string      `json:"timestamp"`
}

// Pagination 分页信息
type Pagination struct {
	Page       int `json:"page"`
	PageSize   int `json:"page_size"`
	TotalItems int `json:"total_items"`
	TotalPages int `json:"total_pages"`
}

// ResponseWriter 响应写入器
type ResponseWriter struct {
	w         http.ResponseWriter
	requestID string
}

// NewResponseWriter 创建新的响应写入器
func NewResponseWriter(w http.ResponseWriter, requestID string) *ResponseWriter {
	return &ResponseWriter{
		w:         w,
		requestID: requestID,
	}
}

// Success 返回成功响应
func (rw *ResponseWriter) Success(data interface{}, message ...string) {
	msg := ""
	if len(message) > 0 {
		msg = message[0]
	}

	response := APIResponse{
		Success:   true,
		Data:      data,
		Message:   msg,
		Timestamp: time.Now().UTC().Format(time.RFC3339),
		RequestID: rw.requestID,
	}

	rw.writeJSON(http.StatusOK, response)
}

// Error 返回错误响应
func (rw *ResponseWriter) Error(statusCode int, code, message string, details ...interface{}) {
	var detail interface{}
	if len(details) > 0 {
		detail = details[0]
	}

	apiError := &APIError{
		Code:    code,
		Message: message,
		Details: detail,
	}

	response := APIResponse{
		Success:   false,
		Error:     apiError,
		Timestamp: time.Now().UTC().Format(time.RFC3339),
		RequestID: rw.requestID,
	}

	rw.writeJSON(statusCode, response)
}

// Paginated 返回分页响应
func (rw *ResponseWriter) Paginated(data interface{}, page, pageSize, totalItems int, message ...string) {
	msg := ""
	if len(message) > 0 {
		msg = message[0]
	}

	totalPages := (totalItems + pageSize - 1) / pageSize

	response := PaginatedResponse{
		Success: true,
		Data:    data,
		Pagination: Pagination{
			Page:       page,
			PageSize:   pageSize,
			TotalItems: totalItems,
			TotalPages: totalPages,
		},
		Message:   msg,
		Timestamp: time.Now().UTC().Format(time.RFC3339),
	}

	rw.writeJSON(http.StatusOK, response)
}

// Created 返回创建成功响应
func (rw *ResponseWriter) Created(data interface{}, message ...string) {
	msg := "Resource created successfully"
	if len(message) > 0 {
		msg = message[0]
	}

	response := APIResponse{
		Success:   true,
		Data:      data,
		Message:   msg,
		Timestamp: time.Now().UTC().Format(time.RFC3339),
		RequestID: rw.requestID,
	}

	rw.writeJSON(http.StatusCreated, response)
}

// NoContent 返回无内容响应
func (rw *ResponseWriter) NoContent() {
	rw.w.WriteHeader(http.StatusNoContent)
}

// writeJSON 写入JSON响应
func (rw *ResponseWriter) writeJSON(statusCode int, data interface{}) {
	rw.w.Header().Set("Content-Type", "application/json")
	rw.w.WriteHeader(statusCode)

	if err := json.NewEncoder(rw.w).Encode(data); err != nil {
		// 如果编码失败，发送简单的错误响应
		http.Error(rw.w, "Internal Server Error", http.StatusInternalServerError)
	}
}

// 便捷函数
func Success(w http.ResponseWriter, data interface{}, message ...string) {
	rw := NewResponseWriter(w, "")
	rw.Success(data, message...)
}

func Error(w http.ResponseWriter, statusCode int, code, message string, details ...interface{}) {
	rw := NewResponseWriter(w, "")
	rw.Error(statusCode, code, message, details...)
}

func Created(w http.ResponseWriter, data interface{}, message ...string) {
	rw := NewResponseWriter(w, "")
	rw.Created(data, message...)
}

func NoContent(w http.ResponseWriter) {
	rw := NewResponseWriter(w, "")
	rw.NoContent()
}

func Paginated(w http.ResponseWriter, data interface{}, page, pageSize, totalItems int, message ...string) {
	rw := NewResponseWriter(w, "")
	rw.Paginated(data, page, pageSize, totalItems, message...)
}

// 常用错误响应
func BadRequest(w http.ResponseWriter, message string, details ...interface{}) {
	Error(w, http.StatusBadRequest, "BAD_REQUEST", message, details...)
}

func NotFound(w http.ResponseWriter, message string) {
	Error(w, http.StatusNotFound, "NOT_FOUND", message)
}

func InternalServerError(w http.ResponseWriter, message string, details ...interface{}) {
	Error(w, http.StatusInternalServerError, "INTERNAL_SERVER_ERROR", message, details...)
}

func Unauthorized(w http.ResponseWriter, message string) {
	Error(w, http.StatusUnauthorized, "UNAUTHORIZED", message)
}

func Forbidden(w http.ResponseWriter, message string) {
	Error(w, http.StatusForbidden, "FORBIDDEN", message)
}

func UnprocessableEntity(w http.ResponseWriter, message string, details ...interface{}) {
	Error(w, http.StatusUnprocessableEntity, "UNPROCESSABLE_ENTITY", message, details...)
}