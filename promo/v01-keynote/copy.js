// copy.js — 全片屏显文案唯一来源。改动后必须重跑 make-cjk-subset.sh 重新生成中文字体子集。
export const VERSION = 'v1.39.0';

export const COPY = {
  s1: { eyebrow: 'HTTP / HTTPS · 抓包', title: '看见每一次请求' },
  s2: { eyebrow: '报文详情', title: '每一次往返，都可读' },
  s3: { eyebrow: '拦截', title: '改一行，再放行' },
  s4: { eyebrow: '重放', title: '一次请求，无限重放' },
  s5: { eyebrow: '并发测试', title: '并发，也要看得清' },
  s6: { eyebrow: '攻击器', title: '§ 模板，批量试探' },
  s7: { eyebrow: '高级过滤', title: '只留下你要的' },
  s8: { eyebrow: '工具箱', title: '还有一整套工具箱', chips: ['WebSocket', 'Mock', '插件'] },
  s9: { eyebrow: '快速开始', title: '一分钟，开始抓包' },
  s10: { brand: '叮咚', sub: 'HTTP(S) 安全测试工作台', meta: '开源 · 本地 · 跨平台 · ' + VERSION },
  // 报文编辑动效的输入内容（ASCII，不参与中文字体子集）
  edit: {
    request: { prefix: 'GET /api/users.json', typed: '?debug=1', suffix: ' HTTP/1.1' },
    status: { typed: '200' },
  },
  // 视频封面
  cover: { value: '抓包 · 拦截 · 重放 · 攻击 · Mock' },
};

export function collectStrings(node = COPY, out = []) {
  if (typeof node === 'string') out.push(node);
  else if (Array.isArray(node)) node.forEach(v => collectStrings(v, out));
  else if (node && typeof node === 'object') Object.values(node).forEach(v => collectStrings(v, out));
  return out;
}

export function cjkChars() {
  const set = new Set();
  for (const ch of collectStrings().join('')) if (ch.codePointAt(0) > 0x2e80) set.add(ch);
  return [...set].sort().join('');
}
