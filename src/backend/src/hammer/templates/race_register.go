
// 账号并发注册检测 (Account Registration Race Condition)
// 测试场景：高并发下使用相同用户名/邮箱/手机号注册，检测是否存在重复账号创建。
// 正常的注册流程会在写入前检查唯一性，但并发请求可能同时通过检查，导致重复数据。
//
// 使用方法：
// 1. 在请求编辑器中填入注册接口的 HTTP 请求（如 POST /api/user/register）
// 2. 请求体中包含用户名、密码、邮箱等字段
// 3. 选择此模板，设置并发数
// 4. 启动测试，观察是否有多于 1 次的注册成功响应

package main

import (
	"fmt"
	"hammer/hammer"
)

func Attack() {
	hammer.SetConcurrency(30)  // 30 个并发请求
	hammer.SetPipeline(1)      // 每个连接一个请求
	hammer.SetTimeout(10000)   // 单请求超时 10 秒
	// hammer.SetBlast(true)      // 高并发优化：启用 Blast 模式（爆破式并发）
	// hammer.SetBlastDelay(50)   // Blast 模式下各 VU 分批间隔（毫秒）

	hammer.Log("账号并发注册检测开始", 1)

	baseReq := hammer.BaseRequest()
	if baseReq == nil {
		hammer.Log("基础请求为空，请先在请求编辑器中填入 HTTP 请求", 3)
		return
	}

	// 所有 VU 使用相同的用户名和邮箱，检测唯一性约束
	username := "concurrent_test_user"
	email := "concurrent_test@example.com"

	for i := 0; i < 80; i++ {
		req := baseReq.Clone()
		req.SetParameter("username", username)
		req.SetParameter("email", email)
		req.SetHeader("X-Register-Id", fmt.Sprintf("vu%d-iter%d", hammer.VuIndex(), i))

		// 替换请求体中的注册信息
		if len(req.Body) > 0 {
			body := string(req.Body)
			body = fmt.Sprintf(body, username, email)
			req.SetBody([]byte(body))
		}

		req.UpdateRaw()

		currentIter := i
		hammer.Queue(req, func(resp *hammer.Response) {
			status := resp.StatusCode

			if status == 200 || status == 201 {
				resp.MarkColor = "#ef4444"
				resp.MarkNote = "存在问题"
				hammer.Log(fmt.Sprintf("[!] VU-%d 第%d次注册成功！用户 %s 可能被重复创建 (状态码=%d)",
					hammer.VuIndex(), currentIter, username, status), 2)
				hammer.MarkIssue("duplicate_account", resp)
			} else if status == 409 || status == 422 {
				resp.MarkColor = "#22c55e"
				resp.MarkNote = "无问题"
				hammer.Log(fmt.Sprintf("VU-%d 第%d次：注册被拒绝 (状态码=%d)，唯一性检查生效",
					hammer.VuIndex(), currentIter, status), 0)
			} else {
				resp.MarkColor = "#22c55e"
				resp.MarkNote = "无问题"
			}
		})
	}

	hammer.Log(fmt.Sprintf("账号并发注册检测完成，VU-%d 共发送 %d 个请求", hammer.VuIndex(), hammer.Iteration()), 1)
}
