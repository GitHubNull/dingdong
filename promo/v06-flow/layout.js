import { lerp, progress } from './primitives.js';

export function layout(W, H) {
  const portrait = H > W;
  if (portrait) return {
    portrait, title: { x: 64, y: 373, size: 76 }, subtitle: { x: 68, y: 433, size: 32 },
    browser: { x: 64, y: 515, w: 760, h: 407 },
    browserExit: { x: 350, y: 795, w: 180, h: 97 },
    phone: { x: 86, y: 487, w: 275, h: 550 },
    phoneEntry: { x: 365, y: 763, w: 70, h: 140 },
    desktop: { x: 64, y: 1110, w: 952, h: 510 },
    browserRoute: [[824, 740], [1016, 740], [1016, 985], [864, 1110]],
    mobileRoute: [[361, 971], [470, 1030], [630, 1045], [710, 1110]],
    browserLabel: { x: 64, y: 983 }, mobileLabel: { x: 421, y: 562 },
    server: { x: 826, y: 994, w: 182, h: 67 },
    serverRoute: [[995, 1180], [1040, 1180], [1040, 1024], [1006, 1024]],
    minY: 230, maxY: H - 230,
  };
  return {
    portrait, title: { x: 82, y: 216, size: 86 }, subtitle: { x: 87, y: 275, size: 31 },
    browser: { x: 82, y: 386, w: 585, h: 314 },
    browserExit: { x: 343, y: 604, w: 138, h: 74 },
    phone: { x: 110, y: 332, w: 303, h: 606 },
    phoneEntry: { x: 372, y: 585, w: 74, h: 148 },
    desktop: { x: 860, y: 320, w: 978, h: 610 },
    browserRoute: [[667, 560], [740, 560], [734, 600], [860, 600]],
    mobileRoute: [[413, 865], [537, 920], [720, 920], [860, 684]],
    browserLabel: { x: 87, y: 760 }, mobileLabel: { x: 467, y: 409 },
    server: { x: 1610, y: 948, w: 222, h: 57 },
    serverRoute: [[1520, 928], [1520, 978], [1545, 978], [1610, 978]],
    minY: 55, maxY: H - 45,
  };
}

function mixRect(from, to, p) {
  return Object.fromEntries(['x', 'y', 'w', 'h'].map(key => [key, lerp(from[key], to[key], p)]));
}

export function layoutAt(W, H, state) {
  const base = layout(W, H);
  const settle = 0.027 * Math.sin(Math.PI * progress(state.t, 4.1, 0.3));
  const browser = mixRect(base.browser, base.browserExit, state.exit);
  const phone = mixRect(base.phoneEntry, base.phone, state.entrance + settle);
  const start = [browser.x + browser.w, browser.y + browser.h * 0.554];
  return {
    ...base, browser, phone,
    browserRoute: [start, ...base.browserRoute.slice(1)],
    mobileRoute: [[phone.x + phone.w, phone.y + phone.h * 0.88], ...base.mobileRoute.slice(1)],
  };
}
