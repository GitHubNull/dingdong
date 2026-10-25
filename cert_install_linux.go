//go:build linux

package main

import (
	"bytes"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
)

const caNickname = "Goditing CA"

// installRootCA Linux：用户级 NSS 库（Chrome/Edge）+ 系统信任存储（pkexec 授权）
func installRootCA(pemBytes []byte) map[string]interface{} {
	details := []string{}
	success := true

	tmpName, err := writeCATempFile(pemBytes)
	if err != nil {
		return map[string]interface{}{
			"success": false,
			"message": "创建临时证书文件失败",
			"details": err.Error(),
		}
	}
	defer os.Remove(tmpName)

	// 1) 用户级 NSS 数据库（无需 root，Chrome/Edge on Linux 生效）
	certutilPath, lookErr := exec.LookPath("certutil")
	if lookErr != nil {
		// 缺少 certutil（libnss3-tools）时自动补齐：Chrome/Edge 只信任 NSS 用户库，
		// 系统 CA 目录（update-ca-certificates）仅对 curl/OpenSSL 生效
		if aptPath, aptErr := exec.LookPath("apt-get"); aptErr == nil {
			if _, pkErr := exec.LookPath("pkexec"); pkErr == nil {
				cmd := exec.Command("pkexec", aptPath, "install", "-y", "libnss3-tools")
				if out, installErr := cmd.CombinedOutput(); installErr != nil {
					details = append(details, fmt.Sprintf("自动安装 libnss3-tools 失败: %v (%s)", installErr, strings.TrimSpace(string(out))))
				}
				certutilPath, lookErr = exec.LookPath("certutil")
			}
		}
	}

	chromeReady := false
	if lookErr == nil {
		home, err := os.UserHomeDir()
		if err == nil {
			nssDir := filepath.Join(home, ".pki", "nssdb")
			os.MkdirAll(nssDir, 0700)
			db := "sql:" + nssDir
			// 先删除同名证书，保证幂等
			exec.Command(certutilPath, "-d", db, "-D", "-n", caNickname).Run()
			cmd := exec.Command(certutilPath, "-d", db, "-A", "-t", "C,,", "-n", caNickname, "-i", tmpName)
			if out, err := cmd.CombinedOutput(); err != nil {
				success = false
				details = append(details, fmt.Sprintf("NSS 库导入失败: %v (%s)", err, strings.TrimSpace(string(out))))
			} else {
				// 导入后主动校验，避免“显示成功但浏览器仍不信任”
				checkCmd := exec.Command(certutilPath, "-d", db, "-L", "-n", caNickname)
				if out, checkErr := checkCmd.CombinedOutput(); checkErr != nil {
					success = false
					details = append(details, "NSS 库导入校验失败: "+strings.TrimSpace(string(out)))
				} else {
					chromeReady = true
					details = append(details, "已导入用户级 NSS 证书库（Chrome/Edge）并校验通过")
				}
			}
		}
	} else {
		success = false
		details = append(details, "无法导入 Chrome/Edge 所需的 NSS 证书库：缺少 certutil 且自动安装未成功。请手动执行: sudo apt install -y libnss3-tools，然后重新点击安装")
	}

	// 2) 系统信任存储（pkexec 弹出 GUI 授权框）
	if _, err := exec.LookPath("pkexec"); err == nil {
		target := filepath.Join("/usr/local/share/ca-certificates", "goditing.crt")
		// install -m 644：覆盖已有文件时也能修正权限（旧版本装出 0600 的文件会让
		// update-ca-certificates 跳过它，系统 bundle 里永远没有这张证书）
		cmd := exec.Command("pkexec", "install", "-m", "644", tmpName, target)
		if out, err := cmd.CombinedOutput(); err != nil {
			success = false
			details = append(details, fmt.Sprintf("系统证书目录写入失败（可能取消了授权）: %v (%s)", err, strings.TrimSpace(string(out))))
		} else {
			cmd = exec.Command("pkexec", "update-ca-certificates")
			if out, err := cmd.CombinedOutput(); err != nil {
				success = false
				details = append(details, fmt.Sprintf("update-ca-certificates 失败: %v (%s)", err, strings.TrimSpace(string(out))))
			} else {
				details = append(details, "已安装到系统信任存储")
				// 校验证书真的进了系统 bundle，避免“显示成功但浏览器仍不信任”
				if bundle, err := os.ReadFile("/etc/ssl/certs/ca-certificates.crt"); err == nil {
					if bytes.Contains(bundle, pemBytes) {
						details = append(details, "已验证证书存在于系统 CA bundle (/etc/ssl/certs/ca-certificates.crt)")
					} else {
						success = false
						details = append(details, "警告：系统 CA bundle 中未找到该证书，浏览器可能仍不信任。请重试安装或手动执行: sudo update-ca-certificates")
					}
				}
			}
		}
	} else {
		success = false
		details = append(details, "未找到 pkexec，无法自动安装系统信任存储。手动执行: "+
			"sudo cp "+caCertPath()+" /usr/local/share/ca-certificates/goditing.crt && sudo update-ca-certificates")
	}

	details = append(details, "Firefox 不走系统证书库，请在 设置→隐私与安全→查看证书→证书颁发机构 中手动导入 "+caCertPath())
	details = append(details, "安装后如浏览器仍提示证书不受信任，请完全退出并重启浏览器（Chrome/Edge 只在启动时加载系统根证书）")

	message := "CA 证书安装完成"
	if chromeReady {
		message = "CA 证书安装完成（Chrome/Edge 已信任，重启浏览器后生效）"
	}
	if !success {
		message = "CA 证书安装未完成，请查看详细信息"
	}
	return map[string]interface{}{
		"success": success,
		"message": message,
		"details": strings.Join(details, "\n"),
	}
}
