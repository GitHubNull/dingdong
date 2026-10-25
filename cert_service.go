package main

import (
	"crypto/sha256"
	"crypto/x509"
	"encoding/pem"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"goditing-wails/internal/utils/logger"
)

const caCertFileName = "ca.crt"

// caCertPath 返回根 CA 证书文件路径（与 app.go startup 中的目录约定一致）
func caCertPath() string {
	return filepath.Join(".", "certs", caCertFileName)
}

// parseRootCA 解析 PEM 中的第一张证书
func parseRootCA(pemBytes []byte) *x509.Certificate {
	block, _ := pem.Decode(pemBytes)
	if block == nil {
		return nil
	}
	cert, err := x509.ParseCertificate(block.Bytes)
	if err != nil {
		return nil
	}
	return cert
}

// formatFingerprint 输出冒号分隔的 SHA-256 指纹（Burp 风格）
func formatFingerprint(raw []byte) string {
	sum := sha256.Sum256(raw)
	parts := make([]string, len(sum))
	for i, b := range sum {
		parts[i] = fmt.Sprintf("%02X", b)
	}
	return strings.Join(parts, ":")
}

// GetCACertificateInfo 返回根 CA 证书信息（路径、主题、SHA-256 指纹、有效期）
func (a *App) GetCACertificateInfo() (map[string]interface{}, error) {
	path := caCertPath()
	info := map[string]interface{}{
		"exists":    false,
		"path":      path,
		"subject":   "",
		"sha256":    "",
		"not_after": "",
	}

	if a.certManager != nil {
		if pemBytes, err := a.certManager.GetRootCAPEM(); err == nil {
			if cert := parseRootCA(pemBytes); cert != nil {
				info["exists"] = true
				info["subject"] = cert.Subject.String()
				info["sha256"] = formatFingerprint(cert.Raw)
				info["not_after"] = cert.NotAfter.Format("2006-01-02")
				return info, nil
			}
		}
	}

	if _, err := os.Stat(path); err == nil {
		info["exists"] = true
	}
	return info, nil
}

// InstallCACertificate 将根 CA 安装到系统信任存储（按平台分发到 installRootCA）
func (a *App) InstallCACertificate() (map[string]interface{}, error) {
	if a.certManager == nil {
		return nil, fmt.Errorf("certificate manager not initialized")
	}

	pemBytes, err := a.certManager.GetRootCAPEM()
	if err != nil {
		return nil, fmt.Errorf("failed to load CA certificate: %w", err)
	}

	result := installRootCA(pemBytes)
	logger.Info("Install CA certificate finished", map[string]interface{}{
		"success": result["success"],
		"message": result["message"],
	})
	return result, nil
}

// writeCATempFile 将 PEM 写入临时文件供外部命令使用
func writeCATempFile(pemBytes []byte) (string, error) {
	tmpFile, err := os.CreateTemp("", "goditing-ca-*.crt")
	if err != nil {
		return "", err
	}
	if _, err := tmpFile.Write(pemBytes); err != nil {
		tmpFile.Close()
		os.Remove(tmpFile.Name())
		return "", err
	}
	if err := tmpFile.Close(); err != nil {
		os.Remove(tmpFile.Name())
		return "", err
	}
	// 系统证书目录要求所有用户可读（CreateTemp 默认 0600，cp 到
	// /usr/local/share/ca-certificates 后会导致更新证书包时内容进不了系统 bundle）
	if err := os.Chmod(tmpFile.Name(), 0644); err != nil {
		os.Remove(tmpFile.Name())
		return "", err
	}
	return tmpFile.Name(), nil
}
