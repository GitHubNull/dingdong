// 校验版本 copy.js 的全部中文字符都被 fonts/subset-chars.txt 覆盖，且字体文件存在。
// 用法: node check-fonts.mjs <version-dir>
import { readFileSync, existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const V = process.argv[2];
if (!V) { console.error('usage: node check-fonts.mjs <version-dir>'); process.exit(2); }
const { cjkChars } = await import(pathToFileURL(`${V}/copy.js`).href);
const need = [...new Set(cjkChars())];
const listPath = `${V}/fonts/subset-chars.txt`;
if (!existsSync(listPath)) {
  console.error(`✗ 缺少 ${listPath}，先运行 make-cjk-subset.sh`); process.exit(1);
}
const have = new Set(readFileSync(listPath, 'utf8'));
const missing = need.filter(c => !have.has(c));
for (const w of ['400', '600']) {
  const f = `${V}/fonts/NotoSansSC-w${w}.woff2`;
  if (!existsSync(f)) { console.error(`✗ 缺少字体文件 ${f}`); process.exit(1); }
}
if (!existsSync(`${V}/fonts/InterVariable.woff2`)) {
  console.error(`✗ 缺少 ${V}/fonts/InterVariable.woff2`); process.exit(1);
}
if (!existsSync(`${V}/fonts/JetBrainsMono-subset.woff2`)) {
  console.error(`✗ 缺少 ${V}/fonts/JetBrainsMono-subset.woff2`); process.exit(1);
}
if (missing.length) {
  console.error(`✗ 子集缺少 ${missing.length} 个字符：${missing.join('')}\n  重跑 make-cjk-subset.sh`);
  process.exit(1);
}
console.log(`✓ 字体子集覆盖 ${need.length} 个中文字符（400/600 + Inter 就绪）`);
