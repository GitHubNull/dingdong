//go:build windows

package main

import (
	"os"
	"os/exec"
	"strings"
)

// installRootCA Windows：导入当前用户 Root 存储（无需管理员权限，Chrome/Edge/系统生效）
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

	cmd := exec.Command("certutil", "-addstore", "-user", "Root", tmpName)
	out, err := cmd.CombinedOutput()
	details := "certutil 输出: " + strings.TrimSpace(string(out)) +
		"\nFirefox 不走系统证书库，请在 设置→隐私与安全→证书 中手动导入"
	if err != nil {
		return map[string]interface{}{
			"success": false,
			"message": "安装失败（certutil 返回错误）",
			"details": details,
		}
	}
	return map[string]interface{}{
		"success": true,
		"message": "CA 证书已安装到当前用户信任存储",
		"details": details,
	}
}
