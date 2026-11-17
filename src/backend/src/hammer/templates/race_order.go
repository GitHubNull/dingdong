
// 秒杀/抢购并发下单检测 (Flash Sale Race Condition)
// 测试场景：库存有限的商品在高并发下是否会出现超卖（实际下单数 > 库存量）。
// 秒杀系统中，扣减库存与创建订单之间存在时间窗口，并发请求可能同时通过库存检查。
//
// 使用方法：
// 1. 在请求编辑器中填入下单接口的 HTTP 请求（如 POST /api/order/create）
// 2. 请求体中包含商品 ID 和购买数量
// 3. 选择此模板，设置高并发数
// 4. 启动测试，观察成功响应数量是否超过可用库存

package main

import (
	"fmt"
	"hammer/hammer"
)

func Attack() {
	hammer.SetConcurrency(100) // 100 个并发用户模拟抢购
	hammer.SetPipeline(1)      // 每个连接一个请求
	hammer.SetTimeout(10000)   // 单请求超时 10 秒
	// hammer.SetBlast(true)      // 高并发优化：启用 Blast 模式（爆破式并发）
	// hammer.SetBlastDelay(50)   // Blast 模式下各 VU 分批间隔（毫秒）

	hammer.Log("秒杀并发下单检测开始", 1)

	baseReq := hammer.BaseRequest()
	if baseReq == nil {
		hammer.Log("基础请求为空，请先在请求编辑器中填入 HTTP 请求", 3)
		return
	}

	successCount := 0
	totalSent := 0

	// 每个 VU 发送多次下单请求
	for i := 0; i < 200; i++ {
		req := baseReq.Clone()
		req.SetParameter("product_id", "SKU_LIMITED_100")
		req.SetParameter("quantity", "1")
		req.SetHeader("X-Order-Id", fmt.Sprintf("vu%d-iter%d-%s", hammer.VuIndex(), i, hammer.RandomString(8)))

		// 在请求体中替换商品信息
		if len(req.Body) > 0 {
			body := string(req.Body)
			body = fmt.Sprintf(body, "SKU_LIMITED_100", 1)
			req.SetBody([]byte(body))
		}

		req.UpdateRaw()

		totalSent++
		currentIter := i
		hammer.Queue(req, func(resp *hammer.Response) {
			status := resp.StatusCode

			if status == 200 {
				successCount++
				resp.MarkColor = "#ef4444"
				resp.MarkNote = "存在问题"
				hammer.Log(fmt.Sprintf("[!] VU-%d 第%d次下单成功！已成功 %d 次（注意检查是否超卖）",
					hammer.VuIndex(), currentIter, successCount), 2)
				hammer.MarkIssue("oversell_suspect", resp)
			} else if status == 503 || status == 500 {
				resp.MarkColor = "#ef4444"
				resp.MarkNote = "存在问题"
				hammer.Log(fmt.Sprintf("[?] VU-%d 第%d次：服务器异常 (状态码=%d)，可能存在库存竞态",
					hammer.VuIndex(), currentIter, status), 2)
			} else {
				resp.MarkColor = "#22c55e"
				resp.MarkNote = "无问题"
			}
		})
	}

	hammer.Log(fmt.Sprintf("秒杀并发检测完成，共发送 %d 个请求，VU-%d", totalSent, hammer.VuIndex()), 1)
}
