// Package validation 提供参数验证工具
package validation

import (
	"errors"
	"fmt"
	"reflect"
	"regexp"
	"strconv"
	"strings"
)

// Validator 验证器结构
type Validator struct {
	errors map[string][]string
}

// New 创建新的验证器
func New() *Validator {
	return &Validator{
		errors: make(map[string][]string),
	}
}

// AddError 添加验证错误
func (v *Validator) AddError(field, message string) {
	v.errors[field] = append(v.errors[field], message)
}

// HasErrors 检查是否有验证错误
func (v *Validator) HasErrors() bool {
	return len(v.errors) > 0
}

// Errors 获取所有验证错误
func (v *Validator) Errors() map[string][]string {
	return v.errors
}

// FirstError 获取第一个错误信息
func (v *Validator) FirstError() string {
	for _, messages := range v.errors {
		if len(messages) > 0 {
			return messages[0]
		}
	}
	return ""
}

// Required 验证必填字段
func (v *Validator) Required(field string, value interface{}) *Validator {
	if isEmpty(value) {
		v.AddError(field, fmt.Sprintf("%s is required", field))
	}
	return v
}

// MinLength 验证最小长度
func (v *Validator) MinLength(field string, value string, min int) *Validator {
	if len(value) < min {
		v.AddError(field, fmt.Sprintf("%s must be at least %d characters", field, min))
	}
	return v
}

// MaxLength 验证最大长度
func (v *Validator) MaxLength(field string, value string, max int) *Validator {
	if len(value) > max {
		v.AddError(field, fmt.Sprintf("%s must not exceed %d characters", field, max))
	}
	return v
}

// Email 验证邮箱格式
func (v *Validator) Email(field string, value string) *Validator {
	if value != "" {
		emailRegex := regexp.MustCompile(`^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$`)
		if !emailRegex.MatchString(value) {
			v.AddError(field, fmt.Sprintf("%s must be a valid email address", field))
		}
	}
	return v
}

// URL 验证URL格式
func (v *Validator) URL(field string, value string) *Validator {
	if value != "" {
		urlRegex := regexp.MustCompile(`^https?://[^\s/$.?#].[^\s]*$`)
		if !urlRegex.MatchString(value) {
			v.AddError(field, fmt.Sprintf("%s must be a valid URL", field))
		}
	}
	return v
}

// In 验证值是否在允许的范围内
func (v *Validator) In(field string, value interface{}, allowed []interface{}) *Validator {
	found := false
	for _, item := range allowed {
		if value == item {
			found = true
			break
		}
	}
	if !found {
		v.AddError(field, fmt.Sprintf("%s must be one of: %v", field, allowed))
	}
	return v
}

// Range 验证数值范围
func (v *Validator) Range(field string, value, min, max int) *Validator {
	if value < min || value > max {
		v.AddError(field, fmt.Sprintf("%s must be between %d and %d", field, min, max))
	}
	return v
}

// Positive 验证正数
func (v *Validator) Positive(field string, value int) *Validator {
	if value <= 0 {
		v.AddError(field, fmt.Sprintf("%s must be positive", field))
	}
	return v
}

// NonNegative 验证非负数
func (v *Validator) NonNegative(field string, value int) *Validator {
	if value < 0 {
		v.AddError(field, fmt.Sprintf("%s must not be negative", field))
	}
	return v
}

// Pattern 验证正则表达式模式
func (v *Validator) Pattern(field string, value, pattern string) *Validator {
	if value != "" {
		regex, err := regexp.Compile(pattern)
		if err != nil {
			v.AddError(field, fmt.Sprintf("Invalid pattern for %s", field))
			return v
		}
		if !regex.MatchString(value) {
			v.AddError(field, fmt.Sprintf("%s format is invalid", field))
		}
	}
	return v
}

// HTTPMethod 验证HTTP方法
func (v *Validator) HTTPMethod(field string, value string) *Validator {
	allowedMethods := []string{"GET", "POST", "PUT", "DELETE", "PATCH", "HEAD", "OPTIONS"}
	found := false
	for _, method := range allowedMethods {
		if strings.ToUpper(value) == method {
			found = true
			break
		}
	}
	if !found {
		v.AddError(field, fmt.Sprintf("%s must be a valid HTTP method", field))
	}
	return v
}

// Port 验证端口号
func (v *Validator) Port(field string, value int) *Validator {
	if value < 1 || value > 65535 {
		v.AddError(field, fmt.Sprintf("%s must be a valid port number (1-65535)", field))
	}
	return v
}

// isEmpty 检查值是否为空
func isEmpty(value interface{}) bool {
	if value == nil {
		return true
	}

	v := reflect.ValueOf(value)
	switch v.Kind() {
	case reflect.String:
		return strings.TrimSpace(v.String()) == ""
	case reflect.Array, reflect.Slice, reflect.Map, reflect.Chan:
		return v.Len() == 0
	case reflect.Ptr, reflect.Interface:
		if v.IsNil() {
			return true
		}
		return isEmpty(v.Elem().Interface())
	default:
		return false
	}
}

// ValidateStruct 验证结构体（基于标签）
func ValidateStruct(s interface{}) error {
	v := reflect.ValueOf(s)
	t := reflect.TypeOf(s)

	if v.Kind() == reflect.Ptr {
		v = v.Elem()
		t = t.Elem()
	}

	if v.Kind() != reflect.Struct {
		return errors.New("value must be a struct")
	}

	validator := New()

	for i := 0; i < v.NumField(); i++ {
		field := t.Field(i)
		value := v.Field(i)

		// 跳过非导出字段
		if !value.CanInterface() {
			continue
		}

		validateTag := field.Tag.Get("validate")
		if validateTag == "" {
			continue
		}

		fieldName := field.Name
		if jsonTag := field.Tag.Get("json"); jsonTag != "" {
			parts := strings.Split(jsonTag, ",")
			if parts[0] != "" && parts[0] != "-" {
				fieldName = parts[0]
			}
		}

		rules := strings.Split(validateTag, ",")
		for _, rule := range rules {
			parts := strings.Split(rule, "=")
			ruleName := strings.TrimSpace(parts[0])
			var ruleValue string
			if len(parts) > 1 {
				ruleValue = strings.TrimSpace(parts[1])
			}

			switch ruleName {
			case "required":
				validator.Required(fieldName, value.Interface())

			case "email":
				if value.Kind() == reflect.String {
					validator.Email(fieldName, value.String())
				}

			case "url":
				if value.Kind() == reflect.String {
					validator.URL(fieldName, value.String())
				}

			case "min":
				if minVal, err := strconv.Atoi(ruleValue); err == nil {
					if value.Kind() == reflect.String {
						validator.MinLength(fieldName, value.String(), minVal)
					} else if value.Kind() == reflect.Int {
						validator.Range(fieldName, int(value.Int()), minVal, int(^uint(0)>>1))
					}
				}

			case "max":
				if maxVal, err := strconv.Atoi(ruleValue); err == nil {
					if value.Kind() == reflect.String {
						validator.MaxLength(fieldName, value.String(), maxVal)
					} else if value.Kind() == reflect.Int {
						validator.Range(fieldName, int(value.Int()), 0, maxVal)
					}
				}

			case "positive":
				if value.Kind() == reflect.Int {
					validator.Positive(fieldName, int(value.Int()))
				}

			case "http_method":
				if value.Kind() == reflect.String {
					validator.HTTPMethod(fieldName, value.String())
				}

			case "port":
				if value.Kind() == reflect.Int {
					validator.Port(fieldName, int(value.Int()))
				}
			}
		}
	}

	if validator.HasErrors() {
		return fmt.Errorf("validation failed: %v", validator.Errors())
	}

	return nil
}

// ValidationError 验证错误类型
type ValidationError struct {
	Field   string `json:"field"`
	Message string `json:"message"`
}

// ToValidationErrors 将验证器错误转换为ValidationError切片
func (v *Validator) ToValidationErrors() []ValidationError {
	var errors []ValidationError
	for field, messages := range v.errors {
		for _, message := range messages {
			errors = append(errors, ValidationError{
				Field:   field,
				Message: message,
			})
		}
	}
	return errors
}