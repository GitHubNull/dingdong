import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { stateAt, EVENTS } from '../state.js';
import { layout, layoutAt } from '../layout.js';
import { bezierPoint } from '../primitives.js';
import { binaryTrain, lanePoint, measureRoute } from '../ui/dataFlow.js';
import { VO, cjkChars } from '../copy.js';
import { DUR, FPS, SHOTS, TARGET_DURATION } from '../timeline.js';

const root = new URL('../', import.meta.url);
const read = path => readFileSync(new URL(path, root), 'utf8');
const hash = value => createHash('sha256').update(value).digest('hex');

test('prototype is eight seconds, not the ninety-second final', () => {
  assert.equal(DUR, 8);
  assert.equal(TARGET_DURATION, 90);
  assert.equal(FPS, 30);
  assert.equal(SHOTS[0].t0, 0);
  assert.equal(SHOTS.at(-1).t1, DUR);
  for (let i = 1; i < SHOTS.length; i++) assert.equal(SHOTS[i - 1].t1, SHOTS[i].t0);
});

test('random-order seeks preserve independent requests and response causality', () => {
  const times = Array.from({ length: 241 }, (_, i) => (i * 53 % 241) / 30);
  const expected = times.map(t => stateAt(t));
  for (const t of [...times].reverse()) stateAt(t);
  assert.deepEqual(times.map(t => stateAt(t)), expected);
  for (const state of expected) {
    assert.equal(state.browser.id, '008');
    assert.equal(state.browser.path, '/api/web');
    assert.equal(state.mobile.id, '009');
    assert.equal(state.mobile.path, '/api/app');
    assert.equal(state.requestId, state.selected.id);
    assert.equal(state.path, state.selected.path);
    assert.equal(state.response, state.selected.response);
    for (const request of [state.browser, state.mobile]) {
      assert.ok(request.travel >= 0 && request.travel <= 1);
      assert.ok(request.arrival >= 0 && request.arrival <= 1);
      if (request.arrival > 0) assert.equal(request.travel, 1);
      if (request.captured) assert.equal(request.sent, true);
      if (request.forwarded) assert.equal(request.inspected, true);
      if (request.upstreamReached) assert.equal(request.forwarded, true);
      if (request.serverReplied) assert.equal(request.upstreamReached, true);
      if (request.response) assert.equal(request.serverReplied, true);
      if (request.delivered) assert.equal(request.response.status, 200);
    }
    if (state.detail > 0) assert.equal(state.selected.arrival, 1);
    if (state.mobile.sent) {
      assert.equal(state.appReveal, 1);
      assert.equal(state.browserOpacity, 0);
      assert.equal(state.mobileOpacity, 1);
      assert.equal(state.browser.delivered, true);
    }
  }
  assert.equal(stateAt(2.9).selected.source, 'browser');
  assert.equal(stateAt(7.5).selected.source, 'mobile');
});

test('every discrete network transition respects frameTime, not a future subframe', () => {
  const flags = { send: 'sent', capture: 'captured', inspect: 'inspected', forward: 'forwarded',
    upstream: 'upstreamReached', reply: 'serverReplied', response: 'response', delivered: 'delivered' };
  for (const source of ['browser', 'mobile']) {
    for (const [event, flag] of Object.entries(flags)) {
      const t = EVENTS[source][event];
      assert.equal(Boolean(stateAt(t + 0.01, t - 0.01)[source][flag]), false, `${source}.${flag}`);
      assert.equal(Boolean(stateAt(t - 0.01, t)[source][flag]), true, `${source}.${flag}`);
    }
  }
  assert.equal(stateAt(1.5).browser.response, null);
  assert.equal(stateAt(6.2).mobile.response, null);
  assert.equal(stateAt(2.85).browser.delivered, true);
  assert.equal(stateAt(7.65).mobile.delivered, true);
  assert.deepEqual(stateAt(-3), stateAt(0));
  assert.deepEqual(stateAt(20), stateAt(8));
});

test('01 trains have opposite monotonic directions and independent separated lanes', () => {
  assert.deepEqual(binaryTrain(0.4, 0.5, 1), []);
  const out1 = binaryTrain(0.65, 0.5, 1), out2 = binaryTrain(0.7, 0.5, 1);
  const back1 = binaryTrain(0.65, 0.5, 1, true), back2 = binaryTrain(0.7, 0.5, 1, true);
  assert.ok(out2[0].u > out1[0].u);
  assert.ok(back2[0].u < back1[0].u);
  for (const item of [...out1, ...back1]) {
    assert.ok(item.u >= 0 && item.u <= 1);
    assert.match(item.bit, /^[01]$/);
  }
  const route = [[0, 0], [100, 0], [200, 0], [300, 0]];
  assert.equal(lanePoint(route, 0.5, -18).y, -18);
  assert.equal(lanePoint(route, 0.5, 18).y, 18);
  assert.deepEqual(binaryTrain(10, 0.5, 1), []);
});

test('curved 01 flow uses equal-distance spacing and clears companion copy', () => {
  const straight = measureRoute([[0, 0], [0, 0], [0, 0], [300, 0]]);
  assert.equal(straight.length, 300);
  for (const u of [0, 0.25, 0.5, 0.75, 1]) {
    assert.ok(Math.abs(straight.pointAt(u).x - 300 * u) < 0.02);
  }
  for (const [w, h] of [[1920, 1080], [1080, 1920]]) {
    const l = layoutAt(w, h, stateAt(5.5)), measured = measureRoute(l.mobileRoute);
    const points = Array.from({ length: 101 }, (_, i) => measured.pointAt(i / 100));
    const distances = points.slice(1).map((p, i) => Math.hypot(p.x - points[i].x, p.y - points[i].y));
    assert.ok(Math.max(...distances) / Math.min(...distances) < 1.02);
    for (const p of points.filter(p => p.x >= l.mobileLabel.x && p.x < l.mobileLabel.x + (l.portrait ? 234 : 198))) {
      assert.ok(p.y - 36 > l.mobileLabel.y + 363, 'flow clears final companion note');
    }
  }
});

test('browser finishes before mobile sends and devices stay inside both formats', () => {
  for (const [w, h] of [[1920, 1080], [1080, 1920]]) {
    const base = layout(w, h);
    assert.equal(stateAt(2.9).mobileOpacity, 0);
    assert.equal(stateAt(2.9).browserOpacity, 1);
    assert.equal(stateAt(5).mobileOpacity, 1);
    assert.equal(stateAt(5).browserOpacity, 0);
    for (let frame = 0; frame <= 240; frame++) {
      const state = stateAt(frame / 30), l = layoutAt(w, h, state);
      assert.deepEqual(l.desktop, base.desktop);
      for (const bounds of [l.browser, l.phone, l.desktop, l.server]) {
        assert.ok(bounds.x >= 0 && bounds.x + bounds.w <= w);
        assert.ok(bounds.y >= l.minY && bounds.y + bounds.h <= l.maxY);
      }
      for (const route of [l.browserRoute, l.mobileRoute, l.serverRoute]) {
        assert.deepEqual(bezierPoint(route, 0), { x: route[0][0], y: route[0][1] });
        assert.deepEqual(bezierPoint(route, 1), { x: route[3][0], y: route[3][1] });
      }
    }
    assert.ok(layoutAt(w, h, stateAt(4)).browser.w < base.browser.w / 2);
    assert.deepEqual(layoutAt(w, h, stateAt(5)).phone, base.phone);
  }
});

test('handoff geometry remains continuous', () => {
  for (const [w, h] of [[1920, 1080], [1080, 1920]]) {
    for (const t of [3.1, 3.4, 3.45, 3.7, 3.85, 3.95, 4.05, 4.1, 4.4, 4.55, 5.05]) {
      const before = layoutAt(w, h, stateAt(t - 0.00001));
      const after = layoutAt(w, h, stateAt(t + 0.00001));
      for (const device of ['browser', 'phone']) {
        for (const key of ['x', 'y', 'w', 'h']) assert.ok(Math.abs(before[device][key] - after[device][key]) < 0.1);
      }
    }
  }
});

test('approved narration is the reviewed pain-point script and the Edge archive stays intact', () => {
  const source = JSON.parse(read('audio/vo-source-sample.json'));
  assert.equal(VO.length, 13);
  assert.equal(VO[0], '抓包的门槛不是分析——代理、证书、反复重连。');
  assert.equal(VO.at(-1), '看清请求，不止于猜。');
  assert.equal(source.provenance, 'agent-drafted-user-approved');
  assert.equal(source.fullSentenceCount, 17);
  const sample = JSON.parse(read('audio/voice-sample.json'));
  assert.equal(hash(readFileSync(new URL('audio/voice-sample.wav', root))), sample.output.sha256);
  assert.equal(sample.output.durationSeconds, 7.982);
  assert.equal(sample.exactConcatenationVerified, true);
});

test('all visible Chinese glyphs are declared and bundled', () => {
  const declared = new Set(cjkChars()), bundled = new Set(read('fonts/subset-chars.txt'));
  const files = ['scene.js', 'directions.js', 'primitives.js', ...readdirSync(new URL('ui/', root)).filter(f => f.endsWith('.js')).map(f => `ui/${f}`)];
  for (const file of files) {
    const uncommented = read(file).split('\n').filter(line => !line.trim().startsWith('//')).join('\n');
    const used = uncommented.match(/[\u3000-\u303f\u3400-\u9fff\uff00-\uffef]/g) || [];
    for (const char of used) assert.ok(declared.has(char), `${file}: undeclared ${char}`);
  }
  for (const char of declared) assert.ok(bundled.has(char), `font missing ${char}`);
});

test('exported videos exist only after explicit export approval', () => {
  const production = JSON.parse(read('production.json'));
  const videos = readdirSync(new URL('out/', root)).filter(name => /\.(mp4|webm)$/i.test(name));
  if (production.approvals.mp4Export) assert.ok(videos.length > 0);
  else assert.equal(videos.length, 0);
});
