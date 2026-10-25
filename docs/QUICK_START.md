# 快速开始指南 - 叮咚 (Goditing)

> **迁移公告（2026-10-26）**：本仓库正在从 Wails v2 + Go 迁移到 Tauri v2 + Rust。
> 当前可运行的 Wails 版本是过渡基线，Rust 代码尚未开始。目标实现、命令、契约和验收以
> [`docs/rust-tauri-migration.md`](rust-tauri-migration.md) 与 [`AGENTS.md`](../AGENTS.md) 为准。
> 下方 Wails 步骤仅用于过渡版本排障，禁止据此继续开发 Go 后端。

## 目标快速开始（Phase 2 起启用）

```bash
# 前置：Rust 1.8x+、Node 18+、pnpm、webkit2gtk-4.1 开发库
cd frontend
pnpm install

# 开发（Tauri 窗口 + Vite 热更新 + Rust 后端）
pnpm tauri dev

# 代码规模门禁
cd .. && make check-size

# 打包 Linux .deb
cd frontend && pnpm tauri build --bundles deb
```

首次启动会尝试从旧 `data/goditing.db` 与 `certs/` 导入历史/CA（受 `GODITING_LEGACY_DIR` 控制）；
代理默认 8888，验收脚本使用 8899，避免与旧应用冲突。

## 历史：Wails 过渡版本（禁止新开发）

## 🚀 5分钟快速设置

### 前置要求检查
```bash
# 检查环境
go version        # 需要 1.23+
node --version    # 需要 18.0+
pnpm --version    # 需要 pnpm（禁止使用 yarn 或 npm）
git --version     # 任意版本

# 安装 Wails CLI
go install github.com/wailsapp/wails/v2/cmd/wails@latest
wails doctor      # 检查Wails环境
```

### 1. 克隆项目 (如果需要)
```bash
git clone <repository-url>
cd goditing
```

### 2. 安装前端依赖
```bash
cd frontend
pnpm install
cd ..
```

### 3. 启动开发模式（旧 Wails 过渡版）

> 新工作请使用顶部「目标快速开始」中的 `pnpm tauri dev`；以下命令只用于旧版本排障。

```bash
# Wails开发模式 - 前后端热重载
wails dev
```

开发模式下，Wails会自动：
- 启动Vite开发服务器（端口5173）
- 启动Go后端
- 前端可通过Wails绑定直接调用Go方法
- 支持前后端代码变更热重载

> **注意**: 不要使用 `cd backend && go run cmd/main.go`，Wails模式下后端由 `wails dev` 管理。

### 4. 构建生产包
```bash
# 构建可分发的桌面应用（必须使用wails build）
wails build

# 构建产物位于 build/bin/ 目录
```

> **注意**: 不要使用 `go build`，Wails会将前端资源嵌入到Go二进制文件中。

### 5. 验证设置
```bash
# 验证后端
go mod tidy && echo "后端设置成功"

# 验证前端
cd frontend && pnpm install && pnpm run type-check && echo "前端设置成功"
```

## 🛠️ 开发工作流

### 日常开发命令
```bash
# Wails开发模式（推荐 - 前后端热重载）
wails dev

# 仅前端开发服务器（无Go后端，仅UI调试）
cd frontend && pnpm run dev

# 运行前端类型检查
cd frontend && pnpm run type-check

# 运行前端代码检查
cd frontend && pnpm run lint

# 运行前端单元测试
cd frontend && pnpm run test

# 后端代码格式化
go fmt ./...

# 后端代码静态检查
go vet ./...

# 后端运行测试
go test ./...
```

### Git工作流
```bash
# 开始新功能
git checkout -b feature/new-feature

# 提交代码
git add .
git commit -m "feat: 功能描述"

# 推送到远程
git push origin feature/new-feature
```

## 📋 开发检查清单

### 开始新任务前
- [ ] 阅读相关需求文档 (`docs/requirements/`)
- [ ] 理解功能设计和接口定义
- [ ] 确认开发环境正常工作 (`wails doctor`)
- [ ] 确认前端依赖已安装 (`cd frontend && pnpm install`)

### 编码过程中
- [ ] 遵循代码规范 (查看 CLAUDE.md)
- [ ] 所有图标使用 `@remixicon/vue`，禁止其他图标库
- [ ] `RequestItem` 类型从 `@/types` 导入
- [ ] 前端使用 `pnpm` 包管理，禁止 yarn 或 npm
- [ ] 定期运行类型检查 (`pnpm run type-check`)

### 完成任务后
- [ ] 运行前端类型检查 (`cd frontend && pnpm run type-check`)
- [ ] 运行后端静态检查 (`go vet ./...`)
- [ ] 使用 `wails build` 验证构建成功
- [ ] 更新相关文档

## 🆘 常见问题解决

### Wails构建失败
```bash
# 检查Wails环境
wails doctor

# 确保使用 wails build 而非 go build
wails build

# 清理并重新构建
cd frontend && pnpm run build
wails build
```

### 前端依赖问题
```bash
# 清理并重新安装（使用pnpm，不要使用yarn或npm）
cd frontend
rm -rf node_modules pnpm-lock.yaml
pnpm install
```

### 端口冲突
```bash
# Windows: 检查端口8888使用情况
netstat -ano | findstr 8888

# 终止占用进程
taskkill /PID <PID> /F
```

### Go模块问题
```bash
# 清理并重新下载依赖
go clean -modcache
go mod download
go mod tidy
```

### HTTPS代理不工作
首次使用需将 `certs/ca.crt` 安装到系统信任存储：
- **Windows**: 双击 `ca.crt` → 安装证书 → 受信任的根证书颁发机构
- **macOS**: 双击 → 添加到钥匙串 → 始终信任
- **Linux**: `sudo cp certs/ca.crt /usr/local/share/ca-certificates/ && sudo update-ca-certificates`

### TypeScript类型错误
- `RequestItem` 必须从 `@/types` 导入，不从其他路径
- 路径别名 `@` → `src/`，`@wails` → `wailsjs/`（需与 vite.config.ts 同步）
- catch块中 error 类型为 `unknown`，需类型安全访问

## ⚠️ 关键注意事项

1. **必须使用 `wails build`** 构建，不可使用 `go build`
2. **前端包管理使用 `pnpm`**，禁止使用 yarn 或 npm
3. **代理端口统一 8888**
4. **Vite配置 `base: './'`** 确保Wails正确加载资源，不要改为 `/`
5. **`wailsjs/` 是自动生成的**，禁止手动编辑
6. **所有图标使用 `@remixicon/vue`**，禁止FontAwesome/Material Icons

## 📚 相关文档

- **项目概述**: [README.md](../README.md)
- **架构指南**: [CLAUDE.md](../CLAUDE.md)
- **需求文档**: [docs/requirements/](requirements/)
- **架构总览**: [docs/ARCHITECTURE_SUMMARY.md](ARCHITECTURE_SUMMARY.md)

## 🎯 下一步

设置完成后，建议的开发顺序：

1. **理解架构**: 阅读 CLAUDE.md 和 AGENTS.md 了解项目架构
2. **运行 `wails dev`**: 启动开发环境，确认基本功能正常
3. **选择开发任务**: 参考 docs/requirements/ 中的需求文档