
// 优惠券并发使用检测 (Coupon Race Condition)
// 测试场景：高并发下同一优惠券码是否会被重复使用。
// 电商和营销系统中，优惠券通常有"一券一用"的限制，但并发请求可能绕过此限制。
//
// 使用方法：
// 1. 在请求编辑器中填入优惠券使用接口的 HTTP 请求（如 POST /api/coupon/redeem）
// 2. 请求体中将优惠券码参数设为固定值（如 coupon_code=TEST2024）
// 3. 选择此模板，调整并发数
// 4. 启动测试，观察是否有多次 200 响应（正常应只有一次成功）

package main

import (
	"fmt"
	"hammer/hammer"
)

func Attack() {
	hammer.SetConcurrency(50) // 50 个并发虚拟用户同时发起请求
	hammer.SetPipeline(1)     // 每个连接一个请求，确保真正并发
	hammer.SetTimeout(8000)   // 单请求超时 8 秒
	// hammer.SetBlast(true)      // 高并发优化：启用 Blast 模式（爆破式并发）
	// hammer.SetBlastDelay(50)   // Blast 模式下各 VU 分批间隔（毫秒）

	hammer.Log("优惠券并发使用检测开始", 1)

	baseReq := hammer.BaseRequest()
	if baseReq == nil {
		hammer.Log("基础请求为空，请先在请求编辑器中填入 HTTP 请求", 3)
		return
	}

	// 所有 VU 使用同一个优惠券码，测试能否重复使用
	couponCode := "CONCURRENT_TEST_001"

	for i := 0; i < 100; i++ {
		req := baseReq.Clone()
		req.SetParameter("coupon_code", couponCode)
		req.SetHeader("X-Request-Id", fmt.Sprintf("vu-%d-iter-%d", hammer.VuIndex(), i))

		// 如果请求体中有优惠券字段，也替换掉
		if len(req.Body) > 0 {
			body := string(req.Body)
			body = fmt.Sprintf(body, couponCode)
			req.SetBody([]byte(body))
		}

		// 同步更新 Raw 字段，确保引擎发送修改后的请求
		req.UpdateRaw()

		currentIter := i
		hammer.Queue(req, func(resp *hammer.Response) {
			status := resp.StatusCode

			if status == 200 {
				resp.MarkColor = "#ef4444"
				resp.MarkNote = "存在问题"
				hammer.Log(fmt.Sprintf("[!] VU-%d 第%d次请求返回200，优惠券可能被重复使用！",
					hammer.VuIndex(), currentIter), 2)
				hammer.MarkIssue("coupon_reused", resp)
			} else if status == 409 || status == 429 {
				resp.MarkColor = "#22c55e"
				resp.MarkNote = "无问题"
				hammer.Log(fmt.Sprintf("VU-%d 第%d次：优惠券已被使用或限流 (状态码=%d)",
					hammer.VuIndex(), currentIter, status), 0)
			} else {
				resp.MarkColor = "#22c55e"
				resp.MarkNote = "无问题"
			}
		})
	}

	hammer.Log(fmt.Sprintf("优惠券并发检测完成，VU-%d 共发送 %d 个请求", hammer.VuIndex(), hammer.Iteration()), 1)
}
