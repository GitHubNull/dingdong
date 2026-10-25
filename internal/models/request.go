package models

import (
	"time"
)

// Request represents an HTTP request captured by the proxy
type Request struct {
	ID             int64             `json:"id" db:"id"`
	ProjectID      int64             `json:"project_id" db:"project_id"`
	SequenceNumber *int64            `json:"sequence_number" db:"sequence_number"`
	Method         string            `json:"method" db:"method"`
	URL            string            `json:"url" db:"url"`
	Host           string            `json:"host" db:"host"`
	Path           string            `json:"path" db:"path"`
	Query          string            `json:"query" db:"query"`
	Headers        map[string]string `json:"headers" db:"headers"`
	Body           []byte            `json:"body" db:"body"`
	ContentType    string            `json:"content_type" db:"content_type"`
	Note           *string           `json:"note" db:"note"`           // 用户备注
	Color          *string           `json:"color" db:"color"`         // 颜色标记
	
	// Enhanced fields for comprehensive 20-field request list
	// 核心字段 (已包含在上面的基本字段中: Method, Host, URL/Path)
	DataSequence   *int64            `json:"data_sequence" db:"data_sequence"`     // 数据序号，对应前端 dataSequence
	Port           int               `json:"port" db:"port"`                       // 端口号
	StatusCode     int               `json:"status_code" db:"status_code"`         // 状态码 (从response复制)
	
	// 紧凑宽度字段
	DateTime       time.Time         `json:"date_time" db:"date_time"`             // 日期时间 (与timestamp同步)
	ResponseLength int64             `json:"response_length" db:"response_length"` // 响应长度 (从response复制)
	HasParams      bool              `json:"has_params" db:"has_params"`           // 是否有参数
	
	// 标准宽度字段
	IsModified     bool              `json:"is_modified" db:"is_modified"`         // 是否被修改过
	IsTLS          bool              `json:"is_tls" db:"is_tls"`                   // 安全连接(HTTPS)
	FileExtension  *string           `json:"file_extension" db:"file_extension"`   // 文件后缀
	UserAgent      *string           `json:"user_agent" db:"user_agent"`           // User-Agent
	
	// 扩展宽度字段
	IPAddress      *string           `json:"ip_address" db:"ip_address"`           // IP地址
	StartTime      *time.Time        `json:"start_time" db:"start_time"`           // 开始时间
	EndTime        *time.Time        `json:"end_time" db:"end_time"`               // 结束时间
	
	// 完整宽度字段
	PageTitle      *string           `json:"page_title" db:"page_title"`           // 页面标题
	Referrer       *string           `json:"referrer" db:"referrer"`               // 引用页面
	
	Timestamp      time.Time         `json:"timestamp" db:"timestamp"`
	CreatedAt      time.Time         `json:"created_at" db:"created_at"`
	UpdatedAt      time.Time         `json:"updated_at" db:"updated_at"`
}

// Response represents an HTTP response captured by the proxy
type Response struct {
	ID          int64             `json:"id" db:"id"`
	RequestID   int64             `json:"request_id" db:"request_id"`
	StatusCode  int               `json:"status_code" db:"status_code"`
	Status      string            `json:"status" db:"status"`
	Headers     map[string]string `json:"headers" db:"headers"`
	Body        []byte            `json:"body" db:"body"`
	ContentType string            `json:"content_type" db:"content_type"`
	Size        int64             `json:"size" db:"size"`
	Duration    int64             `json:"duration" db:"duration"` // milliseconds
	Timestamp   time.Time         `json:"timestamp" db:"timestamp"`
	CreatedAt   time.Time         `json:"created_at" db:"created_at"`
	UpdatedAt   time.Time         `json:"updated_at" db:"updated_at"`
}

// Project represents a project containing captured requests/responses
type Project struct {
	ID          int64     `json:"id" db:"id"`
	Name        string    `json:"name" db:"name"`
	Description string    `json:"description" db:"description"`
	FilePath    string    `json:"file_path" db:"file_path"`
	CreatedAt   time.Time `json:"created_at" db:"created_at"`
	UpdatedAt   time.Time `json:"updated_at" db:"updated_at"`
}

// RequestWithResponse represents a request with its associated response
type RequestWithResponse struct {
	Request  Request   `json:"request"`
	Response *Response `json:"response,omitempty"` // nil if no response yet
}

// Session represents a capture session
type Session struct {
	ID        int64     `json:"id" db:"id"`
	ProjectID int64     `json:"project_id" db:"project_id"`
	Name      string    `json:"name" db:"name"`
	StartTime time.Time `json:"start_time" db:"start_time"`
	EndTime   *time.Time `json:"end_time" db:"end_time"`
	Active    bool      `json:"active" db:"active"`
	CreatedAt time.Time `json:"created_at" db:"created_at"`
	UpdatedAt time.Time `json:"updated_at" db:"updated_at"`
}