
// 接口幂等性并发检测 (Idempotency Test)
// 测试场景：高并发下发送完全相同的请求，检测接口是否正确实现了幂等性。
// 支付、扣款、资源创建等接口应该保证相同请求只生效一次，并发时不能重复执行。
//
// 使用方法：
// 1. 在请求编辑器中填入目标接口的 HTTP 请求（如 POST /api/payment/create）
// 2. 请求头中包含幂等键（如 Idempotency-Key: test-key-001）
// 3. 选择此模板，设置并发数
// 4. 启动测试，观察是否有多于 1 次的有效处理

package main

import (
	"fmt"
	"hammer/hammer"
)

func Attack() {
	hammer.SetConcurrency(50)  // 50 个并发请求
	hammer.SetPipeline(1)      // 每个连接一个请求
	hammer.SetTimeout(10000)   // 单请求超时 10 秒
	// hammer.SetBlast(true)      // 高并发优化：启用 Blast 模式（爆破式并发）
	// hammer.SetBlastDelay(50)   // Blast 模式下各 VU 分批间隔（毫秒）

	hammer.Log("接口幂等性并发检测开始", 1)

	baseReq := hammer.BaseRequest()
	if baseReq == nil {
		hammer.Log("基础请求为空，请先在请求编辑器中填入 HTTP 请求", 3)
		return
	}

	// 所有请求使用相同的幂等键，检测是否会被重复处理
	idempotencyKey := fmt.Sprintf("idem-test-%s", hammer.MD5("concurrent-idempotency-test"))

	successCount := 0
	for i := 0; i < 100; i++ {
		req := baseReq.Clone()
		req.SetHeader("Idempotency-Key", idempotencyKey)
		req.SetHeader("X-Request-Seq", fmt.Sprintf("%d", i))

		if len(req.Body) > 0 {
			body := string(req.Body)
			body = fmt.Sprintf(body, idempotencyKey)
			req.SetBody([]byte(body))
		}

		req.UpdateRaw()

		seq := i
		hammer.Queue(req, func(resp *hammer.Response) {
			status := resp.StatusCode

			if status == 200 || status == 201 {
				successCount++
				hammer.Log(fmt.Sprintf("[!] VU-%d 第%d次：请求成功处理 (状态码=%d)，已成功 %d 次（幂等性可能失效）",
					hammer.VuIndex(), seq, status, successCount), 2)
				if successCount > 1 {
					resp.MarkColor = "#ef4444"
					resp.MarkNote = "存在问题"
					hammer.MarkIssue("idempotency_broken", resp)
				} else {
					resp.MarkColor = "#22c55e"
					resp.MarkNote = "无问题"
				}
			} else if status == 409 {
				resp.MarkColor = "#22c55e"
				resp.MarkNote = "无问题"
				hammer.Log(fmt.Sprintf("VU-%d 第%d次：幂等性保护生效 (状态码=%d)",
					hammer.VuIndex(), seq, status), 1)
			} else {
				resp.MarkColor = "#22c55e"
				resp.MarkNote = "无问题"
			}
		})
	}

	hammer.Log(fmt.Sprintf("幂等性检测完成，VU-%d 共发送 %d 个请求，成功 %d 次",
		hammer.VuIndex(), hammer.Iteration(), successCount), 1)
}
