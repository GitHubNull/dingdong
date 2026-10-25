// Package serialization 提供JSON序列化辅助工具
package serialization

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"reflect"
	"strings"
)

// JSONHelper JSON操作辅助结构
type JSONHelper struct{}

// NewJSONHelper 创建新的JSON辅助工具
func NewJSONHelper() *JSONHelper {
	return &JSONHelper{}
}

// SafeMarshal 安全的JSON序列化，处理循环引用和敏感数据
func (j *JSONHelper) SafeMarshal(v interface{}) ([]byte, error) {
	return json.Marshal(j.sanitizeValue(v, make(map[uintptr]bool)))
}

// SafeUnmarshal 安全的JSON反序列化，包含错误恢复
func (j *JSONHelper) SafeUnmarshal(data []byte, v interface{}) error {
	decoder := json.NewDecoder(bytes.NewReader(data))
	decoder.DisallowUnknownFields() // 严格模式，不允许未知字段
	
	if err := decoder.Decode(v); err != nil {
		// 尝试宽松模式
		decoder = json.NewDecoder(bytes.NewReader(data))
		return decoder.Decode(v)
	}
	return nil
}

// PrettyMarshal 格式化JSON输出
func (j *JSONHelper) PrettyMarshal(v interface{}) ([]byte, error) {
	sanitized := j.sanitizeValue(v, make(map[uintptr]bool))
	return json.MarshalIndent(sanitized, "", "  ")
}

// CompactMarshal 压缩JSON输出
func (j *JSONHelper) CompactMarshal(v interface{}) ([]byte, error) {
	data, err := j.SafeMarshal(v)
	if err != nil {
		return nil, err
	}
	
	var buf bytes.Buffer
	if err := json.Compact(&buf, data); err != nil {
		return nil, err
	}
	return buf.Bytes(), nil
}

// StreamMarshal 流式JSON序列化，适用于大数据
func (j *JSONHelper) StreamMarshal(w io.Writer, v interface{}) error {
	encoder := json.NewEncoder(w)
	return encoder.Encode(j.sanitizeValue(v, make(map[uintptr]bool)))
}

// StreamUnmarshal 流式JSON反序列化
func (j *JSONHelper) StreamUnmarshal(r io.Reader, v interface{}) error {
	decoder := json.NewDecoder(r)
	return decoder.Decode(v)
}

// MergeJSON 合并两个JSON对象
func (j *JSONHelper) MergeJSON(dst, src []byte) ([]byte, error) {
	var dstMap, srcMap map[string]interface{}
	
	if err := json.Unmarshal(dst, &dstMap); err != nil {
		return nil, fmt.Errorf("failed to unmarshal destination JSON: %w", err)
	}
	
	if err := json.Unmarshal(src, &srcMap); err != nil {
		return nil, fmt.Errorf("failed to unmarshal source JSON: %w", err)
	}
	
	merged := j.mergeMapRecursive(dstMap, srcMap)
	return json.Marshal(merged)
}

// FilterFields 根据字段列表过滤JSON
func (j *JSONHelper) FilterFields(data []byte, fields []string) ([]byte, error) {
	var obj map[string]interface{}
	if err := json.Unmarshal(data, &obj); err != nil {
		return nil, err
	}
	
	filtered := make(map[string]interface{})
	for _, field := range fields {
		if value, exists := obj[field]; exists {
			filtered[field] = value
		}
	}
	
	return json.Marshal(filtered)
}

// ExcludeFields 排除指定字段
func (j *JSONHelper) ExcludeFields(data []byte, excludeFields []string) ([]byte, error) {
	var obj map[string]interface{}
	if err := json.Unmarshal(data, &obj); err != nil {
		return nil, err
	}
	
	for _, field := range excludeFields {
		delete(obj, field)
	}
	
	return json.Marshal(obj)
}

// ValidateJSON 验证JSON格式
func (j *JSONHelper) ValidateJSON(data []byte) error {
	var js interface{}
	return json.Unmarshal(data, &js)
}

// GetJSONSize 获取JSON数据大小
func (j *JSONHelper) GetJSONSize(v interface{}) (int, error) {
	data, err := j.SafeMarshal(v)
	if err != nil {
		return 0, err
	}
	return len(data), nil
}

// sanitizeValue 清理值，移除敏感数据和处理循环引用
func (j *JSONHelper) sanitizeValue(v interface{}, visited map[uintptr]bool) interface{} {
	if v == nil {
		return nil
	}
	
	val := reflect.ValueOf(v)
	typ := reflect.TypeOf(v)
	
	// 处理指针
	if val.Kind() == reflect.Ptr {
		if val.IsNil() {
			return nil
		}
		
		// 检查循环引用
		ptr := val.Pointer()
		if visited[ptr] {
			return "[circular reference]"
		}
		visited[ptr] = true
		defer delete(visited, ptr)
		
		return j.sanitizeValue(val.Elem().Interface(), visited)
	}
	
	switch val.Kind() {
	case reflect.String:
		str := val.String()
		// 检查敏感字段
		if j.isSensitiveField(str) {
			return "[REDACTED]"
		}
		return str
		
	case reflect.Map:
		result := make(map[string]interface{})
		for _, key := range val.MapKeys() {
			keyStr := fmt.Sprintf("%v", key.Interface())
			value := val.MapIndex(key).Interface()
			
			// 检查敏感字段名
			if j.isSensitiveFieldName(keyStr) {
				result[keyStr] = "[REDACTED]"
			} else {
				result[keyStr] = j.sanitizeValue(value, visited)
			}
		}
		return result
		
	case reflect.Slice, reflect.Array:
		length := val.Len()
		result := make([]interface{}, length)
		for i := 0; i < length; i++ {
			result[i] = j.sanitizeValue(val.Index(i).Interface(), visited)
		}
		return result
		
	case reflect.Struct:
		result := make(map[string]interface{})
		for i := 0; i < val.NumField(); i++ {
			field := typ.Field(i)
			
			// 跳过非导出字段
			if !val.Field(i).CanInterface() {
				continue
			}
			
			fieldName := field.Name
			jsonTag := field.Tag.Get("json")
			if jsonTag != "" {
				parts := strings.Split(jsonTag, ",")
				if parts[0] != "" && parts[0] != "-" {
					fieldName = parts[0]
				}
				// 跳过omitempty的空值字段
				if strings.Contains(jsonTag, "omitempty") && j.isZeroValue(val.Field(i)) {
					continue
				}
			}
			
			// 检查敏感字段
			if j.isSensitiveFieldName(fieldName) {
				result[fieldName] = "[REDACTED]"
			} else {
				result[fieldName] = j.sanitizeValue(val.Field(i).Interface(), visited)
			}
		}
		return result
		
	default:
		return v
	}
}

// isSensitiveField 检查是否为敏感字段值
func (j *JSONHelper) isSensitiveField(value string) bool {
	sensitivePatterns := []string{
		"password", "token", "secret", "key", "auth",
		"credential", "private", "api_key", "access_token",
	}
	
	lower := strings.ToLower(value)
	for _, pattern := range sensitivePatterns {
		if strings.Contains(lower, pattern) {
			return true
		}
	}
	return false
}

// isSensitiveFieldName 检查是否为敏感字段名
func (j *JSONHelper) isSensitiveFieldName(fieldName string) bool {
	sensitiveFields := []string{
		"password", "token", "secret", "key", "auth",
		"credential", "private_key", "api_key", "access_token",
		"refresh_token", "session_id", "csrf_token",
		"authorization", "cookie", "x-api-key",
	}
	
	lower := strings.ToLower(fieldName)
	for _, sensitive := range sensitiveFields {
		if strings.Contains(lower, sensitive) {
			return true
		}
	}
	return false
}

// isZeroValue 检查是否为零值
func (j *JSONHelper) isZeroValue(v reflect.Value) bool {
	switch v.Kind() {
	case reflect.String:
		return v.String() == ""
	case reflect.Int, reflect.Int8, reflect.Int16, reflect.Int32, reflect.Int64:
		return v.Int() == 0
	case reflect.Uint, reflect.Uint8, reflect.Uint16, reflect.Uint32, reflect.Uint64:
		return v.Uint() == 0
	case reflect.Float32, reflect.Float64:
		return v.Float() == 0
	case reflect.Bool:
		return !v.Bool()
	case reflect.Slice, reflect.Map, reflect.Array:
		return v.Len() == 0
	case reflect.Ptr, reflect.Interface:
		return v.IsNil()
	default:
		return false
	}
}

// mergeMapRecursive 递归合并map
func (j *JSONHelper) mergeMapRecursive(dst, src map[string]interface{}) map[string]interface{} {
	result := make(map[string]interface{})
	
	// 复制dst
	for k, v := range dst {
		result[k] = v
	}
	
	// 合并src
	for k, v := range src {
		if dstVal, exists := result[k]; exists {
			// 如果两边都是map，递归合并
			if dstMap, dstOk := dstVal.(map[string]interface{}); dstOk {
				if srcMap, srcOk := v.(map[string]interface{}); srcOk {
					result[k] = j.mergeMapRecursive(dstMap, srcMap)
					continue
				}
			}
		}
		// 否则直接覆盖
		result[k] = v
	}
	
	return result
}

// 全局实例
var DefaultJSONHelper = NewJSONHelper()

// 便捷函数
func SafeMarshal(v interface{}) ([]byte, error) {
	return DefaultJSONHelper.SafeMarshal(v)
}

func SafeUnmarshal(data []byte, v interface{}) error {
	return DefaultJSONHelper.SafeUnmarshal(data, v)
}

func PrettyMarshal(v interface{}) ([]byte, error) {
	return DefaultJSONHelper.PrettyMarshal(v)
}

func CompactMarshal(v interface{}) ([]byte, error) {
	return DefaultJSONHelper.CompactMarshal(v)
}

func ValidateJSON(data []byte) error {
	return DefaultJSONHelper.ValidateJSON(data)
}