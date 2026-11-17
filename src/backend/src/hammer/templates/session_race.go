
// 会话/Token 并发刷新竞态检测 (Session/Token Race Condition)
// 测试场景：同一会话/Token 在高并发下被同时刷新，检测会话状态是否异常。
// Token 刷新接口通常需要保证原子性，并发刷新可能导致 Token 失效或会话混乱。
//
// 使用方法：
// 1. 在请求编辑器中填入 Token 刷新接口的 HTTP 请求（如 POST /api/auth/refresh）
// 2. 请求头中包含 Bearer Token
// 3. 选择此模板，设置并发数
// 4. 启动测试，观察是否有 Token 失效、多次刷新成功等异常

package main

import (
	"fmt"
	"hammer/hammer"
)

func Attack() {
	hammer.SetConcurrency(30)  // 30 个并发请求同时刷新
	hammer.SetPipeline(1)      // 每个连接一个请求
	hammer.SetTimeout(8000)    // 单请求超时 8 秒
	// hammer.SetBlast(true)      // 高并发优化：启用 Blast 模式（爆破式并发）
	// hammer.SetBlastDelay(30)   // Blast 模式下各 VU 分批间隔（毫秒）

	hammer.Log("会话/Token 并发刷新检测开始", 1)

	baseReq := hammer.BaseRequest()
	if baseReq == nil {
		hammer.Log("基础请求为空，请先在请求编辑器中填入 HTTP 请求", 3)
		return
	}

	// 所有请求携带同一个 Token，并发刷新
	refreshCount := 0
	errorCount := 0

	for i := 0; i < 60; i++ {
		req := baseReq.Clone()
		req.SetHeader("X-Refresh-Seq", fmt.Sprintf("%d", i))

		req.UpdateRaw()

		seq := i
		hammer.Queue(req, func(resp *hammer.Response) {
			status := resp.StatusCode

			if status == 200 {
				refreshCount++
				hammer.Log(fmt.Sprintf("[?] VU-%d 第%d次刷新成功 (状态码=%d)，已成功 %d 次",
					hammer.VuIndex(), seq, status, refreshCount), 1)
				if refreshCount > 1 {
					resp.MarkColor = "#ef4444"
					resp.MarkNote = "存在问题"
					hammer.MarkIssue("session_race", resp)
				} else {
					resp.MarkColor = "#22c55e"
					resp.MarkNote = "无问题"
				}
			} else if status == 401 || status == 403 {
				resp.MarkColor = "#ef4444"
				resp.MarkNote = "存在问题"
				hammer.Log(fmt.Sprintf("[!] VU-%d 第%d次刷新被拒绝 (状态码=%d)，Token 可能已失效",
					hammer.VuIndex(), seq, status), 2)
				errorCount++
			} else if status >= 500 {
				resp.MarkColor = "#ef4444"
				resp.MarkNote = "存在问题"
				hammer.Log(fmt.Sprintf("[!] VU-%d 第%d次服务器错误 (状态码=%d)，可能是刷新竞态导致",
					hammer.VuIndex(), seq, status), 2)
				errorCount++
				hammer.MarkIssue("token_race", resp)
			} else {
				resp.MarkColor = "#22c55e"
				resp.MarkNote = "无问题"
			}
		})
	}

	hammer.Log(fmt.Sprintf("会话刷新检测完成：成功 %d 次，异常 %d 次，VU-%d",
		refreshCount, errorCount, hammer.VuIndex()), 1)
}
