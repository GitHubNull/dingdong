
// 工作流/审批状态并发推进检测 (Workflow State Race Condition)
// 测试场景：对同一工作流实例（如审批单、工单、订单状态）并发执行状态推进操作，
// 检测是否存在状态跃迁异常（如跳过中间状态、同时进入两个互斥状态）。
//
// 使用方法：
// 1. 在请求编辑器中填入状态变更接口的 HTTP 请求（如 POST /api/workflow/123/approve）
// 2. 选择此模板，设置并发数
// 3. 启动测试，观察是否有状态异常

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
	// hammer.SetBlastDelay(30)   // Blast 模式下各 VU 分批间隔（毫秒）

	hammer.Log("工作流状态并发推进检测开始", 1)

	baseReq := hammer.BaseRequest()
	if baseReq == nil {
		hammer.Log("基础请求为空，请先在请求编辑器中填入 HTTP 请求", 3)
		return
	}

	// 对同一审批单并发执行审批操作
	workflowID := "WF_ORDER_2024001"

	for i := 0; i < 80; i++ {
		req := baseReq.Clone()
		req.SetParameter("workflow_id", workflowID)

		// 交替使用"通过"和"驳回"操作，制造冲突
		action := "approve"
		if i%2 == 0 {
			action = "reject"
		}
		req.SetParameter("action", action)
		req.SetHeader("X-Workflow-Action", action)
		req.SetHeader("X-Request-Seq", fmt.Sprintf("%d", i))

		if len(req.Body) > 0 {
			body := string(req.Body)
			body = fmt.Sprintf(body, workflowID, action)
			req.SetBody([]byte(body))
		}

		req.UpdateRaw()

		seq := i
		currentAction := action
		hammer.Queue(req, func(resp *hammer.Response) {
			status := resp.StatusCode

			if status == 200 {
				resp.MarkColor = "#22c55e"
				resp.MarkNote = "无问题"
				hammer.Log(fmt.Sprintf("[?] VU-%d 第%d次 %s 操作成功 (状态码=%d)，检查最终状态是否合理",
					hammer.VuIndex(), seq, currentAction, status), 1)
			} else if status == 409 || status == 422 {
				resp.MarkColor = "#22c55e"
				resp.MarkNote = "无问题"
				hammer.Log(fmt.Sprintf("VU-%d 第%d次 %s 操作被拒绝 (状态码=%d)，状态保护生效",
					hammer.VuIndex(), seq, currentAction, status), 1)
			} else if status >= 500 {
				resp.MarkColor = "#ef4444"
				resp.MarkNote = "存在问题"
				hammer.Log(fmt.Sprintf("[!] VU-%d 第%d次 %s 操作导致服务器错误 (状态码=%d)，状态可能异常",
					hammer.VuIndex(), seq, currentAction, status), 2)
				hammer.MarkIssue("workflow_state_race", resp)
			} else {
				resp.MarkColor = "#22c55e"
				resp.MarkNote = "无问题"
			}
		})
	}

	hammer.Log(fmt.Sprintf("工作流状态并发检测完成，VU-%d 共发送 %d 个请求",
		hammer.VuIndex(), hammer.Iteration()), 1)
}
