// copy.js — v02《叮咚实验室》全片屏显文案与旁白脚本唯一来源（Burp 对照版：第 N 忍 → 自己做一个）。
// 改动任何中文字符后必须重跑 promo/scripts/make-cjk-subset.sh 重新生成中文字体子集。
// 合规：Burp Suite 仅作行业标杆的事实性对照（社区版 Intruder 限速/不保存工程、无内置越权判决、
// 手机需手动配代理与证书等），不复制其界面与商标视觉；不虚构数据指标。
export const VERSION = 'v1.39.0';

export const COPY = {
  pain: {
    sticker: 'Burp 很好，但有些瞬间…',
    tags: ['忘了点 Forward', 'Community 限速', '越权靠肉眼', '手动装证书'],
    stamps: ['忍', '再忍', '还在忍', '绷不住了'],
    last: '忍无可忍',
    window: {
      title: 'Burp Suite',
      tabs: ['Proxy', 'Intruder', 'Repeater'],
      rows: 4,
      throttle: '限速中',
    },
  },
  title: {
    eyebrow: '叮咚实验室 · 第 1 号课题',
    title: '关于我决定不再忍这件事',
    stamp: '立项批准',
    note: '实验对象：一个用了很多年 Burp 的你',
  },
  counter: '痛点清除',
  rounds: {
    capture:   { stamp: '第 1 忍', label: '历史不丢', pain: 'Burp：社区版一关，抓了一晚上的包全清零', chips: ['HTTP', 'HTTPS', 'WebSocket'], concl: '结论 01：本金都在', mini: '监听与流量' },
    intercept: { stamp: '第 2 忍', label: '拦截不挂', pain: 'Burp：忘点 Forward，请求挂一晚上', sticker: '三视图随便切', callout: '30 秒，自动放行', concl: '结论 02：不卡死' },
    repeater:  { stamp: '第 3 忍', label: '标签自由', pain: 'Burp：Repeater 标签开到手软', sticker: '每发一条记录', chips: ['发送', '历史', '响应对比'], concl: '结论 03：留痕' },
    attack:    { stamp: '第 4 忍', label: '免费满速', pain: 'Burp：社区版 Intruder 限速，专业版要续费', chipTitle: '载荷流水线', chips: ['Sniper', 'Battering ram', 'Pitchfork', 'Cluster bomb'], concl: '结论 04：随便打' },
    authz:     { stamp: '第 5 忍', label: '判决自动', pain: 'Burp：越权靠插件勾矩阵，判决靠肉眼', chips: ['多角色横向对比', '垂直越权检测', 'ID 参数批量替换'], concl: '结论 05：一眼定案' },
    hammer:    { stamp: '第 6 忍', label: '压得住', pain: 'Burp：拿 Intruder 压并发，一格一格等', panelTitle: '实时结果 · VU 并发', chips: ['VU 并发', 'Go 脚本', '11 个模板'], concl: '结论 06：压得住' },
    phone:     { stamp: '第 7 忍', label: '扫码即连', pain: 'Burp：手机改代理、装证书，系统还不信任', concl: '结论 07：一扫就好' },
  },
  pass: '通了',
  attackChain: ['Payload 处理链', '变体生成', '资源池领号'],
  authzBoard: {
    tag: '界面示意',
    header: '权限测试 · 越权记录',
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
    layerNotes: ['专项检查', 'AND / OR 条件', '0.90 阈值'],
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
      steps: ['下载 CA', '指纹校验', '写入证书', '信任生效'],
    },
    connect: {
      appbar: '连接',
      sub: '手机流量 → 桌面代理',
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
    eyebrow: '联动现场',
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
    meta: '开源 · 免费 · 本地 · 中文 · ' + VERSION,
    sticker: '忍无可忍？别忍了',
    chips: ['会话', 'Mock', 'WebSocket', '编解码', '比较', '插件'],
  },
  cover: {
    brand: '叮咚',
    title: '叮咚实验室',
    sub: '七个 Burp 忍点，一次解决',
    value: '抓包 · 拦截 · 重放 · 攻击 · 越权 · 并发 · 手机联动',
    meta: '开源 · 免费 · 本地 · 中文 · ' + VERSION,
    sticker: '第 1 号课题',
  },
  // 报文编辑动效的输入内容（ASCII，不参与中文字体子集）
  edit: {
    request: { prefix: 'GET /api/users.json', typed: '?debug=1', suffix: ' HTTP/1.1' },
  },
};

// 旁白脚本：at = 起始秒，max = 槽位上限秒（超出先提语速重合成，仍超则删字——只删不加）。
// 槽位按 edge-tts +30% 实测语速（≈4.7–5.2 字/秒）排布；Burp 只作事实性对照，不作贬损。
export const VO = [
  { id: 'n01', at: 0.5,   max: 3.8, text: 'Burp，业内最有名的抓包工具，我用了好多年。' },
  { id: 'n02', at: 4.3,   max: 8.1, text: '但有些瞬间，我真的忍了很久：忘了点转发、社区版限速、越权靠肉眼、手机装证书。' },
  { id: 'n03', at: 12.6,  max: 5.2, text: '忍无可忍。我们做了个违背祖宗的决定：自己写一个。' },
  { id: 'n04', at: 17.9,  max: 6.8, text: '第一忍：抓了一晚上的包，社区版一关，全没了。所以历史得存在本地。' },
  { id: 'n05', at: 25.1,  max: 4.4, text: 'HTTP、WebSocket、多监听，一个都不少。' },
  { id: 'n06', at: 30.3,  max: 6.6, text: '第二忍：拦截一挂就是一晚上。三十秒自动放行，改包还能三视图切换。' },
  { id: 'n07', at: 37.3,  max: 4.4, text: '响应和 WebSocket 帧，也在同一个队列里。' },
  { id: 'n08', at: 42.8,  max: 7.2, text: '第三忍：Repeater 标签开到手软，比个响应还要来回倒。' },
  { id: 'n09', at: 50.4,  max: 4.2, text: '叮咚每发一次就是一条记录，对比就在旁边。' },
  { id: 'n10', at: 55.3,  max: 7.2, text: '第四忍：社区版攻击器限速，专业版要续费。免费满速，还有四种打法。' },
  { id: 'n11', at: 62.9,  max: 4.2, text: '载荷处理链、资源池排队领号。' },
  { id: 'n12', at: 70.3,  max: 6.2, text: '第五忍：越权测试靠插件，判决靠肉眼。叮咚三层自动判决。' },
  { id: 'n13', at: 76.9,  max: 3.8, text: '红绿黄灰，一眼定案。' },
  { id: 'n14', at: 82.9,  max: 6.6, text: '第六忍：拿 Intruder 压并发，一格一格地等。叮咚 VU 拉满。' },
  { id: 'n15', at: 89.9,  max: 4.4, text: 'Go 脚本、十一套模板、实时结果表。' },
  { id: 'n16', at: 95.4,  max: 6.2, text: '第七忍：手机改代理、装证书，系统还不信任。扫一个码，一次配好。' },
  { id: 'n17', at: 102.8, max: 5.8, text: '手机里的请求，直接落进桌面历史；在这儿拦截，在那儿重放。' },
  { id: 'n18', at: 108.8, max: 3.6, text: '电脑和手机，说上同一种语言。' },
  { id: 'n19', at: 112.8, max: 2.9, text: 'Burp 依然是标杆，值得尊敬。' },
  { id: 'n20', at: 115.5, max: 4.4, text: '不再忍：开源、免费、本地、中文。' },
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
