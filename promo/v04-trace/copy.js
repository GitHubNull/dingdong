// copy.js — v04《留痕》唯一文案源：群聊 / 通话 / 屏幕文案 / 独白 / 落版。
// 改动任何中文字符后必须重跑 promo/scripts/make-cjk-subset.sh。
// 合规：所有关键画面来自真实靶场（shop.yunshan.test + raceTrackLab 领券服务）；
// 聊天、客户与人物为虚构；不虚构数据指标；画面右下与落版标注「剧情演绎 · 本地靶场 · 非真实网站」。
export const VERSION = 'v1.39.0';
import { CALL_LINES } from './timeline.js';

export const CHAT = {
  title: '云杉 · 大促保障',
  sub: '3 人',
  pinned: '盯住领券',
  roles: {
    lin: { name: '林工', tag: '林', color: '#3B82F6' },
    ze: { name: '阿泽', tag: '泽', color: '#3FBF8F' },
    me: { name: '我', tag: '我', color: '#60A5FA' },
  },
  msgs: [
    { id: 'c01', from: 'lin', at: 20.0, text: '预热页先发了' },
    { id: 'c02', from: 'lin', at: 33.0, text: '券码在测试环境' },
    { id: 'c03', from: 'me', at: 46.0, text: '先跑一遍正常流程' },
    { id: 'c04', from: 'lin', at: 58.0, text: '好' },
    { id: 'c05', from: 'lin', at: 80.0, text: '市场说券被刷了' },
    { id: 'c06', from: 'me', at: 84.0, text: '我在看' },
    { id: 'c07', from: 'lin', at: 126.0, text: '是不是黑产？' },
    { id: 'c08', from: 'me', at: 130.0, text: '像' },
    { id: 'c09', from: 'me', at: 172.0, text: '这个测试号是谁的？' },
    { id: 'c10', from: 'lin', at: 177.0, text: '市场的' },
    { id: 'c11', from: 'me', at: 214.0, text: '找到了' },
    { id: 'c12', from: 'lin', at: 238.0, text: '市场还在推那个页' },
    { id: 'c13', from: 'ze', at: 384.0, text: '这什么工具？' },
    { id: 'c14', from: 'me', at: 388.0, text: '自己攒的。' },
    { id: 'c15', from: 'ze', at: 391.0, text: '攒的？' },
    { id: 'c16', from: 'me', at: 394.0, text: '嗯，忍出来的。' },
    { id: 'c17', from: 'lin', at: 449.0, text: '过。' },
    { id: 'c18', from: 'me', at: 453.0, text: '证据发你了。' },
  ],
  inputPlaceholder: '输入消息…',
};


// 画布内硬编码的屏幕文案（仅用于字体子集覆盖）
const SCREEN_TEXT = [
  'Proxy · 旧版', 'GET /api/products?page=', '工程未保存', '关闭窗口后，抓到的请求无法恢复。', '知道了',
  '邮件 · 客户安全负责人', '昨晚的抓包记录，还能找到吗？', '我们明天要给监管答复。', '2023 · 那次复盘',
  '6.7 英寸 · 影像旗舰 · 现货', '已加入购物车', '本地工程 · 已打开 · 代理运行中',
  '过滤：', '已拦截 · 领券请求', '等待转发', '账号：market.test（测试号）', '先当成被盗号处理',
  '// 云杉商城 · 大促预热页脚本', '// 市场部 · 测试环境接入', '// TODO 上线前移除测试账号',
  "const COUPON_CODE = 'RACE2026';", "const COUPON_API = '/api/coupon/apply';",
  '测试 token（已截断）', '预热页 · 请用手机打开', '桌面 · HTTP 历史', 'POST /api/coupon/apply?code=…',
  'GET /api/coupon/status', '路并发', '次成功', '同一券码', '条核销', '修复后', '次拒绝',
  '修复前 · 12 / 12', '修复后 · 1 / 12', '重复核销', '核销一次',
  'evidence-2026-12-08.html · 本地保存', '券码', '同一张券的多条核销记录', '本地工程 · 已保存 · 历史仍在',
  '语音', '正在说话', '已挂断', '正在接通', '留痕', '大促前夜', '距开门',
];

export const COPY = {
  os: { start: '开始', clock: '距开门', tabCount: '叮咚', winClose: '关闭' },
  chatWin: { typing: '正在输入…' },
  title: { main: '留痕', sub: '大促前夜' },
  call: {
    name: '林工', me: '周野', ring: '来电', answer: '接听', decline: '挂断',
    ongoing: '通话中', connecting: '正在接通', ended: '已挂断',
  },
  browser: {
    title: 'shop.yunshan.test', product: '星澜 Aurora X1', price: '¥2,499',
    buy: '加入购物车', order: '提交订单', cart: '购物车',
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
  endcard: {
    brand: '叮咚',
    sub: 'HTTP(S) 安全测试工作台',
    meta: '开源 · 免费 · 本地 · 中文 · ' + VERSION,
    sticker: '别忍了',
    line1: '抓包 · 拦截 · 重放 · 攻击 · 越权 · 并发 · 手机联动',
  },
  acts: {
    cold: '复盘', baseline: '正常', anomaly: '异常', redherring: '测试号',
    reversal: '预热页', confession: '承认', phone: '手机', proof: '并发',
    report: '留痕', reconcile: '和解', close: '天亮',
  },
  evidence: {
    title: '排查记录 · 云杉商城大促',
    rows: ['21:40 领券服务上线', '22:10 同券并发核销', '23:10 预热页源码', '01:10 手机端复现', '02:30 修复验证'],
    burst: '12 路并发 · 12 次成功',
    safe: '修复后 · 1 次成功',
    log: '同一券码 · 多条核销',
    report: '证据已保存',
  },
  endcard: {
    brand: '叮咚',
    sub: 'HTTP(S) 安全测试工作台',
    meta: '开源 · 免费 · 本地 · 中文 · ' + VERSION,
    sticker: '留痕',
    line1: '抓包 · 拦截 · 重放 · 攻击 · 越权 · 并发 · 手机联动',
    tagline: '把每一次排查，都留在本地',
  },
  cover: {
    brand: '叮咚',
    title: '留痕',
    sub: '大促前夜，一张券的多条记录',
    value: '一个安全测试的 24 小时屏幕记录',
    meta: '开源 · 免费 · 本地 · 中文 · ' + VERSION,
    sticker: '大促前夜',
  },
  disclaimer: '剧情演绎 · 本地靶场（云杉商城）· 非真实网站',
};

// 极简旁白：只留片头/片尾与三个转折点（片中仅 3 句）。
export const VO = [
  { id: 'n01', at: 0.8,  max: 4.2, text: '三年前，我丢过一次证据。' },
  { id: 'n02', at: 6.4,  max: 5.4, text: '不是没抓到，是抓到的，没了。' },
  { id: 'n03', at: 222.0, max: 5.0, text: '我以为是外面的手，其实是里面的门。' },
  { id: 'n04', at: 393.0, max: 3.8, text: '不是他手快，是门没锁。' },
  { id: 'n05', at: 447.0, max: 3.6, text: '天亮了，证据还在。' },
  { id: 'n06', at: 506.0, max: 3.8, text: '这一次，一条都没丢。' },
  { id: 'n07', at: 515.0, max: 4.6, text: '三年前丢的，不只是一份证据。' },
  { id: 'n08', at: 526.0, max: 5.2, text: '所以我把每一次排查，都留在本地。' },
  { id: 'n09', at: 552.0, max: 2.8, text: '它叫叮咚。' },
  { id: 'n10', at: 559.0, max: 4.2, text: '给下一个要留痕的人。' },
];

export function collectStrings(node = COPY, out = []) {
  if (typeof node === 'string') out.push(node);
  else if (Array.isArray(node)) node.forEach(v => collectStrings(v, out));
  else if (node && typeof node === 'object') Object.values(node).forEach(v => collectStrings(v, out));
  return out;
}

export function cjkChars() {
  const set = new Set();
  const all = collectStrings().join('') + SCREEN_TEXT.join('') + CALL_LINES.map(v => v.text).join('') + VO.map(v => v.text).join('') +
    CHAT.msgs.map(m => m.text).join('') + CHAT.title + CHAT.sub + CHAT.pinned +
    Object.values(CHAT.roles).map(r => r.name + r.tag).join('') + CHAT.inputPlaceholder;
  for (const ch of all) if (ch.codePointAt(0) > 0x2e80) set.add(ch);
  return [...set].sort().join('');
}
