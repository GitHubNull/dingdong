//go:build darwin

package main

import (
	"fmt"
	"os"
	"os/exec"
	"strings"
)

// installRootCA macOS：写入系统钥匙串（需要管理员权限，失败时给出手动命令）
func installRootCA(pemBytes []byte) map[string]interface{} {
	tmpName, err := writeCATempFile(pemBytes)
	if err != nil {
		return map[string]interface{}{
			"success": false,
			"message": "创建临时证书文件失败",
			"details": err.Error(),
		}
	}
	defer os.Remove(tmpName)

	cmd := exec.Command("security", "add-trusted-cert", "-d", "-r", "trustRoot",
		"-k", "/Library/Keychains/System.keychain", tmpName)
	out, err := cmd.CombinedOutput()
	if err != nil {
		return map[string]interface{}{
			"success": false,
			"message": "安装失败（需要管理员权限）",
			"details": fmt.Sprintf("手动执行: sudo security add-trusted-cert -d -r trustRoot -k /Library/Keychains/System.keychain %s\nsecurity 输出: %s",
				caCertPath(), strings.TrimSpace(string(out))),
		}
	}
	return map[string]interface{}{
		"success": true,
		"message": "CA 证书已安装到系统钥匙串",
		"details":  "Firefox 不走系统证书库，请在设置中手动导入",
	}
}
