# 任务转交：Pixel 4 上「叮咚扫码自动写入系统 CA」失效排查

> 交接日期：2026-12-09 21:40，本文档自包含，接手代理无需任何历史会话上下文。
> 仓库：`/home/wgh/dev/cross_platform_app/rustDingdong`（主仓 master `5b19cc7`，tag `v1.41.0` 已推；
> 移动端子仓 `src/mobile` = 独立仓库 `GitHubNull/dingdong-mobile`，master `0e3556d`）。
> 动手前**必须先读根目录 `AGENTS.md`**（仓库唯一权威说明，含硬约束与踩坑表）。

## 1. 任务目标

让 Pixel 4 上「叮咚移动端扫码后零点击自动写入系统/用户证书区」**恢复工作**。

现象（2026-12-09 21:26 复现）：手机装了最新 APK 后，扫码进入「安装根 CA」页，不再自动
写入证书，只停在手动安装页；展开「高级：写入系统证书区」（仅 root 设备可见段）显示
**「未检测到 root 授权 / Cannot run program "su": error=2, No such file or directory」**。
用户诉求：修好自动化安装证书；如无法纯代码修复，先修设备环境并给出根因说明。

关键前提（已核实）：**这不是代码回归**。2026-12-02/03 同一台设备、同一套代码曾成功执行
完整 root 写入链（Magisk 超级用户日志留有原文证据，见 §3）。失效与当日 21:23 的一次重启
（Magisk 进入安全模式）强相关。

## 2. 环境与访问

| 项 | 值 |
|---|---|
| 主机 | Linux Mint，`/home/wgh`，设备已 USB 连接（本会话可用） |
| 设备 | Pixel 4（`flame`），序列号 `98281FEAZ006U7`，Android 11（SDK 30），user build，SELinux Enforcing |
| 手机 App | `com.dingdong.dingdong_mobile` versionName 1.0.0，lastUpdateTime 2026-12-09 21:26:51 |
| APK 产物 | `src/mobile/build/app/outputs/flutter-apk/app-release.apk`（150.2MB，当前代码构建，可直接重装） |
| 桌面叮咚 | 正在本机运行（截稿时 PID 912964），代理监听 `192.168.31.94:8888`；CA 在 `~/.local/share/com.dingdong.desktop/certs/ca.crt`（CN=Goditing Proxy Root CA，SHA-256 `19:46:60:…:72:65`，subject_hash_old=`ce5fe692`） |
| 手机扫码入口 | 「最近扫码」已有桌面记录（昵称「长夏」，192.168.31.94:8888），点记录即可直达 CA 页，无需重新扫码 |
| adb | 本机有双 adb（/usr/bin 与 SDK platform-tools）会互踢 server，命令统一写 `adb -s 98281FEAZ006U7` |

常用命令：

```bash
adb -s 98281FEAZ006U7 shell "input keyevent KEYCODE_WAKEUP; wm dismiss-keyguard"   # Pixel 4 秒级 Doze，先唤醒再操作/截图
adb -s 98281FEAZ006U7 logcat -s DingdongCa DingdongCaSys                          # App 侧 CA 日志
adb -s 98281FEAZ006U7 shell "uiautomator dump /sdcard/ui.xml >/dev/null 2>&1; cat /sdcard/ui.xml"  # 控件坐标（input tap 用）
adb -s 98281FEAZ006U7 exec-out screencap -p > /tmp/shot.png
```

## 3. 已核实事实（2026-12-09 21:26–21:41，均有现场证据）

1. **手机 21:23 重启**：`uptime` 显示 17 分钟（21:40 时）。
2. **Magisk 本次启动进入安全模式**：Magisk 日志（日志→Magisk 子页，
   `assets/2026-12-09-ca-auto-install/dd-magisk-log-safemode.jpg`）：
   `21:22:58 Magisk 31.1(31100) daemon started → * Device API level: 30 →
   ** post-fs-data mode running → * Initializing Magisk environment →
   * Safe mode triggered → 21:23:06 ** boot-complete triggered`。
   （注：日志页前几行时间戳按 UTC 显示为 13:22:58，即本地 21:22:58；boot-complete 行是本地时间，
   与 `uptime` 17 分钟一致，属同一次启动。）
3. **Magisk 环境**：31.1 (31100) App 未隐藏（包名 `com.topjohnwu.magisk`，主页显示
   「Zygisk 禁用 / Ramdisk 是」）；magiskd 进程在跑（PID 803）；**未安装任何模块**（模块页空态）。
4. **su 对所有进程不可见（ENOENT）**：
   - `adb shell su` → `su: inaccessible or not found`；
   - `/system/bin/su`、`/system/xbin/su`、`/sbin/su` 均不存在；adb shell 的 PATH 全部目录内无 su；
   - `/debug_ramdisk/su -> ./magisk` 存在，但 `/debug_ramdisk` 目录 shell 无权进入（root 700）；
   - **init（PID 1）挂载命名空间也没有 `/system/bin/su` bind mount**（`cat /proc/1/mounts`
     只有 `/debug_ramdisk` 三个 magisk tmpfs 条目）→ 是全局 su 暴露缺失，不是单进程命名空间问题。
5. **App 侧失败日志**（21:39:04，点「重新检测 root」后）：
   `W DingdongCaSys: su failed: Cannot run program "su": error=2, No such file or directory` /
   `I DingdongCaSys: checkRoot available=false detail=…`。
   即 `exec("su")` 在到达 magiskd 之前就 ENOENT，**Magisk 授权弹窗根本没有机会出现**。
6. **Magisk 超级用户名单正常**（`dd-magisk-superuser-list.jpg`）：`Shell (com.android.shell)`
   与 `叮咚移动端 (com.dingdong.dingdong_mobile)` 均存在且开关为**允许**。
   Magisk 超级用户日志最近记录停在 **12-02/03**，其中 12-02 23:54:36 叮咚执行的
   `/system/bin/sh -c nsenter -t 1 -m -- cp /data/local/tmp/dingdong_ca/ce5fe692.0 /system/etc/security/cacerts/ce5fe692.0 && … chmod 644 … && … chcon u:object_r:system_file:s0 …`
   被「允许」——**证明当时 root 写入链真实跑通过**。
7. **当前证书状态**：`/system/etc/security/cacerts` 共 138 个文件，无 `ce5fe692.0`；
   用户证书区 `/data/misc/user/0/cacerts-added/` 对 shell 不可读（user build 正常现象）；
   App 轮询日志 `DingdongCa: isCaInstalled installed=false … store=no-match`（系统区与用户区都没找到）。
8. **App 当前 UI**：停在「安装根 CA」页（证书就绪、等待手动安装），
   高级段落错误原文见 `dd-app-ca-page-enoent.jpg`；
   证书来源显示「已复用本机缓存的 CA 证书」（指纹 `19:46:60:…:65` 与桌面 CA 一致）。

## 4. 首要假设与验证路径（按顺序执行）

**假设 A（首要）：本次启动 Magisk 安全模式导致 su 未暴露。**
注意：官方文档称安全模式「仅禁用模块+Zygisk、MagiskSU 保留」，所以这是待验证假设而非定论；
证据面支持的方向是「本 boot 的 magiskd 未建立全局 su 挂载」。

1. **正常重启一次手机**（屏幕亮时 `adb reboot`，全程不要按音量键），等 `boot-complete`。
2. 重启后先看 Magisk 日志→Magisk 子页：`Safe mode triggered` 是否消失；
   再跑 `adb -s 98281FEAZ006U7 shell "su -c id"`（应在手机上弹 Magisk 授权；12-03 曾允许过，
   也可能直接返回 `uid=0`）。
3. **若 su 恢复**（Magisk 超级用户日志出现新的 `id -u` 允许记录）：
   - 打开叮咚 → 最近扫码点「长夏」记录 → CA 页 → 展开高级 → 「重新检测 root」；
   - 预期：自动执行系统区 + 用户区双写，日志出现 `DingdongCaSys` 命令输出与
     `isCaInstalled installed=true`；进入 App 连接页。
   - 用 root shell 核验双写与 SELinux 标签：
     ```bash
     adb -s 98281FEAZ006U7 shell "su -c 'ls -lZ /system/etc/security/cacerts/ce5fe692.0 /data/misc/user/0/cacerts-added/ce5fe692.0'"
     # 期望：系统区 u:object_r:system_file:s0；用户区 u:object_r:misc_user_data_file:s0
     ```
4. **若重启后仍是 Safe mode**（每次启动都触发）：排查触发源并逐条记录——
   音量下键是否卡住（安全模式可由开机时长按音量键触发）；Magisk 是否存在 bootloop 保护触发记录；
   设置页深层是否有 SuList/白名单开关（本机无模块，模块不是原因）。
   仍未解决时再考虑 Magisk 修复动作（App「重新安装→直接安装(推荐)」重刷 boot 镜像），
   **涉及设备内置操作，先向用户说明并取得同意**。

**假设 B（已否决，记录备查）：SuList/白名单把 su 对未列名应用隐藏。**
反证：叮咚与 Shell 都在允许列表且开关 ON（§3.6），却仍 ENOENT。

**假设 C（已否决）：su 暴露路径变化（如 /product/bin）。**
反证：adb shell PATH 全部目录均未找到 su（§3.4）。

**桌面端「ADB 一键安装证书」不是替代方案**：`mobile_adb_install_ca`
（`src/backend/src/commands/mobile.rs` → `src/backend/src/mobile/adb_install.rs`）走同样的
`adb shell su`，当前同样会 ENOENT，只有 su 恢复后两条路径才都可用。

## 5. App 侧代码地图（如后续需要改代码/改进提示）

自动安装调用链（移动端，2026-12-09 核实的文件与行号）：

- 扫码入口 `lib/ui/scan_page.dart:91 _onBarcode → :112 _processRaw → :117 openConnectionFlow`；
  历史记录同流程（`lib/ui/scan_history_page.dart:338`）。
- 流程编排 `lib/ui/connect_flow.dart:28 _decide → :77 _prepareWithMask → lib/core/ca/ca_flow.dart:55 prepareCa`；
  `ready` → `:126 _pushCaPage` → `lib/ui/ca_install_page.dart:46 initState`。
- 自动安装条件 `ca_install_page.dart:158-165`：`_rootAvailable==true && _pem!=null && _installed!=true`；
  防重仅页面实例内 `_autoInstallTried`（:42/:166）。root 检测失败 → 静默跳过自动安装，
  仅高级段显示错误（本任务现象）。
- root 检测 `lib/platform/ca_installer.dart:73 isRootAvailable → CaSystemInstaller.kt:39/214`
  （`Runtime.exec(["su","-c",cmd])`，**只验 `id -u`，不验 nsenter/mount 是否可用**；
  PATH 里无 su 即抛 ENOENT——当前根因点）。
- 系统区写入 `CaSystemInstaller.kt:58-131`：暂存 PEM → `nsenter -t 1 -m -- mount -o rw,remount /system || /`
  → cp+chmod 644+`chcon u:object_r:system_file:s0` → `/proc/mounts` 判定 persistent；失败回退 tmpfs overlay。
- 用户区写入 `CaSystemInstaller.kt:145-150`：`/data/misc/user/0/cacerts-added/<hash>.0`，
  `chown system:system + chmod 644 + chcon u:object_r:misc_user_data_file:s0`。
- hash 计算 `SubjectHash.kt:15`（subject DER 的 MD5 前 4 字节小端，即 `subject_hash_old`；
  桌面 CA 当前 = `ce5fe692`，Rust 侧同实现 `src/backend/src/cert/subject_hash.rs`）。
- 失败呈现 `lib/ui/ca/ca_system_result_dialog.dart`（逐步输出）；手动入口
  `lib/ui/ca/ca_sections.dart:484「写入系统证书区」/ :470「重新检测 root」`；未 root 的 Magisk 指引 :408-435。
- 日志 tag：`DingdongCaSys`（CaSystemInstaller）、`DingdongCa`（MainActivity，含 isCaInstalled 轮询）。

**可选改进（属于新需求，先与用户确认再做）**：ENOENT 时提示「su 不可见——可能 Magisk
处于安全模式/白名单未放行」；或检测 magiskd 存在但 su 缺失的专门文案。不要顺手改。

## 6. 验收标准（全部满足才算完成）

1. 扫码（或历史记录）进入 CA 页后**零点击**自动完成系统区+用户区双写，自动进入连接页。
2. root shell 复核：`ce5fe692.0` 在 `/system/etc/security/cacerts/` 与
   `/data/misc/user/0/cacerts-added/` 都存在且 SELinux 标签分别正确（见 §4.3）。
3. logcat `DingdongCa` 出现 `isCaInstalled installed=true`。
4. 手机 Chrome（先 `am force-stop com.android.chrome`）经代理打开任一 https 站点无证书报错
   （Chrome 132+ **只信任用户证书区**，系统区写入对 Chrome 不生效，双写是设计）。
5. 手机重启一次后：用户区证书仍在（App `isCaInstalled=true`）；
   系统区 tmpfs overlay 丢失属**已知限制**（文档已登记），不算失败。
6. 若改动了移动端代码：`flutter analyze` 零告警 + `flutter test`（当前 77 例）全过，
   重新出 APK 并重装复验。

## 7. 禁区与环境坑

- **只操作这台 Pixel 4**。用户的一加 15 是生产生活主机，绝不装包/测试；Pixel 2、一加 7T 是备用测试机。
- 不要格式化、刷机、清数据、卸载 Magisk；改动 Magisk 设置（白名单等）或重刷 boot 前**先征得用户同意**。
- 12-02/03 日志已证明同代码曾成功——排查时**不要先怀疑 App 回归**，按 §4 顺序先修 su 暴露。
- App 卸载重装会丢 SharedPreferences（扫码历史 + CA 指纹登记），需桌面端开「手机连接」二维码重扫。
- 装 150MB APK 走 USB 可能掉线：失败重试 `adb install -r`；重装后先 `am force-stop` 再启动。
- Pixel 4 有秒级 Doze：tap/截图前先 `KEYCODE_WAKEUP` + `wm dismiss-keyguard`，否则截图全黑。
- 系统区证书写入是 tmpfs overlay / 直写两态（`/proc/mounts` 判定），**重启即失**是已知限制；
  用户区证书才是持久副本。
- 桌面叮咚正在运行且代理在 8888 监听；CA 与二维码由桌面端提供，测试期间不要关它。
- 仓库侧：tag `v1.41.0` 与发版流水线已就绪，本任务**不改版本号、不打新 tag**；
  移动端是独立子仓（单独提交，父仓 bump gitlink，是否提交/推送遵循用户指示）。
- 若需重出 APK：`JAVA_HOME=/usr/lib/jvm/java-21-openjdk-amd64`、flutter 在
  `~/dev_env/flutter/flutter/bin`，构建慢时可加镜像环境变量（见 AGENTS 外记忆），
  但注意 `PUB_HOSTED_URL` 会重写 pubspec.lock，提交前需还原。

## 8. 参考

- `doc/使用/证书安装.md:67-79`（自动写入语义、tmpfs 回退、重启失效说明）。
- `src/mobile/README.md:103-108`（用户区 CA 的信任边界）。
- `CHANGELOG.md` 1.16.0 Fixed（七项真机修复；含「Magisk 主程序被 pm hide 隐藏时
  SuRequestActivity 无法显示、root 请求 10s 自动拒绝」的历史坑——与本任务现象不同：本任务
  ENOENT 连请求都发不出）。
- 证据截图：`doc/handover/assets/2026-12-09-ca-auto-install/`
  - `dd-app-ca-page-enoent.jpg`：App 高级段错误原文与「未检测到 root 授权」
  - `dd-magisk-log-safemode.jpg`：Magisk 日志 `Safe mode triggered` 时间线
  - `dd-magisk-superuser-list.jpg`：Shell 与叮咚均在允许列表
  - `dd-magisk-home.jpg`：Magisk 31.1、Zygisk 禁用、App 未隐藏

## 9. 修复记录（2026-12-09 22:30，已办结）

- **根因（假设 A 成立）**：Magisk 31.1 本次 boot 的「安全模式」不暴露 su（与官方文档
  「安全模式保留 MagiskSU」不符，实测现象），`exec("su")` 到达 magiskd 前即 ENOENT，
  root 检测失败 → 自动安装被静默跳过。**正常重启一次（不按音量键）后 su 恢复**
  （`su -c id` → `uid=0`，Magisk 日志本次 boot 无 `Safe mode triggered`），环境即修复；
  再次确认非代码回归。
- **追加实现（用户确认）**：自动安装完全成功（系统区+用户区均写入）时轻提示并
  **自动进入连接页**（`src/mobile/lib/ui/ca_install_page.dart`，结果对话框仅保留给
  失败/手动重跑路径）；补 1 个 widget 用例，`flutter analyze` 零告警、`flutter test`
  78 例全过，APK 已重出并重装复验。
- **验收 6/6 通过**：零点击双写+自动进连接页（logcat `DingdongCaSys` 全步骤 + 截图）；
  双区文件 SELinux 标签正确且内容与桌面 CA 一致（sha256 相同）；`isCaInstalled
  installed=true`；Chrome 经代理打开 https 站点无证书报错（桌面库可见该次 GET 200）；
  重启后用户区证书仍在、直达连接页（系统区 tmpfs 覆盖层按已知限制丢失）。
- **环境差异备注**：验证时桌面 8888 端口被一个 22:18 启动的实例占用但其上游请求挂起
  ——已定位为本机网络 **IPv6 黑洞**（含 AAAA 记录的域名上游连接卡死；v4-only 目标
  正常），与 App/CA 无关；Chrome 验收改用独立 8899 实例 + `https://www.csdn.net/`
  （仅 A 记录）完成。桌面代理的 IPv6 连接超时/回退健壮性可另立项。
- 按 §7 例外（用户确认）：移动端 3 个文件 + 本文档 + 证书安装文档已提交，随
  `v1.42.0-beta.2` 预览版发布（子仓单独提交 `c11617f`，主仓 bump gitlink）。
