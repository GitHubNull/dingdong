import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { VO } from '../copy.js';
import { connectionAt, CONNECTION_EVENTS } from '../ui/connectionSequence.js';
import { sessionAt } from '../ui/sessionSequence.js';
import { authzAt } from '../ui/authzSequence.js';
import { concurrencyAt } from '../ui/concurrencySequence.js';

const states = { connectionAt, sessionAt, authzAt, concurrencyAt };
const times = Array.from({ length: 241 }, (_, i) => (i * 53 % 241) / 30);
for (const [name, stateAt] of Object.entries(states)) {
  test(`${name}: repeat, backward and arbitrary seeks are deterministic`, () => {
    const expected = times.map(t => stateAt(t));
    [...times].reverse().forEach(t => stateAt(t));
    assert.deepEqual(times.map(t => stateAt(t)), expected);
    assert.deepEqual(stateAt(-1), stateAt(0));
    assert.deepEqual(stateAt(12), stateAt(8));
  });
}

test('QR generation precedes scan; CA check and explicit VPN approval precede traffic', () => {
  for (const time of times) {
    const s = connectionAt(time);
    if (s.generated) assert.ok(s.open);
    if (s.scanned) assert.ok(s.generated);
    if (s.checked) assert.ok(s.scanned);
    if (s.permission) { assert.ok(s.checked); assert.equal(s.approved, false); }
    if (s.approved) assert.ok(s.checked);
    if (s.connected) assert.ok(s.approved);
    if (s.sent) assert.ok(s.app && s.connected);
    if (s.captured) assert.ok(s.sent);
    if (s.response) assert.ok(s.captured);
    if (s.delivered) assert.equal(s.response.status, 200);
  }
  for (const flag of ['open', 'generated', 'scanned', 'checked', 'approved', 'connected', 'app']) {
    const at = CONNECTION_EVENTS[flag];
    assert.equal(connectionAt(at + 0.01, at - 0.01)[flag], false);
    assert.equal(connectionAt(at - 0.01, at)[flag], true);
  }
});

test('sessions preserve one active role and apply its fields to the outgoing preview', () => {
  for (const t of times) {
    const s = sessionAt(t);
    assert.equal(s.sessions.filter(row => row.active).length, 1);
    assert.equal(s.requestUrl, 'GET /api/orders/42');
    assert.deepEqual(s.channels, { replay: true, intruder: true, proxy: false });
    assert.match(s.requestAuth, /^【(管理|普通)会话占位】$/);
    if (s.handedToAuthz) assert.ok(s.sentToAuthz && s.replaced);
  }
  assert.equal(sessionAt(1.5).activeRole, 'user');
  assert.equal(sessionAt(1.5).requestRole, 'admin');
  assert.equal(sessionAt(2.1).requestRole, 'user');
  assert.equal(sessionAt(4.5).requestRole, 'admin');
  assert.equal(sessionAt(2.06, 2.04).requestRole, 'admin');
  assert.equal(sessionAt(6.91, 6.89).handedToAuthz, false);
});

test('authorization gets baseline first, removes anonymous auth and judges only received responses', () => {
  for (const t of times) {
    const s = authzAt(t);
    assert.deepEqual(s.reusedSessions, ['admin', 'user']);
    assert.ok(s.includeAnonymous);
    for (const r of s.results) {
      if (r.sent && !r.baseline) assert.ok(s.baselineReceived);
      if (r.returned) assert.ok(r.sent);
      if (r.verdict) assert.ok(r.returned);
      if (r.similarity !== null) assert.ok(r.returned && s.baselineReceived);
      if (r.needsReview) { assert.ok(r.ruleMatched); assert.equal(r.verdict, '疑似越权'); }
      if (r.role === 'anonymous') {
        assert.equal(r.baselineSelectable, false);
        if (r.sent) { assert.equal(r.requestAuth, null); assert.ok(r.authRemoved); }
      }
    }
  }
  assert.equal(authzAt(4.5).results[1].status, 200);
  assert.equal(authzAt(4.5).results[1].verdict, null);
  assert.equal(authzAt(5.21, 5.19).results[1].verdict, null);
  assert.equal(authzAt(5.46, 5.44).results[2].verdict, null);
});

test('concurrency sends six copies together, fills rows on return, marks then opens detail', () => {
  for (const t of times) {
    const s = concurrencyAt(t);
    assert.equal(s.results.length, 6);
    assert.equal(new Set(s.results.map(r => r.businessId)).size, 1);
    assert.equal(new Set(s.results.map(r => r.events.send)).size, 1);
    assert.equal(s.received, s.results.filter(r => r.returned).length);
    for (const r of s.results) {
      if (r.returned) assert.ok(r.sent && r.serverReplied);
      else assert.equal(r.status, null);
      if (r.marked) assert.ok(r.returned && r.status === 200);
    }
    if (s.detailOpen) { assert.equal(s.received, 6); assert.equal(s.marked, 2); }
  }
  assert.equal(concurrencyAt(3.99).received, 0);
  assert.equal(concurrencyAt(5.41).received, 6);
  assert.equal(concurrencyAt(5.96, 5.94).marked, 0);
  assert.equal(concurrencyAt(6.86, 6.84).detailOpen, false);
});

test('LibTV voice receipt matches the approved script and delivered audio bytes', () => {
  const root = new URL('../', import.meta.url);
  const receipt = JSON.parse(readFileSync(new URL('audio/libtv-voice-review.json', root)));
  const sha = data => createHash('sha256').update(data).digest('hex');
  assert.equal(receipt.provenance, 'agent-drafted-user-approved');
  assert.equal(receipt.fullTextSha256, sha(VO.join('\n')));
  assert.equal(receipt.outputs.length, 1);
  const output = receipt.outputs[0];
  assert.equal(sha(readFileSync(new URL(output.file, root))), output.sha256);
  assert.equal(output.submittedTextMatchesApproved, true);
  assert.equal(output.spokenTextVerified, false);
  assert.equal(output.alignment, 'unresolved');
  assert.equal(output.sourceText, VO.join('\n'));
  assert.equal(output.sourceTextSha256, sha(VO.join('\n')));
  const spaced = receipt.spacedPreview;
  assert.equal(sha(readFileSync(new URL(spaced.file, root))), spaced.sha256);
  assert.ok(spaced.durationSeconds > output.durationSeconds);
  for (const retired of receipt.retiredOutputs) {
    assert.equal(typeof retired.file, 'string');
    assert.equal(retired.status, 'retired');
  }
  assert.equal(receipt.listeningApproved, true);
  assert.equal(receipt.mp4ExportApproved, false);
});

test('new story budget prioritizes sessions, authorization and concurrency without approving export', () => {
  const production = JSON.parse(readFileSync(new URL('../production.json', import.meta.url)));
  const ranges = production.storyBudget.map(item => item.range);
  assert.deepEqual(ranges, [[0, 14.72], [14.72, 24.59], [24.59, 59.74], [59.74, 73.19], [73.19, 90]]);
  assert.equal(production.approvals.visualDirection, true);
  assert.equal(production.approvals.voiceListening, true);
  assert.equal(production.approvals.soundMix, true);
  assert.equal(production.approvals.draftAccepted, true);
  assert.equal(production.narration.engine, 'LibTV');
  assert.equal(production.narration.approvedSeconds, 86.254);
  assert.equal(production.narration.previous.status, 'rejected-by-user');
  assert.equal(production.approvals.mp4Export, true);
  assert.equal(production.current.fullFilmImplemented, true);
});
