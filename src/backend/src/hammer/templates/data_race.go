
// 数据一致性并发检测 (Data Race / Consistency Test)
// 测试场景：并发读写同一数据资源，检测是否存在脏读、不可重复读、丢失更新等
// 数据一致性问题。典型场景包括：计数器并发递增、配置并发修改、状态并发更新等。
//
// 使用方法：
// 1. 在请求编辑器中填入数据操作接口的 HTTP 请求（如 PUT /api/resource/123）
// 2. 请求体中包含要更新的字段
// 3. 选择此模板，设置并发数
// 4. 启动测试，检查最终数据状态是否符合预期

package main

import (
	"fmt"
	"hammer/hammer"
)

func Attack() {
	hammer.SetConcurrency(40)  // 40 个并发请求
	hammer.SetPipeline(1)      // 每个连接一个请求
	hammer.SetTimeout(10000)   // 单请求超时 10 秒
	// hammer.SetBlast(true)      // 高并发优化：启用 Blast 模式（爆破式并发）
	// hammer.SetBlastDelay(50)   // Blast 模式下各 VU 分批间隔（毫秒）

	hammer.Log("数据一致性并发检测开始", 1)

	baseReq := hammer.BaseRequest()
	if baseReq == nil {
		hammer.Log("基础请求为空，请先在请求编辑器中填入 HTTP 请求", 3)
		return
	}

	// 每个 VU 对同一资源执行递增操作
	resourceID := "shared_counter_001"

	for i := 0; i < 150; i++ {
		req := baseReq.Clone()
		req.SetParameter("resource_id", resourceID)
		req.SetParameter("action", "increment")
		req.SetParameter("vu_id", fmt.Sprintf("%d", hammer.VuIndex()))
		req.SetParameter("seq", fmt.Sprintf("%d", i))
		req.SetHeader("X-Update-Seq", fmt.Sprintf("vu%d-iter%d", hammer.VuIndex(), i))

		if len(req.Body) > 0 {
			body := string(req.Body)
			body = fmt.Sprintf(body, resourceID, hammer.VuIndex(), i)
			req.SetBody([]byte(body))
		}

		req.UpdateRaw()

		seq := i
		hammer.Queue(req, func(resp *hammer.Response) {
			status := resp.StatusCode

			if status == 200 {
				resp.MarkColor = "#22c55e"
				resp.MarkNote = "无问题"
				hammer.Log(fmt.Sprintf("VU-%d 第%d次更新成功 (状态码=%d)",
					hammer.VuIndex(), seq, status), 0)
			} else if status == 409 {
				resp.MarkColor = "#ef4444"
				resp.MarkNote = "存在问题"
				hammer.Log(fmt.Sprintf("[!] VU-%d 第%d次：更新冲突 (状态码=%d)，可能存在丢失更新",
					hammer.VuIndex(), seq, status), 2)
				hammer.MarkIssue("lost_update", resp)
			} else if status >= 500 {
				resp.MarkColor = "#ef4444"
				resp.MarkNote = "存在问题"
				hammer.Log(fmt.Sprintf("[!] VU-%d 第%d次：服务器错误 (状态码=%d)，数据可能已损坏",
					hammer.VuIndex(), seq, status), 2)
				hammer.MarkIssue("data_corruption", resp)
			} else {
				resp.MarkColor = "#22c55e"
				resp.MarkNote = "无问题"
			}
		})
	}

	hammer.Log(fmt.Sprintf("数据一致性检测完成，VU-%d 共发送 %d 个请求",
		hammer.VuIndex(), hammer.Iteration()), 1)
}
