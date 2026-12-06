// copy.js — v02《叮咚实验室》全片屏显文案与旁白脚本唯一来源。
// 改动任何中文字符后必须重跑 promo/scripts/make-cjk-subset.sh 重新生成中文字体子集。
export const VERSION = 'v1.39.0';

export const COPY = {
  pain: {
    sticker: '改一个参数，到底要几步？',
    cards: ['代理', '证书', '抓包', '另一个工具'],
    stamps: ['装代理', '装证书', '抓包', '复制'],
    last: '这很离谱',
    question: '？',
  },
  title: {
    eyebrow: '叮咚实验室 · 第 1 号课题',
    title: '关于我决定把抓包做成实验这件事',
    stamp: '立项批准',
    note: '实验对象：一个不想来回切工具的你',
  },
  rounds: {
    capture:   { stamp: '第 1 回合', label: '抓包', chips: ['HTTP', 'HTTPS', 'WebSocket'], concl: '结论 01：看得见', mini: '监听与流量' },
    intercept: { stamp: '第 2 回合', label: '拦截', sticker: '改一行', callout: '30 秒，自动放行', concl: '结论 02：改得动' },
    repeater:  { stamp: '第 3 回合', label: '重放', sticker: '同一发炮弹', chips: ['发送', '历史', '响应对比'], concl: '结论 03：打得起' },
    attack:    { stamp: '第 4 回合', label: '攻击', chips: ['Sniper', 'Battering ram', 'Pitchfork', 'Cluster bomb'], concl: '结论 04：试得全' },
    authz:     { stamp: '第 5 回合', label: '权限测试', chips: ['多角色横向对比', '垂直越权检测', 'ID 参数批量替换'], concl: '结论 05：权可判' },
    hammer:    { stamp: '第 6 回合', label: '并发测试', chips: ['VU 并发', 'Go 脚本', '11 个模板'], concl: '结论 06：压得住' },
    phone:     { stamp: '第 7 回合', label: '手机，入场', concl: '结论 07：连得上' },
  },
  pass: '通过',
  attackChain: ['Payload 处理链', '变体生成', '资源池领号'],
  authzBoard: {
    tag: '界面示意',
    baseTitle: '基准报文',
    baseRows: [
      ['GET', '/api/user/profile'],
      ['POST', '/api/order/detail'],
      ['GET', '/api/admin/export'],
      ['POST', '/api/coupon/receive'],
      ['GET', '/api/user/list'],
    ],
    recordTitle: '越权记录',
    recordRows: [
      ['GET', '/api/admin/export', '越权'],
      ['POST', '/api/order/detail', '安全'],
      ['GET', '/api/user/list', '待确认'],
      ['POST', '/api/coupon/receive', '安全'],
      ['GET', '/api/user/profile', '错误'],
    ],
    verdictTitle: '三层判决',
    layers: ['空 Body 专项', '规则组 AND / OR', '相似度兜底'],
    reportTitle: '报告导出',
    reportTags: ['HTML', 'Markdown'],
  },
  phone: {
    clock: '09:41',
    tabs: ['扫码', '连接'],
    scan: {
      appbar: '扫码连接',
      hint: '对准桌面端二维码',
      album: '相册',
      manual: '手动输入',
      recent: '最近扫码',
      empty: '扫码后，最近记录会显示在这里',
    },
    ca: {
      appbar: '安装根 CA',
      fingerprint: 'CA 指纹',
      match: 'SHA-256 一致',
      system: '系统区',
      user: '用户区',
      auto: 'root 自动写入',
      install: '安装 CA 证书',
    },
    connect: {
      appbar: '连接',
      status: '已连接，抓包中',
      idle: '未连接',
      device: '设备昵称',
      proxy: '代理地址',
      caState: 'CA 状态',
      installed: '已安装',
      duration: '运行时长',
      up: '上行',
      down: '下行',
      start: '启动 VPN 抓包',
      disconnect: '断开',
      durationValue: '00:12:36',
      upValue: '2.4 MB',
      downValue: '18.7 MB',
    },
    nickname: '机灵的金钟',
    proxyAddr: '192.168.31.20:8888',
    fp: 'A1:B2:C3:D4:E5:F6:78:90:AB:CD:EF:12:34:56:78:90:AB:CD:EF:12:34',
  },
  popup: {
    title: '移动端扫码配置',
    scanHint: '手机扫码 · 自动配置代理与证书',
    reroll: '换一个',
    addr: '局域网地址',
    link: '连接串',
    fp: 'CA 指纹',
    export: '导出二维码',
  },
  link: {
    eyebrow: '联动实验',
    listTitle: 'HTTP 历史',
    sticker: '手机请求，实时进桌面',
    chips: ['拦截', '重放', '攻击'],
    stamp: '联动通过',
    rows: [
      ['GET', '/api/user/profile', '200'],
      ['POST', '/api/order/list', '200'],
      ['GET', '/api/coupon/receive', '302'],
      ['POST', '/api/pay/confirm', '200'],
      ['GET', '/api/feed/next', '200'],
      ['POST', '/api/login', '200'],
    ],
    newRow: ['GET', '/api/app/bootstrap', '200'],
  },
  endcard: {
    brand: '叮咚',
    sub: 'HTTP(S) 安全测试工作台',
    meta: '开源 · 本地 · 跨平台 · ' + VERSION,
    sticker: '实验结束，轮到你',
  },
  cover: {
    brand: '叮咚',
    title: '叮咚实验室',
    sub: '七回合实验，把一个请求看透',
    value: '抓包 · 拦截 · 重放 · 攻击 · 越权 · 并发 · 手机联动',
    meta: '开源 · 本地 · 跨平台 · ' + VERSION,
    sticker: '第 1 号课题',
  },
  // 报文编辑动效的输入内容（ASCII，不参与中文字体子集）
  edit: {
    request: { prefix: 'GET /api/users.json', typed: '?debug=1', suffix: ' HTTP/1.1' },
  },
};

// 旁白脚本：at = 起始秒，max = 槽位上限秒（超出先提语速重合成，仍超则删字——只删不加）。
// 槽位按 edge-tts +30% 实测语速（≈4.7–5.2 字/秒）排布；id 与分镜一一对应。
export const VO = [
  { id: 'n01', at: 0.6,   max: 3.2, text: '安全测试最离谱的，从来不是漏洞。' },
  { id: 'n02', at: 4.6,   max: 6.6, text: '是改一个参数：装代理、装证书、抓包、复制，流程走完，bug 都下班了。' },
  { id: 'n03', at: 12.6,  max: 5.0, text: '立项，代号叮咚：把一个请求，从出生看到重放。' },
  { id: 'n04', at: 17.9,  max: 7.2, text: '第一回合，抓包。HTTP、HTTPS、WebSocket，开几个监听，流量全进来。' },
  { id: 'n05', at: 26.3,  max: 3.2, text: '看清楚了吗？看清，才好动手。' },
  { id: 'n06', at: 30.3,  max: 6.2, text: '第二回合，拦截。请求路过，改一行，再放行——它甚至没发现。' },
  { id: 'n07', at: 37.4,  max: 4.2, text: '没人管？三十秒，自动放行，不卡死。' },
  { id: 'n08', at: 42.7,  max: 7.4, text: '第三回合，重放。同一发炮弹，再打一次；历史、编辑、响应对比，一次比一次接近答案。' },
  { id: 'n09', at: 50.9,  max: 4.4, text: '问题来了：改哪个参数，才能打出真相？' },
  { id: 'n10', at: 55.3,  max: 7.2, text: '第四回合，攻击。标好位置，四种打法：狙击、攻城锤、草叉、集束。' },
  { id: 'n11', at: 63.2,  max: 4.4, text: '参数处理链连成流水线，资源池排队领号。' },
  { id: 'n12', at: 70.3,  max: 5.8, text: '第五回合，权限测试。基准报文打底，换个身份再打一遍。' },
  { id: 'n13', at: 76.3,  max: 4.6, text: '三层自动判决，四态色标——越权，藏不住。' },
  { id: 'n14', at: 82.7,  max: 7.2, text: '第六回合，并发测试。VU 拉满，Go 脚本自定义，十一个模板随便挑。' },
  { id: 'n15', at: 90.2,  max: 3.2, text: '实时结果表滚动，报告一键生成。' },
  { id: 'n16', at: 95.4,  max: 6.0, text: '终极实验：掏出手机。扫码、核对证书指纹、开 VPN 隧道。' },
  { id: 'n17', at: 102.8, max: 6.0, text: '手机里的请求，一条条落进桌面；在这儿拦截，在那儿重放。' },
  { id: 'n18', at: 108.9, max: 3.9, text: '电脑和手机，终于说上了同一种语言。' },
  { id: 'n19', at: 113.0, max: 4.9, text: '叮咚：开源、本地、跨平台，数据都在本机。' },
  { id: 'n20', at: 118.1, max: 1.8, text: '轮到你了。' },
];

export function collectStrings(node = COPY, out = []) {
  if (typeof node === 'string') out.push(node);
  else if (Array.isArray(node)) node.forEach(v => collectStrings(v, out));
  else if (node && typeof node === 'object') Object.values(node).forEach(v => collectStrings(v, out));
  return out;
}

export function cjkChars() {
  const set = new Set();
  for (const ch of collectStrings().join('') + VO.map(v => v.text).join('')) {
    if (ch.codePointAt(0) > 0x2e80) set.add(ch);
  }
  return [...set].sort().join('');
}
