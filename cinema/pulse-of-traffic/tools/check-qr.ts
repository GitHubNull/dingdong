import QRCode from 'qrcode';
import jsQR from 'jsqr';
import {PNG} from 'pngjs';
import {mkdirSync, writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {DEMO} from '../src/content/demo';

const root = resolve(import.meta.dirname, '..');
const out = resolve(root, 'out/qa');
mkdirSync(out, {recursive: true});
const qr = QRCode.create(DEMO.qr, {errorCorrectionLevel: 'M'});
const quiet = 4;
const scale = 12;
const cells = qr.modules.size + quiet * 2;
const png = new PNG({width: cells * scale, height: cells * scale});
for (let y = 0; y < png.height; y++) for (let x = 0; x < png.width; x++) {
  const cellX = Math.floor(x / scale) - quiet;
  const cellY = Math.floor(y / scale) - quiet;
  const dark = cellX >= 0 && cellY >= 0 && cellX < qr.modules.size && cellY < qr.modules.size && qr.modules.get(cellX, cellY);
  const index = (y * png.width + x) * 4;
  const value = dark ? 5 : 245;
  png.data[index] = value;
  png.data[index + 1] = value;
  png.data[index + 2] = value;
  png.data[index + 3] = 255;
}
writeFileSync(resolve(out, 'demo-qr.png'), PNG.sync.write(png));
const decoded = jsQR(new Uint8ClampedArray(png.data), png.width, png.height)?.data;
const passed = decoded === DEMO.qr;
writeFileSync(resolve(out, 'qr-check.json'), JSON.stringify({passed, expected: DEMO.qr, decoded, modules: qr.modules.size}, null, 2));
if (!passed) throw new Error('演示二维码解码结果与连接串不一致');
console.log(` qr: decoded ${qr.modules.size}×${qr.modules.size} matrix exactly`);
