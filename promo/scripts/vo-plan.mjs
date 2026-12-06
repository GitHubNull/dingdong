// vo-plan.mjs — 从版本 copy.js 的 VO 表生成 edge-tts 排槽计划（audio/vo-plan.json）。
import { mkdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const V = process.argv[2];
if (!V) { console.error('usage: node vo-plan.mjs <version-dir>'); process.exit(2); }
const m = await import(pathToFileURL(`${V}/copy.js`).href);
if (!Array.isArray(m.VO) || !m.VO.length) { console.error('✗ copy.js 未导出非空 VO 数组'); process.exit(1); }
mkdirSync(`${V}/audio`, { recursive: true });
writeFileSync(`${V}/audio/vo-plan.json`, JSON.stringify(m.VO, null, 2) + '\n');
console.log(`✓ ${V}/audio/vo-plan.json · ${m.VO.length} 句`);
