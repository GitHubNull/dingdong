export interface Fact {
  id: string;
  claim: string;
  evidence: string;
}

export const FACTS: Fact[] = [
  {id: 'mobile', claim: '扫码携带代理、CA、指纹和昵称；Android 同进程 VPN 隧道', evidence: 'src/backend/src/mobile/connect_url.rs:11; DingdongVpnService.kt'},
  {id: 'authz', claim: '三种手动模式、三层判决、四态与 HTML/MD 报告', evidence: 'src/backend/src/authz/model.rs:5; judgment.rs; report.rs'},
  {id: 'hammer', claim: 'Go 脚本经 JSONL 驱动 Rust HTTP/1.1 并发引擎', evidence: 'src/backend/src/hammer/script_host.rs; worker.rs; config.rs:10'},
  {id: 'project', claim: '.ddproj 收录 SQLite、项目 YAML 与 Repeater 状态', evidence: 'doc/开发/工程文件格式.md'},
  {id: 'workflow', claim: '同一报文经显式 Send to 进入工具链', evidence: 'src/frontend/src/components/request-list/RequestContextMenu.vue'},
];

export const FORBIDDEN_COPY = [
  '全面替代', 'Burp 无法实现', 'Burp 做不到', '零误报', '自动实锤',
  '全平台全流量', '所有状态一键迁移', '性能提升', '2000 并发',
  'iOS VPN', 'UDP/QUIC 支持', '零点击安装 CA',
];

export const UI_MACRO_SECONDS = [2.0, 2.4, 2.4, 2.2];
