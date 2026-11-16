/** 插入按钮使用的 Go 脚本模板；runner 已提供 package/import，用户只写 handle。 */
export const MOCK_SCRIPT_TEMPLATE = `func handle(req *MockRequest) (*MockResponse, error) {
	if req.Method != "POST" {
		return &MockResponse{
			Status:  405,
			Headers: map[string]string{"Content-Type": "text/plain; charset=utf-8"},
			Body:    []byte("method not allowed"),
		}, nil
	}
	body := fmt.Sprintf(\`{"ok":true,"path":%q}\`, req.URL)
	return &MockResponse{
		Status: 200,
		Headers: map[string]string{
			"Content-Type": "application/json",
			"X-Mock-By":    "dingdong",
		},
		Body: []byte(body),
	}, nil
}
`
