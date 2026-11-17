
// 转账/余额并发操作检测 (Transfer / Balance Race Condition)
// 测试场景：并发执行转账或余额扣减操作，检测是否存在余额负数、重复扣款、
// 总账不平（总金额不守恒）等问题。金融系统对此类竞态条件尤为敏感。
//
// 使用方法：
// 1. 在请求编辑器中填入转账/扣款接口的 HTTP 请求（如 POST /api/transfer）
// 2. 请求体中包含转出账户、转入账户、金额
// 3. 选择此模板，设置并发数
// 4. 启动测试，检查日志中有无余额异常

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

	hammer.Log("转账并发操作检测开始", 1)

	baseReq := hammer.BaseRequest()
	if baseReq == nil {
		hammer.Log("基础请求为空，请先在请求编辑器中填入 HTTP 请求", 3)
		return
	}

	// 模拟从同一账户并发扣款
	accountID := "ACC_SRC_001"

	for i := 0; i < 200; i++ {
		req := baseReq.Clone()
		req.SetParameter("from_account", accountID)
		req.SetParameter("to_account", "ACC_DST_001")
		req.SetParameter("amount", "10.00") // 每次固定金额
		req.SetHeader("X-Transfer-Id", fmt.Sprintf("txn-vu%d-iter%d-%s",
			hammer.VuIndex(), i, hammer.RandomString(6)))

		if len(req.Body) > 0 {
			body := string(req.Body)
			body = fmt.Sprintf(body, accountID, "10.00")
			req.SetBody([]byte(body))
		}

		req.UpdateRaw()

		seq := i
		hammer.Queue(req, func(resp *hammer.Response) {
			status := resp.StatusCode
			body := string(resp.Body)

			if status == 200 {
				resp.MarkColor = "#22c55e"
				resp.MarkNote = "无问题"
				hammer.Log(fmt.Sprintf("VU-%d 第%d次转账成功 (状态码=%d) body_len=%d",
					hammer.VuIndex(), seq, status, len(body)), 0)
			} else if status == 422 || status == 400 {
				resp.MarkColor = "#22c55e"
				resp.MarkNote = "无问题"
				hammer.Log(fmt.Sprintf("VU-%d 第%d次：转账被拒绝 (状态码=%d)，余额不足或风控拦截",
					hammer.VuIndex(), seq, status), 1)
			} else if status >= 500 {
				resp.MarkColor = "#ef4444"
				resp.MarkNote = "存在问题"
				hammer.Log(fmt.Sprintf("[!] VU-%d 第%d次：服务器错误 (状态码=%d)，可能存在严重竞态问题",
					hammer.VuIndex(), seq, status), 2)
				hammer.MarkIssue("transfer_race", resp)
			} else {
				resp.MarkColor = "#22c55e"
				resp.MarkNote = "无问题"
			}
		})
	}

	hammer.Log(fmt.Sprintf("转账并发检测完成，VU-%d 共发送 %d 个请求。请检查账户余额是否正确",
		hammer.VuIndex(), hammer.Iteration()), 1)
}
