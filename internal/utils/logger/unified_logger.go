package logger

import (
	"fmt"
	"io"
	"path/filepath"
	"runtime"
	"strings"
	"time"

	"github.com/sirupsen/logrus"
)

// LogLevel 日志级别
type LogLevel string

const (
	// DebugLevel 调试级别
	DebugLevel LogLevel = "DEBUG"
	// InfoLevel 信息级别
	InfoLevel LogLevel = "INFO"
	// WarnLevel 警告级别
	WarnLevel LogLevel = "WARN"
	// ErrorLevel 错误级别
	ErrorLevel LogLevel = "ERROR"
	// FatalLevel 致命错误级别
	FatalLevel LogLevel = "FATAL"
)

// UnifiedFormatter 统一格式化器
// 格式: [2026-04-02 20:33:56.743] [INFO] main.go:32 - User login succeeded. userId=12345, device=Android
type UnifiedFormatter struct{}

// Format 实现logrus.Formatter接口
func (f *UnifiedFormatter) Format(entry *logrus.Entry) ([]byte, error) {
	// 时间格式: [2026-04-02 20:33:56.743]
	timestamp := fmt.Sprintf("[%s]", entry.Time.Format("2006-01-02 15:04:05.000"))

	// 级别格式: [INFO]
	level := fmt.Sprintf("[%s]", strings.ToUpper(entry.Level.String()))

	// 获取调用位置
	caller := getCaller()

	// 构建消息
	message := entry.Message

	// 如果有字段，添加到消息后面
	if len(entry.Data) > 0 {
		var fields []string
		for key, value := range entry.Data {
			fields = append(fields, fmt.Sprintf("%s=%v", key, value))
		}
		if message != "" {
			message = fmt.Sprintf("%s. %s", message, strings.Join(fields, ", "))
		} else {
			message = strings.Join(fields, ", ")
		}
	}

	// 最终格式: [timestamp] [level] caller - message
	logLine := fmt.Sprintf("%s %s %s - %s\n", timestamp, level, caller, message)

	return []byte(logLine), nil
}

// getCaller 获取调用者信息
func getCaller() string {
	// 跳过runtime.Callers、getCaller、logrus内部调用等
	for i := 3; i < 10; i++ {
		pc, file, line, ok := runtime.Caller(i)
		if !ok {
			break
		}

		// 获取函数名
		fn := runtime.FuncForPC(pc)
		if fn == nil {
			continue
		}

		funcName := fn.Name()

		// 跳过logrus内部调用和当前包的调用
		if strings.Contains(funcName, "github.com/sirupsen/logrus") ||
			strings.Contains(funcName, "goditing-wails/internal/utils/logger") {
			continue
		}

		// 只保留文件名
		fileName := filepath.Base(file)

		return fmt.Sprintf("%s:%d", fileName, line)
	}

	return "unknown:0"
}

// UnifiedLogger 统一日志器
type UnifiedLogger struct {
	logger *logrus.Logger
}

// Config 日志配置
type Config struct {
	Level       LogLevel `json:"level"`        // 日志级别
	EnableFile  bool     `json:"enable_file"`  // 是否启用文件输出
	EnableColor bool     `json:"enable_color"` // 是否启用彩色输出
	FilePath    string   `json:"file_path"`    // 文件路径
}

// DefaultConfig 默认配置
func DefaultConfig() Config {
	return Config{
		Level:       InfoLevel,
		EnableFile:  true,
		EnableColor: false,
		FilePath:    "",
	}
}

// NewUnifiedLogger 创建统一日志器
func NewUnifiedLogger(config Config) *UnifiedLogger {
	logger := logrus.New()

	// 设置日志级别
	switch config.Level {
	case DebugLevel:
		logger.SetLevel(logrus.DebugLevel)
	case InfoLevel:
		logger.SetLevel(logrus.InfoLevel)
	case WarnLevel:
		logger.SetLevel(logrus.WarnLevel)
	case ErrorLevel:
		logger.SetLevel(logrus.ErrorLevel)
	case FatalLevel:
		logger.SetLevel(logrus.FatalLevel)
	default:
		logger.SetLevel(logrus.InfoLevel)
	}

	// 设置统一格式化器
	logger.SetFormatter(&UnifiedFormatter{})

	return &UnifiedLogger{
		logger: logger,
	}
}

// Debug 调试日志
func (l *UnifiedLogger) Debug(msg string, fields ...map[string]interface{}) {
	entry := l.logger.WithTime(time.Now())
	if len(fields) > 0 {
		entry = entry.WithFields(logrus.Fields(fields[0]))
	}
	entry.Debug(msg)
}

// Info 信息日志
func (l *UnifiedLogger) Info(msg string, fields ...map[string]interface{}) {
	entry := l.logger.WithTime(time.Now())
	if len(fields) > 0 {
		entry = entry.WithFields(logrus.Fields(fields[0]))
	}
	entry.Info(msg)
}

// Warn 警告日志
func (l *UnifiedLogger) Warn(msg string, fields ...map[string]interface{}) {
	entry := l.logger.WithTime(time.Now())
	if len(fields) > 0 {
		entry = entry.WithFields(logrus.Fields(fields[0]))
	}
	entry.Warn(msg)
}

// Error 错误日志
func (l *UnifiedLogger) Error(msg string, fields ...map[string]interface{}) {
	entry := l.logger.WithTime(time.Now())
	if len(fields) > 0 {
		entry = entry.WithFields(logrus.Fields(fields[0]))
	}
	entry.Error(msg)
}

// Fatal 致命错误日志
func (l *UnifiedLogger) Fatal(msg string, fields ...map[string]interface{}) {
	entry := l.logger.WithTime(time.Now())
	if len(fields) > 0 {
		entry = entry.WithFields(logrus.Fields(fields[0]))
	}
	entry.Fatal(msg)
}

// Debugf 格式化调试日志
func (l *UnifiedLogger) Debugf(format string, args ...interface{}) {
	l.Debug(fmt.Sprintf(format, args...))
}

// Infof 格式化信息日志
func (l *UnifiedLogger) Infof(format string, args ...interface{}) {
	l.Info(fmt.Sprintf(format, args...))
}

// Warnf 格式化警告日志
func (l *UnifiedLogger) Warnf(format string, args ...interface{}) {
	l.Warn(fmt.Sprintf(format, args...))
}

// Errorf 格式化错误日志
func (l *UnifiedLogger) Errorf(format string, args ...interface{}) {
	l.Error(fmt.Sprintf(format, args...))
}

// Fatalf 格式化致命错误日志
func (l *UnifiedLogger) Fatalf(format string, args ...interface{}) {
	l.Fatal(fmt.Sprintf(format, args...))
}

// SetOutput 设置输出目标
func (l *UnifiedLogger) SetOutput(output interface{}) {
	if writer, ok := output.(io.Writer); ok {
		l.logger.SetOutput(writer)
	}
}

// GetLogrusLogger 获取底层logrus实例（用于兼容现有代码）
func (l *UnifiedLogger) GetLogrusLogger() *logrus.Logger {
	return l.logger
}

// 全局日志器实例
var (
	defaultLogger *UnifiedLogger
)

// InitGlobalLogger 初始化全局日志器
func InitGlobalLogger(config Config) {
	defaultLogger = NewUnifiedLogger(config)
}

// GetGlobalLogger 获取全局日志器
func GetGlobalLogger() *UnifiedLogger {
	if defaultLogger == nil {
		defaultLogger = NewUnifiedLogger(DefaultConfig())
	}
	return defaultLogger
}

// 全局便捷方法
func Debug(msg string, fields ...map[string]interface{}) {
	GetGlobalLogger().Debug(msg, fields...)
}

func Info(msg string, fields ...map[string]interface{}) {
	GetGlobalLogger().Info(msg, fields...)
}

func Warn(msg string, fields ...map[string]interface{}) {
	GetGlobalLogger().Warn(msg, fields...)
}

func Error(msg string, fields ...map[string]interface{}) {
	GetGlobalLogger().Error(msg, fields...)
}

func Fatal(msg string, fields ...map[string]interface{}) {
	GetGlobalLogger().Fatal(msg, fields...)
}

func Debugf(format string, args ...interface{}) {
	GetGlobalLogger().Debugf(format, args...)
}

func Infof(format string, args ...interface{}) {
	GetGlobalLogger().Infof(format, args...)
}

func Warnf(format string, args ...interface{}) {
	GetGlobalLogger().Warnf(format, args...)
}

func Errorf(format string, args ...interface{}) {
	GetGlobalLogger().Errorf(format, args...)
}

func Fatalf(format string, args ...interface{}) {
	GetGlobalLogger().Fatalf(format, args...)
}
