
// 限流策略并发验证 (Rate Limit Test)
// 测试场景：通过逐步提高并发量，验证目标接口的限流阈值是否按预期生效。
// 正确的限流应在达到阈值后返回 429 Too Many Requests，而非服务崩溃。
//
// 使用方法：
// 1. 在请求编辑器中填入目标接口的 HTTP 请求
// 2. 选择此模板
// 3. 启动测试，观察不同并发阶段的响应状态码分布
// 4. 通过结果表分析限流阈值和漏桶/令牌桶行为

package main

import (
	"fmt"
	"hammer/hammer"
)

func Attack() {
	hammer.SetPipeline(1)
	hammer.SetTimeout(10000)
	// hammer.SetBlast(true)      // 高并发压测时可启用 Blast 模式
	// hammer.SetBlastDelay(10)   // Blast 模式下各 VU 分批间隔（毫秒）

	hammer.Log("限流策略并发验证开始", 1)

	baseReq := hammer.BaseRequest()
	if baseReq == nil {
		hammer.Log("基础请求为空，请先在请求编辑器中填入 HTTP 请求", 3)
		return
	}

	// 分阶段逐步提高压力，每阶段调整并发数后发送一批请求
	stages := []struct {
		name        string
		concurrency int
		iterations  int
	}{
		{"阶段1-低负载(10并发)", 10, 100},
		{"阶段2-中负载(50并发)", 50, 200},
		{"阶段3-高负载(200并发)", 200, 500},
	}

	for _, stage := range stages {
		// Yaegi 限制：SetConcurrency 在运行前设置，运行中调整需要通过引擎方法
		// 此处演示分阶段测试的逻辑
		hammer.Log(stage.name, 1)

		tooManyRequests := 0
		successCount := 0
		serverErrors := 0

		for i := 0; i < stage.iterations; i++ {
			req := baseReq.Clone()
			req.SetHeader("X-Rate-Test", fmt.Sprintf("stage-%s-seq-%d", stage.name, i))

			req.UpdateRaw()

			seq := i
			hammer.Queue(req, func(resp *hammer.Response) {
				status := resp.StatusCode

				switch {
				case status == 429:
					resp.MarkColor = "#22c55e"
					resp.MarkNote = "无问题"
					tooManyRequests++
				case status >= 200 && status < 300:
					resp.MarkColor = "#22c55e"
					resp.MarkNote = "无问题"
					successCount++
				case status >= 500:
					resp.MarkColor = "#ef4444"
					resp.MarkNote = "存在问题"
					serverErrors++
					hammer.Log(fmt.Sprintf("[!] VU-%d 第%d次：服务器错误 (状态码=%d)，可能被压垮",
						hammer.VuIndex(), seq, status), 2)
					hammer.MarkIssue("rate_limit_server_error", resp)
				}
			})
		}

		hammer.Log(fmt.Sprintf("%s 完成：成功=%d, 限流=%d, 错误=%d",
			stage.name, successCount, tooManyRequests, serverErrors), 1)
	}

	hammer.Log(fmt.Sprintf("限流验证全部阶段完成，VU-%d", hammer.VuIndex()), 1)
}
