// copy.js — v03《交付倒计时》唯一文案源：聊天数据 / 十幕屏显 / 37 句旁白 / 封面。
// 改动任何中文字符后必须重跑 promo/scripts/make-cjk-subset.sh。
// 合规：Burp 仅事实性对照（Community 不保存工程、Intruder 限速、无内置越权判决、
// 手机需手动代理+证书）；聊天与客户均为虚构；不虚构数据指标。
export const VERSION = 'v1.39.0';

// ── 聊天（虚构项目群） ──
export const CHAT = {
  app: '群聊',
  title: '启源电商 · 交付群',
  sub: '3 人',
  pinned: '24 小时交付',
  roles: {
    lin: { name: '林工', tag: '林', color: '#3B82F6' },
    ze: { name: '阿泽', tag: '泽', color: '#3FBF8F' },
    me: { name: '我', tag: '我', color: '#60A5FA' },
  },
  msgs: [
    { id: 'm01', from: 'lin', at: 1.0, text: '急单：电商 App，明早要结果' },
    { id: 'm02', from: 'lin', at: 3.8, kind: 'file', text: '需求清单.pdf', meta: '1.2 MB · PDF' },
    { id: 'm03', from: 'me', at: 8.2, text: '收到，今晚先摸接口' },
    { id: 'm04', from: 'lin', at: 28.0, text: '早上抓的包发我看看？' },
    { id: 'm05', from: 'me', at: 30.6, text: '……没了。' },
    { id: 'm06', from: 'lin', at: 61.6, text: '先试个 debug=1？' },
    { id: 'm07', from: 'ze', at: 96.6, text: '十二个标签，你记得哪个？' },
    { id: 'm08', from: 'lin', at: 108.0, text: '所以哪个参数变了？' },
    { id: 'm09', from: 'lin', at: 131.2, text: '券 ID 从 10001 起，陆续发' },
    { id: 'm10', from: 'me', at: 152.6, text: '一千个，两分钟' },
    { id: 'm11', from: 'lin', at: 170.8, text: '普通账号试试管理员接口？' },
    { id: 'm12', from: 'me', at: 190.0, text: '越权，三处' },
    { id: 'm13', from: 'lin', at: 211.0, text: '明早八点秒杀，先压一下？' },
    { id: 'm14', from: 'me', at: 231.4, text: '一万请求，全过' },
    { id: 'm15', from: 'ze', at: 251.0, text: '你到底还要装几个插件？' },
    { id: 'm16', from: 'me', at: 271.0, text: '这三个，都不装了' },
    { id: 'm17', from: 'lin', at: 286.0, text: 'App 里的 H5，手机上也看看？' },
    { id: 'm18', from: 'ze', at: 312.8, text: '手机流量进电脑了？' },
    { id: 'm19', from: 'lin', at: 331.0, text: '过。' },
  ],
  toasts: [
    { id: 'toast1', at: 18.6, title: '林工', text: '置顶了「24 小时交付」' },
    { id: 'toast2', at: 70.4, title: '阿泽', text: '喂？人呢？' },
    { id: 'toast3', at: 154.8, title: '攻击队列', text: '1000 / 1000 完成' },
  ],
  inputPlaceholder: '输入消息…',
};

export const COPY = {
  burp: {
    title: 'Burp Suite',
    tabs: ['Proxy', 'Intruder', 'Repeater'],
    noSaveTitle: '提示',
    noSaveBody: '此版本不保存工程。',
    noSaveOk: '知道了',
    interceptTitle: '拦截 · 已挂起',
    forward: 'Forward',
    waiting: '等待转发…',
    throttle: '限速中',
    upgrade: '升级专业版',
  },
  pain: { window: { title: 'Burp Suite', tabs: ['Proxy', 'Intruder', 'Repeater'], rows: 4, throttle: '限速中' } },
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
    scan: { appbar: '扫码连接', hint: '对准桌面端二维码', album: '相册', manual: '手动输入', recent: '最近扫码', empty: '扫码后，最近记录会显示在这里' },
    ca: { appbar: '安装根 CA', fingerprint: 'CA 指纹', match: 'SHA-256 一致', system: '系统区', user: '用户区', auto: 'root 自动写入', install: '安装 CA 证书', steps: ['下载 CA', '指纹校验', '写入证书', '信任生效'] },
    connect: {
      appbar: '连接', sub: '手机流量 → 桌面代理', status: '已连接，抓包中', idle: '未连接',
      device: '设备昵称', proxy: '代理地址', caState: 'CA 状态', installed: '已安装',
      duration: '运行时长', up: '上行', down: '下行', start: '启动 VPN 抓包', disconnect: '断开',
      durationValue: '00:12:36', upValue: '2.4 MB', downValue: '18.7 MB',
    },
    nickname: '机灵的金钟',
    proxyAddr: '192.168.31.20:8888',
    fp: 'A1:B2:C3:D4:E5:F6:78:90:AB:CD:EF:12:34:56:78:90:AB:CD:EF:12:34',
  },
  popup: { title: '移动端扫码配置', scanHint: '手机扫码 · 自动配置代理与证书', reroll: '换一个', addr: '局域网地址', link: '连接串', fp: 'CA 指纹', export: '导出二维码' },
  os: {
    start: '开始',
    clock: '距交付',
    tabCount: '叮咚',
    winClose: '关闭',
  },
  chatWin: {
    typing: '正在输入…',
    sent: '已送达',
  },
  burp: {
    title: 'Burp Suite',
    tabs: ['Proxy', 'Intruder', 'Repeater'],
    noSaveTitle: '提示',
    noSaveBody: '此版本不保存工程。',
    noSaveOk: '知道了',
    interceptTitle: '拦截 · 已挂起',
    forward: 'Forward',
    waiting: '等待转发…',
    throttle: '限速中',
    upgrade: '升级专业版',
  },
  browser: {
    title: 'staging.qiyuan.shop',
    login: '登录',
    debug: '?debug=1',
    coupon: '优惠券领取',
  },
  acts: {
    open: { badge: '10:02', title: '接单' },
    capture: { badge: '10:47', no: 1, title: '抓包与历史', concl: '结论 01：本金都在', localCard: '本地工程 · 已保存', chips: ['HTTP', 'WebSocket', '多监听'] },
    intercept: { badge: '15:20', no: 2, title: '拦截', pain: '忘了点转发，请求挂一下午', concl: '结论 02：不卡死', sticker: '三视图随便切', callout: '30 秒，自动放行' },
    repeater: { badge: '19:10', no: 3, title: '重放 / 对比', pain: '12 个标签，找一个数字', concl: '结论 03：留痕，可比', sticker: '每发一条记录', chips: ['发送', '历史', '响应对比'] },
    attack: { badge: '20:30', no: 4, title: '批量攻击', pain: '一格一格地爬', concl: '结论 04：随便打', chain: ['Payload 处理链', '变体生成', '资源池领号'], chips: ['Sniper', 'Battering ram', 'Pitchfork', 'Cluster bomb'] },
    authz: { badge: '22:10', no: 5, title: '越权', pain: '勾矩阵，肉眼判案', concl: '结论 05：一眼定案', tag: '界面示意', chips: ['多角色横向对比', '垂直越权检测', 'ID 参数批量替换'] },
    hammer: { badge: '23:40', no: 6, title: '并发', pain: '顺序发，不叫压测', concl: '结论 06：压得住', terminal: ['node slow-send.js --delay 1000', 'dingdong hammer run seckill.js -c 200'], chips: ['VU 并发', 'Go 脚本', '11 个模板'] },
    plugin: { badge: '01:35', no: 7, title: '插件三连', pain: '还要装三个插件', concl: '三个插件，全省了', cards: ['WebSocket 帧', 'Mock', '会话切换'], chips: ['WebSocket', 'Mock', '会话'] },
    phone: { badge: '04:20', no: 8, title: '手机', pain: '改代理、装证书、不信任', concl: '结论 08：一扫就好', android: ['手动改代理', '装系统证书', 'Android 不信任'], chips: ['扫码连接', 'CA 指纹', 'VPN 抓包'], historyTitle: 'HTTP 历史' },
    finale: { badge: '09:30', title: '交付', report: '报告导出', tags: ['HTML', 'Markdown'], more: '更多' },
  },
  authzMatrix: {
    header: ['接口', '管理员', '运营', '普通用户'],
    rows: ['/api/admin/export', '/api/order/detail', '/api/user/list', '/api/coupon/receive', '/api/user/profile'],
  },
  moduleCard: { eyebrow: '于是它成了叮咚的模块', count: '模块' },
  endcard: {
    brand: '叮咚',
    sub: 'HTTP(S) 安全测试工作台',
    meta: '开源 · 免费 · 本地 · 中文 · ' + VERSION,
    sticker: '24 小时，忍完了',
    line1: '抓包 · 拦截 · 重放 · 攻击 · 越权 · 并发 · 手机联动',
  },
  cover: {
    brand: '叮咚',
    title: '交付倒计时',
    sub: '一个安全测试的 24 小时屏幕记录',
    value: '抓包 · 拦截 · 重放 · 攻击 · 越权 · 并发 · 手机联动',
    meta: '开源 · 免费 · 本地 · 中文 · ' + VERSION,
    sticker: '24 小时交付',
  },
  edit: { request: { prefix: 'GET /api/users.json', typed: '?debug=1', suffix: ' HTTP/1.1' } },
};

// 旁白：37 句 / ≈920 字；云希 +30%；at = 起点秒，max = 槽位上限（超槽只删不加）。
export const VO = [
  { id: 'n01', at: 0.8, max: 7.4, text: '上午十点，甲方在群里按下倒计时：24 小时，交付一个电商 App 的渗透测试。' },
  { id: 'n02', at: 9.0, max: 7.4, text: '预算普通，时间很紧，群里没人多问一句，我随手就接了，然后打开了用了八年的 Burp。' },
  { id: 'n03', at: 17.6, max: 4.6, text: '我先以为，这单只是体力活。' },
  { id: 'n04', at: 26.2, max: 6.8, text: '上午还算顺，直到手滑关了窗口：Burp 社区版不保存工程，一早的流量，清零。' },
  { id: 'n05', at: 34.8, max: 8.2, text: '叮咚把工程存在本地：请求、响应、WebSocket 帧，关了再开，一条不少，工程也在。' },
  { id: 'n06', at: 48.4, max: 4.4, text: '于是它成了叮咚的模块：HTTP 历史。' },
  { id: 'n07', at: 63.0, max: 7.2, text: '下午客户说，加个 debug 参数试试，我拦下请求，然后去开了个会。' },
  { id: 'n08', at: 74.4, max: 8.2, text: '回来时它还在等转发，整整一下午。叮咚的拦截三视图随改随放，三十秒不动，自动放行。' },
  { id: 'n09', at: 84.0, max: 4.4, text: '模块二：拦截，请求再也不会卡在半路。' },
  { id: 'n10', at: 97.4, max: 6.2, text: '傍晚比响应：十二个重放标签开了一屏，我在里面找一个数字。' },
  { id: 'n11', at: 104.0, max: 6.8, text: '以前比一次响应，要在三个窗口之间来回倒，倒到自己也忘了在比什么。' },
  { id: 'n12', at: 111.2, max: 7.0, text: '叮咚每发一条就是一条记录，响应并排放在旁边，差异直接标出来。' },
  { id: 'n13', at: 118.8, max: 4.4, text: '模块三：重放与报文比较。' },
  { id: 'n14', at: 132.2, max: 7.0, text: '晚上枚举优惠券，Burp 社区版的攻击器一格一格地爬，还弹着升级提示。' },
  { id: 'n15', at: 139.6, max: 7.2, text: '叮咚免费满速：四个攻击模式随便选，处理链自动变体，资源池排队领号。' },
  { id: 'n16', at: 153.4, max: 4.4, text: '一千个号码，两分钟跑完，一分钱没多花。' },
  { id: 'n17', at: 159.2, max: 4.4, text: '模块四：攻击。' },
  { id: 'n18', at: 172.0, max: 6.4, text: '夜里查越权：三个角色，一张矩阵，靠插件勾选，靠肉眼判案。' },
  { id: 'n19', at: 178.8, max: 5.2, text: '那张矩阵是我拿表格画的，判案也是我肉眼干的。' },
  { id: 'n20', at: 184.4, max: 6.8, text: '叮咚拿基准报文自动替换身份，三层判决，红绿黄灰四态落色，一个下午缩成一次点击。' },
  { id: 'n21', at: 199.6, max: 4.4, text: '模块五：权限测试。' },
  { id: 'n22', at: 212.0, max: 5.2, text: '深夜，客户只问一句：秒杀扛不扛得住？' },
  { id: 'n23', at: 217.6, max: 5.2, text: '拿攻击器模拟并发，一格一格地发，这不叫压测。' },
  { id: 'n24', at: 223.4, max: 7.4, text: '叮咚的 Hammer：VU 并行、请求管道、Go 脚本、现成模板，实时结果表往下滚。' },
  { id: 'n25', at: 233.0, max: 4.4, text: '模块六：并发测试，压得住才算数。' },
  { id: 'n26', at: 252.0, max: 6.8, text: '后半夜，我数了数要装的插件：WebSocket 帧、Mock、切会话，三个。' },
  { id: 'n27', at: 259.2, max: 7.2, text: '叮咚里它们都是内置页：帧流实时解，Mock 一键接管，会话包里就是身份。' },
  { id: 'n28', at: 273.4, max: 4.4, text: '模块七：WebSocket、Mock、会话，全都不装。' },
  { id: 'n29', at: 287.0, max: 5.2, text: '天快亮时，H5 页面藏在 App 里，只能从手机抓。' },
  { id: 'n30', at: 292.6, max: 7.4, text: '手动改代理、装证书，安卓还默认不认用户证书，这套流程我走了半小时。' },
  { id: 'n31', at: 300.4, max: 6.6, text: '叮咚扫码一次：代理和 CA 一次配好，手机流量实时落进桌面。' },
  { id: 'n32', at: 312.0, max: 3.8, text: '电脑和手机，说上同一种语言。' },
  { id: 'n33', at: 316.2, max: 4.0, text: '模块八：移动端联动。' },
  { id: 'n34', at: 332.8, max: 4.6, text: '早上九点半，报告导出，客户回了一个字：过。' },
  { id: 'n35', at: 337.0, max: 8.4, text: '八个模块拼成一张工作台：抓包、拦截、重放、攻击、越权、并发、手机，全都在一张桌上。' },
  { id: 'n36', at: 346.2, max: 6.8, text: '开源、免费、本地、中文。Burp 仍是标杆，日常这些小坑，我们想自己填。' },
  { id: 'n37', at: 353.4, max: 3.2, text: '叮咚，下载就能用。' },
];

export function collectStrings(node = COPY, out = []) {
  if (typeof node === 'string') out.push(node);
  else if (Array.isArray(node)) node.forEach(v => collectStrings(v, out));
  else if (node && typeof node === 'object') Object.values(node).forEach(v => collectStrings(v, out));
  return out;
}

export function cjkChars() {
  const set = new Set();
  const all = collectStrings().join('') + VO.map(v => v.text).join('') +
    CHAT.msgs.map(m => m.text + (m.meta || '')).join('') + CHAT.toasts.map(t => t.title + t.text).join('') +
    CHAT.title + CHAT.sub + CHAT.pinned + Object.values(CHAT.roles).map(r => r.name + r.tag).join('') +
    CHAT.inputPlaceholder;
  for (const ch of all) if (ch.codePointAt(0) > 0x2e80) set.add(ch);
  return [...set].sort().join('');
}
