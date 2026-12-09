import { clamp, progress } from './primitives.js';

export const EVENTS = Object.freeze({
  browser: { send: 0.45, capture: 0.95, inspect: 1.2, forward: 1.7, upstream: 1.95, reply: 2.1, response: 2.3, delivered: 2.85 },
  mobile: { send: 5.25, capture: 5.75, inspect: 6, forward: 6.35, upstream: 6.6, reply: 6.8, response: 7, delivered: 7.65 },
});

function requestAt(source, t, discrete) {
  const e = EVENTS[source];
  const captured = discrete >= e.capture, forwarded = discrete >= e.forward;
  const response = discrete >= e.response ? { status: 200, body: '{"id":"DEMO-001","ok":true}' } : null;
  return {
    id: source === 'browser' ? '008' : '009', source, method: 'GET',
    path: source === 'browser' ? '/api/web' : '/api/app', events: e,
    sent: discrete >= e.send, captured, forwarded,
    upstreamReached: discrete >= e.upstream, serverReplied: discrete >= e.reply,
    inspected: discrete >= e.inspect,
    travel: progress(t, e.send, e.capture - e.send), arrival: progress(t, e.capture, 0.2),
    response, delivered: discrete >= e.delivered,
    status: response ? '200 OK' : forwarded ? '等待响应' : captured ? '待放行' : '等待请求',
  };
}

export function stateAt(time, frameTime = time) {
  const t = clamp(time, 0, 8), discrete = clamp(frameTime, 0, 8);
  const browser = requestAt('browser', t, discrete), mobile = requestAt('mobile', t, discrete);
  const selected = discrete >= EVENTS.mobile.capture ? mobile : browser;
  const phase = discrete < 0.45 ? 'browser-click' : discrete < 0.95 ? 'browser-transit'
    : discrete < 1.7 ? 'browser-inspect' : discrete < 2.3 ? 'browser-forward'
      : discrete < 3.1 ? 'browser-response' : discrete < 4.6 ? 'handoff'
        : discrete < 5.25 ? 'mobile-tap' : discrete < 5.75 ? 'mobile-transit'
          : discrete < 6.35 ? 'mobile-inspect' : discrete < 7 ? 'mobile-forward' : 'mobile-response';
  return {
    t, browser, mobile, selected, phase,
    requestId: selected.id, path: selected.path, method: selected.method,
    browserSent: browser.sent, browserClick: progress(t, 0.18, 0.27),
    exit: progress(t, 3.1, 0.95), entrance: progress(t, 3.45, 0.95),
    browserOpacity: 1 - progress(t, 3.4, 0.55), mobileOpacity: progress(t, 3.45, 0.45),
    appReveal: progress(t, 4.55, 0.5),
    mobileTap: progress(t, 5.02, 0.1) * (1 - progress(t, 5.18, 0.16)),
    hasRequest: browser.captured, hasDetail: selected.inspected,
    detail: progress(t, selected.events.inspect, 0.22),
    field: progress(t, selected.events.inspect + 0.12, 0.25),
    response: selected.response,
    paired: discrete >= 4.05,
    camera: progress(t, 0.6, 0.55) * (1 - progress(t, 2.8, 0.35)),
  };
}
