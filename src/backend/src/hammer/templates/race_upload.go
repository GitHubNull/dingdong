
// 文件并发上传竞态检测 (File Upload Race Condition)
// 测试场景：并发上传同名文件或同时操作同一文件，检测是否存在文件覆盖、损坏、
// 或并发写入导致的文件系统异常。
//
// 使用方法：
// 1. 在请求编辑器中填入文件上传接口的 HTTP 请求（如 POST /api/upload）
// 2. 请求体使用 multipart/form-data 格式，包含文件内容
// 3. 选择此模板，设置并发数
// 4. 启动测试，观察是否有写入失败、文件覆盖等异常

package main

import (
	"fmt"
	"hammer/hammer"
)

func Attack() {
	hammer.SetConcurrency(20)  // 20 个并发用户同时上传
	hammer.SetPipeline(1)      // 每个连接一个请求
	hammer.SetTimeout(15000)   // 上传超时 15 秒
	// hammer.SetBlast(true)      // 高并发优化：启用 Blast 模式（爆破式并发）
	// hammer.SetBlastDelay(30)   // Blast 模式下各 VU 分批间隔（毫秒）

	hammer.Log("文件并发上传竞态检测开始", 1)

	baseReq := hammer.BaseRequest()
	if baseReq == nil {
		hammer.Log("基础请求为空，请先在请求编辑器中填入 HTTP 请求", 3)
		return
	}

	// 所有 VU 上传同名文件，检测文件系统如何处理
	for i := 0; i < 50; i++ {
		req := baseReq.Clone()
		req.SetHeader("X-File-Name", "concurrent_test_file.txt")
		req.SetHeader("X-Upload-Id", fmt.Sprintf("vu%d-iter%d", hammer.VuIndex(), i))

		// 每个 VU 上传不同内容但同名
		content := fmt.Sprintf("VU-%d Iteration-%d Content: %s\n", hammer.VuIndex(), i, hammer.RandomString(20))
		req.SetBody([]byte(content))

		req.UpdateRaw()

		currentIter := i
		hammer.Queue(req, func(resp *hammer.Response) {
			status := resp.StatusCode
			body := string(resp.Body)

			if status == 200 {
				resp.MarkColor = "#22c55e"
				resp.MarkNote = "无问题"
				hammer.Log(fmt.Sprintf("[?] VU-%d 第%d次上传成功，检查文件是否完整: len=%d",
					hammer.VuIndex(), currentIter, len(body)), 1)
			} else if status == 409 {
				resp.MarkColor = "#22c55e"
				resp.MarkNote = "无问题"
				hammer.Log(fmt.Sprintf("VU-%d 第%d次：文件冲突 (状态码=%d)，系统有并发保护",
					hammer.VuIndex(), currentIter, status), 1)
			} else if status >= 500 {
				resp.MarkColor = "#ef4444"
				resp.MarkNote = "存在问题"
				hammer.Log(fmt.Sprintf("[!] VU-%d 第%d次：服务器错误 (状态码=%d)，可能是写入竞态导致",
					hammer.VuIndex(), currentIter, status), 2)
				hammer.MarkIssue("upload_race", resp)
			} else {
				resp.MarkColor = "#22c55e"
				resp.MarkNote = "无问题"
			}
		})
	}

	hammer.Log(fmt.Sprintf("文件上传竞态检测完成，VU-%d 共发送 %d 个请求", hammer.VuIndex(), hammer.Iteration()), 1)
}
