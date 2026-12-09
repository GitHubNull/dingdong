import {mkdirSync, writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {SHOTS} from '../src/film/timeline';
import {COPY_ZH} from '../src/content/copy.zh-CN';
import {COPY_EN} from '../src/content/copy.en-US';

const root = resolve(import.meta.dirname, '..');
const out = resolve(root, 'out/subtitles');
mkdirSync(out, {recursive: true});

function stamp(seconds: number) {
  const ms = Math.round(seconds * 1000);
  const hours = Math.floor(ms / 3600000);
  const minutes = Math.floor(ms / 60000) % 60;
  const secs = Math.floor(ms / 1000) % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`;
}

function render(locale: 'zh-CN' | 'en-US') {
  const copy = locale === 'zh-CN' ? COPY_ZH : COPY_EN;
  return SHOTS.map((shot, index) => {
    const item = (copy as unknown as Record<string, {title: string; subtitle: string; footer?: string}>)[shot.id];
    const legal = locale === 'zh-CN' ? COPY_ZH.legal : COPY_EN.legal;
    const body = shot.id === 'brand'
      ? `${item.title}\n${item.subtitle}\n${item.footer}\n${legal}`
      : `${item.title}\n${item.subtitle}`;
    const start = shot.start / 60 + (shot.id === 'pulse' ? 1.9 : .35);
    const end = shot.end / 60 - .08;
    return `${index + 1}\n${stamp(start)} --> ${stamp(end)}\n${body}\n`;
  }).join('\n');
}

writeFileSync(resolve(out, 'PULSE_OF_TRAFFIC.zh-CN.srt'), render('zh-CN'));
writeFileSync(resolve(out, 'PULSE_OF_TRAFFIC.en-US.srt'), render('en-US'));
console.log(` subtitles: ${resolve(out, 'PULSE_OF_TRAFFIC.zh-CN.srt')}`);
