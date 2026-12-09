import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FILM_DUR, ACTS, actAt, CONNECT_SPLIT, CAPTURE_SPAN, SESSION_LEAD, SESSION_PLAY } from '../film.js';
import { authzActSeqTime, BATCH_END, ACT_AUTHZ_SECONDS } from '../ui/authzAct.js';
import { concurrencyActSeqTime, ACT_CONCURRENCY_SECONDS, CONCURRENCY_REPORT_START } from '../ui/concurrencyAct.js';

test('film timeline is ninety seconds and covers five continuous acts', () => {
  assert.equal(FILM_DUR, 90);
  assert.equal(ACTS.length, 5);
  assert.equal(ACTS[0].start, 0);
  assert.equal(ACTS.at(-1).end, 90);
  for (let i = 1; i < ACTS.length; i++) assert.equal(ACTS[i - 1].end, ACTS[i].start);
});

test('act mapping is deterministic, monotonic and clamped at both ends', () => {
  const times = Array.from({ length: 901 }, (_, i) => i / 10);
  const expected = times.map(t => actAt(t));
  [...times].reverse().forEach(t => actAt(t));
  assert.deepEqual(times.map(t => actAt(t)), expected);
  assert.deepEqual(actAt(-5), actAt(0));
  assert.deepEqual(actAt(120), actAt(90));
  assert.equal(actAt(0).index, 0);
  assert.equal(actAt(14.719).index, 0);
  assert.equal(actAt(14.72).index, 1);
  assert.equal(actAt(24.59).index, 2);
  assert.equal(actAt(59.74).index, 3);
  assert.equal(actAt(73.19).index, 4);
  assert.ok(actAt(89.999).sequenceTime > 7.99);
  for (const t of [3, 20, 40, 66, 80]) {
    const s = actAt(t);
    assert.ok(s.sequenceTime >= 0 && s.sequenceTime <= 8);
  }
});

test('first act opens with capture, then word-timed env checklist, then QR connection', () => {
  assert.ok(CAPTURE_SPAN > 2 && CAPTURE_SPAN < 5);
  assert.ok(CONNECT_SPLIT > CAPTURE_SPAN + 3 && CONNECT_SPLIT < ACTS[0].end - 2);
});

test('authz act keeps batch beat then a monotonic retimed sequence into the report hold', () => {
  assert.equal(ACT_AUTHZ_SECONDS, 35.15);
  assert.ok(BATCH_END > 8 && BATCH_END < 12);
  assert.equal(authzActSeqTime(0), 0);
  assert.equal(authzActSeqTime(BATCH_END), 0);
  assert.ok(Math.abs(authzActSeqTime(15.6) - 2.35) < 1e-9);
  assert.ok(Math.abs(authzActSeqTime(27.5) - 6.4) < 1e-9);
  assert.equal(authzActSeqTime(ACT_AUTHZ_SECONDS), 6.4);
  let prev = -1;
  for (let l = 0; l <= ACT_AUTHZ_SECONDS; l += 0.1) {
    const v = authzActSeqTime(l);
    assert.ok(v >= prev - 1e-9);
    assert.ok(v >= 0 && v <= 8);
    prev = v;
  }
});

test('concurrency act races at near-natural speed then holds for the report card', () => {
  assert.equal(ACT_CONCURRENCY_SECONDS, 13.45);
  assert.ok(CONCURRENCY_REPORT_START > 6 && CONCURRENCY_REPORT_START < ACT_CONCURRENCY_SECONDS - 3);
  assert.equal(concurrencyActSeqTime(0), 0);
  assert.ok(Math.abs(concurrencyActSeqTime(6.2) - 5.4) < 1e-9);
  assert.ok(Math.abs(concurrencyActSeqTime(7.8) - 6.2) < 1e-9);
  assert.equal(concurrencyActSeqTime(ACT_CONCURRENCY_SECONDS), 6.2);
  let prev = -1;
  for (let l = 0; l <= ACT_CONCURRENCY_SECONDS; l += 0.05) {
    const v = concurrencyActSeqTime(l);
    assert.ok(v >= prev - 1e-9);
    prev = v;
  }
});

test('session act plays the study near natural speed and holds the handoff', () => {
  const act = ACTS[1];
  assert.ok(SESSION_LEAD > 0 && SESSION_LEAD < 1);
  assert.ok(SESSION_PLAY > 7 && SESSION_PLAY < 9.5);
  assert.ok(SESSION_LEAD + SESSION_PLAY < act.end - act.start);
});

test('act ranges follow the approved narration anchors', () => {
  const production = JSON.parse(readFileSync(new URL('../production.json', import.meta.url)));
  assert.deepEqual(ACTS.map(a => [a.start, a.end]), production.storyBudget.map(b => b.range));
});
