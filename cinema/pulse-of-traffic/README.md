# 叮咚：流量之心 / PULSE OF TRAFFIC

102 秒、21:9、60fps 的原创程序化电影动画。同一束 `REQ-042` 请求穿越协议城市、拦截隧道、Android 移动链路、权限棱镜、Go + Rust 并发引擎、工具工作台、报告和 `.ddproj` 记忆核心。

本工程独立创作，不读取或依赖仓库内任何既有宣传设计、素材、模板或输出。视觉、演示数据、配乐与音效均由源码生成；Noto CJK 字体按 SIL OFL 本地化，许可证与哈希见 `assets/`。

## 环境

- Node.js 24，pnpm 10
- 系统 Chrome（默认 `/usr/bin/google-chrome`）
- FFmpeg / ffprobe（含 libx264、libx264rgb）
- Linux 制作与验证；其他平台未实测

## 常用命令

```bash
pnpm install --frozen-lockfile
pnpm type-check
pnpm check:facts
pnpm check:assets
pnpm check:qr
pnpm audio:render
pnpm subtitles

# 开发编辑器与确定性渲染入口
pnpm dev
# http://127.0.0.1:9300/
# http://127.0.0.1:9300/render.html?profile=preview

# 两秒渲染尖峰；输出目录建议使用绝对路径
pnpm render -- --profile preview --workers 1 --start 0 --end 120 --resume

# 全片预览与最终分块
pnpm render -- --profile preview --workers 2 --resume
pnpm render -- --profile final --workers 2 --resume

pnpm assemble
pnpm qa -- --play all
pnpm deliver
```

`src/film/timeline.ts` 是九镜、51 个两秒小节和总帧数的唯一时间源；`src/content/cues.*.ts` 让画面和音频共享拍点。所有世界通过 `FilmWorld.update(context)` 按绝对帧求值，不依赖墙钟、前帧或网络。

## 结构

- `src/worlds/`：九个独立 Three.js 世界与相机。
- `src/three/`：WebGL、ACES、辉光、镜头虚化、颗粒和资源生命周期。
- `src/scenes/`：Motion Canvas 编辑入口、电影字幕与形变转场。
- `src/ui/`：四段原创功能证据微距。
- `src/audio/`：原创合成、编曲、音效与 WAV 写出。
- `tools/`：确定性分块、续渲、合并、事实/资产检查、QA 与交付。
- `out/deliver/`：最终成片、音轨、字幕、海报、联系表、工程包与校验清单。

## 复现约定

最终渲染严格 6120 帧，每块 120 帧。缓存键包含源码、字体、渲染配置和浏览器信息；不完整分块不会被视为完成。最终画面先进入无损 RGB 分块，再统一合并和编码，避免逐块有损压缩差异。

禁止在动画中使用“全面替代”“Burp 做不到”“自动实锤”“零误报”“全平台全流量”等表述。红色权限结果始终表示“疑似越权 · 需复核”；Hammer 为 HTTP/1.1 且结果仅内存；移动 VPN 段只描述 Android；工程文件未加密且只迁移实际收录状态。

仅用于已获授权的安全测试。
