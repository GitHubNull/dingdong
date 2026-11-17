
// VPS 重装并发竞态检测 (VPS Reinstall Race Condition)
// 测试场景：对同一台 VPS 并发发起重装请求，检测并发操作是否有竞态问题。
//
// 使用方法：
// 1. 在请求编辑器中填入 VPS 重装接口的 HTTP 请求（POST /api/v1/vps/6/reinstall）
// 2. 选择此模板，启动测试

package main

import (
	"fmt"
	"hammer/hammer"
)

func Attack() {
	hammer.SetConcurrency(50)
	hammer.SetPipeline(1)
	hammer.SetTimeout(15000)
	// hammer.SetBlast(true)      // 高并发优化：启用 Blast 模式（爆破式并发）
	// hammer.SetBlastDelay(50)   // Blast 模式下各 VU 分批间隔（毫秒）

	hammer.Log("VPS 重装并发竞态检测开始", 1)

	baseReq := hammer.BaseRequest()
	if baseReq == nil {
		hammer.Log("基础请求为空，请先在请求编辑器中填入 HTTP 请求", 3)
		return
	}

	hammer.Log(fmt.Sprintf("基础请求: %s %s", baseReq.Method, baseReq.URL), 1)

	for i := 0; i < 150; i++ {
		req := baseReq.Clone()

		if len(req.Body) > 0 {
			body := string(req.Body)
			body = fmt.Sprintf(body, "Ubuntu 22.04")
			req.SetBody([]byte(body))
		}

		req.SetHeader("X-Request-Id", fmt.Sprintf("race-vu%d-iter%d", hammer.VuIndex(), i))

		req.UpdateRaw()

		seq := i
		hammer.Queue(req, func(resp *hammer.Response) {
			status := resp.StatusCode

			if status == 200 || status == 201 {
				resp.MarkColor = "#ef4444"
				resp.MarkNote = "存在问题"
				hammer.Log(
					fmt.Sprintf("[!!!] VU-%d 第%d次：重装成功 (状态码=%d) —— 竞态漏洞！",
						hammer.VuIndex(), seq, status),
					2,
				)
				hammer.MarkIssue("duplicate_reinstall_success", resp)
			} else if status == 409 {
				resp.MarkColor = "#22c55e"
				resp.MarkNote = "无问题"
				hammer.Log(
					fmt.Sprintf("VU-%d 第%d次：重装被拒绝 (状态码=409) —— 竞态保护生效",
						hammer.VuIndex(), seq),
					0,
				)
			} else if status >= 500 {
				resp.MarkColor = "#ef4444"
				resp.MarkNote = "存在问题"
				hammer.Log(
					fmt.Sprintf("[!] VU-%d 第%d次：服务器错误 (状态码=%d)",
						hammer.VuIndex(), seq, status),
					2,
				)
				hammer.MarkIssue("server_error_on_race", resp)
			} else {
				resp.MarkColor = "#22c55e"
				resp.MarkNote = "无问题"
				hammer.Log(
					fmt.Sprintf("VU-%d 第%d次：状态码=%d",
						hammer.VuIndex(), seq, status),
					1,
				)
			}
		})
	}

	hammer.Log(fmt.Sprintf("VPS 重装并发检测完成，VU-%d 共发送 %d 个请求",
		hammer.VuIndex(), hammer.Iteration()), 1)
}
