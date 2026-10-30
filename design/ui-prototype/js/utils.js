(function () {
  'use strict';

  var DD = window.DD = window.DD || {};

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function clone(value) {
    return value == null ? value : JSON.parse(JSON.stringify(value));
  }

  function uid(prefix) {
    return (prefix || 'id') + '_' + Math.random().toString(36).slice(2, 8);
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function pad2(value) {
    return String(value).padStart(2, '0');
  }

  function pad3(value) {
    return String(value).padStart(3, '0');
  }

  function fmtBytes(bytes) {
    var n = Number(bytes) || 0;
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) {
      var kb = n / 1024;
      return (kb < 10 ? kb.toFixed(1) : Math.round(kb)) + ' KB';
    }
    return (n / 1024 / 1024).toFixed(1) + ' MB';
  }

  function fmtMs(ms) {
    var n = Number(ms) || 0;
    if (n <= 0) return '—';
    if (n < 1) return '<1 ms';
    return Math.round(n) + ' ms';
  }

  function fmtCount(n) {
    return (Number(n) || 0).toLocaleString('en-US');
  }

  function toDate(value) {
    if (value instanceof Date) return value;
    if (typeof value === 'number') return new Date(value);
    var d = new Date(value);
    return isNaN(d.getTime()) ? new Date() : d;
  }

  function fmtClock(value) {
    var d = toDate(value);
    return pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds());
  }

  function fmtDateTime(value) {
    var d = toDate(value);
    var now = new Date();
    var sameDay = d.toDateString() === now.toDateString();
    if (sameDay) return fmtClock(d);
    return pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  function fmtRelative(value) {
    var diff = Math.max(0, Date.now() - toDate(value).getTime());
    var sec = Math.round(diff / 1000);
    if (sec < 3) return '刚刚';
    if (sec < 60) return sec + 's 前';
    var min = Math.floor(sec / 60);
    if (min < 60) return min + 'm 前';
    return Math.floor(min / 60) + 'h 前';
  }

  function statusClass(code) {
    var n = Number(code) || 0;
    if (!n) return 'pending';
    if (n < 200) return '1xx';
    if (n < 300) return '2xx';
    if (n < 400) return '3xx';
    if (n < 500) return '4xx';
    return '5xx';
  }

  function statusText(code) {
    var map = {
      200: 'OK', 201: 'Created', 202: 'Accepted', 204: 'No Content',
      301: 'Moved Permanently', 302: 'Found', 304: 'Not Modified',
      400: 'Bad Request', 401: 'Unauthorized', 403: 'Forbidden', 404: 'Not Found',
      405: 'Method Not Allowed', 429: 'Too Many Requests',
      500: 'Internal Server Error', 502: 'Bad Gateway', 503: 'Service Unavailable', 504: 'Gateway Timeout'
    };
    return map[Number(code)] || '';
  }

  function methodClass(method) {
    var m = String(method || '').toLowerCase();
    return ['get', 'post', 'put', 'patch', 'delete', 'options', 'head'].indexOf(m) >= 0 ? m : 'options';
  }

  function typeLabel(type) {
    var map = {
      json: 'JSON', html: 'HTML', css: 'CSS', js: 'JS', svg: 'SVG',
      text: 'TEXT', png: 'PNG', font: 'FONT', bin: 'BIN', none: '—'
    };
    return map[type] || String(type || '—').toUpperCase();
  }

  function contentTypeByType(type) {
    var map = {
      json: 'application/json; charset=utf-8',
      html: 'text/html; charset=utf-8',
      css: 'text/css; charset=utf-8',
      js: 'application/javascript; charset=utf-8',
      svg: 'image/svg+xml',
      text: 'text/plain; charset=utf-8',
      png: 'image/png',
      font: 'font/woff2',
      bin: 'application/octet-stream'
    };
    return map[type] || 'application/octet-stream';
  }

  function isJsonContent(contentType, body) {
    if (/json/i.test(contentType || '')) return true;
    var text = String(body || '').trim();
    return /^[\[{]/.test(text);
  }

  function safeJsonParse(text) {
    try { return JSON.parse(text); } catch (error) { return null; }
  }

  function prettyJson(text) {
    var parsed = safeJsonParse(text);
    return parsed == null ? String(text == null ? '' : text) : JSON.stringify(parsed, null, 2);
  }

  function highlightJsonLine(line) {
    var tokenRe = /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false|null)\b|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g;
    var out = '';
    var last = 0;
    var match;
    while ((match = tokenRe.exec(line))) {
      out += esc(line.slice(last, match.index));
      if (match[1]) {
        var cls = match[2] ? 'tok-key' : 'tok-string';
        out += '<span class="' + cls + '">' + esc(match[1]) + '</span>';
        if (match[2]) out += esc(match[2]);
      } else if (match[3]) {
        out += '<span class="tok-' + (match[3] === 'null' ? 'null' : 'bool') + '">' + esc(match[3]) + '</span>';
      } else {
        out += '<span class="tok-number">' + esc(match[4]) + '</span>';
      }
      last = tokenRe.lastIndex;
    }
    out += esc(line.slice(last));
    return out;
  }

  function renderCode(text, options) {
    var opts = options || {};
    var raw = opts.mode === 'pretty' ? prettyJson(text) : String(text == null ? '' : text);
    var lines = raw.split('\n');
    if (opts.maxLines && lines.length > opts.maxLines) lines = lines.slice(0, opts.maxLines);
    var useJson = opts.json !== false && isJsonContent(opts.contentType, raw);
    return lines.map(function (line, index) {
      var content = useJson ? highlightJsonLine(line) : esc(line);
      if (!content) content = ' ';
      return '<div class="code-line"><span class="ln">' + (index + 1) + '</span><span class="lc">' + content + '</span></div>';
    }).join('');
  }

  function hexDump(text, maxBytes) {
    var limit = maxBytes || 2048;
    var bytes;
    try {
      bytes = Array.prototype.slice.call(new TextEncoder().encode(String(text == null ? '' : text)));
    } catch (error) {
      bytes = Array.prototype.slice.call(String(text || '').split('').map(function (ch) { return ch.charCodeAt(0) & 255; }));
    }
    var clipped = bytes.length > limit;
    bytes = bytes.slice(0, limit);
    var rows = [];
    for (var offset = 0; offset < bytes.length; offset += 16) {
      var chunk = bytes.slice(offset, offset + 16);
      var hex = chunk.map(function (b) { return ('0' + b.toString(16)).slice(-2); }).join(' ');
      var ascii = chunk.map(function (b) { return b >= 32 && b <= 126 ? String.fromCharCode(b) : '.'; }).join('');
      rows.push('<div class="code-line"><span class="ln hex-offset">' + ('0000000' + offset.toString(16)).slice(-8) + '</span><span class="lc"><span class="hex-bytes">' + hex + '</span>  <span class="hex-ascii">' + esc(ascii) + '</span></span></div>');
    }
    if (clipped) {
      rows.push('<div class="code-line"><span class="ln">…</span><span class="lc dim">已截断显示前 ' + fmtBytes(limit) + '</span></div>');
    }
    return rows.join('') || '<div class="body-notice"><strong>正文为空</strong><span>此消息没有可显示的字节。</span></div>';
  }

  function lineDiff(before, after) {
    var A = String(before == null ? '' : before).split('\n').slice(0, 300);
    var B = String(after == null ? '' : after).split('\n').slice(0, 300);
    var dp = [];
    for (var i = 0; i <= A.length; i++) dp.push(new Uint16Array(B.length + 1));
    for (i = A.length - 1; i >= 0; i--) {
      for (var j = B.length - 1; j >= 0; j--) {
        dp[i][j] = A[i] === B[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
    var rows = [];
    var added = 0;
    var removed = 0;
    i = 0;
    j = 0;
    var aLine = 1;
    var bLine = 1;
    while (i < A.length && j < B.length) {
      if (A[i] === B[j]) {
        rows.push({ type: 'same', text: A[i], aLine: aLine++, bLine: bLine++ });
        i++;
        j++;
      } else if (dp[i + 1][j] >= dp[i][j + 1]) {
        rows.push({ type: 'remove', text: A[i], aLine: aLine++, bLine: '' });
        removed++;
        i++;
      } else {
        rows.push({ type: 'add', text: B[j], aLine: '', bLine: bLine++ });
        added++;
        j++;
      }
    }
    while (i < A.length) {
      rows.push({ type: 'remove', text: A[i++], aLine: aLine++, bLine: '' });
      removed++;
    }
    while (j < B.length) {
      rows.push({ type: 'add', text: B[j++], aLine: '', bLine: bLine++ });
      added++;
    }
    return { rows: rows, added: added, removed: removed };
  }

  function wildcardMatch(pattern, value) {
    if (!pattern) return true;
    var source = String(pattern)
      .replace(/[.+^${}()|[\]\\]/g, '\\$&')
      .replace(/\*/g, '.*')
      .replace(/\?/g, '.');
    try {
      return new RegExp('^' + source + '$', 'i').test(String(value || ''));
    } catch (error) {
      return String(value || '').indexOf(pattern) >= 0;
    }
  }

  function requestToCurl(item) {
    if (!item) return '';
    var headers = item.requestHeaders || item.headers || [];
    var lines = ["curl -X " + (item.method || 'GET') + " '" + (item.url || '') + "'"];
    headers.forEach(function (header) {
      if (/^(content-length|host)$/i.test(header.name)) return;
      lines.push("  -H '" + header.name + ': ' + String(header.value).replace(/'/g, "'\\''") + "'");
    });
    if (item.requestBody) {
      lines.push("  --data-raw '" + String(item.requestBody).replace(/'/g, "'\\''") + "'");
    }
    return lines.join(' \\\n');
  }

  function copyText(text) {
    return new Promise(function (resolve) {
      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(text).then(function () { resolve(true); }).catch(function () { resolve(fallbackCopy(text)); });
      } else {
        resolve(fallbackCopy(text));
      }
    });
  }

  function fallbackCopy(text) {
    try {
      var area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.top = '-1000px';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      var ok = document.execCommand('copy');
      document.body.removeChild(area);
      return ok;
    } catch (error) {
      return false;
    }
  }

  function byteLength(text) {
    try {
      return new TextEncoder().encode(String(text == null ? '' : text)).length;
    } catch (error) {
      return String(text == null ? '' : text).length;
    }
  }

  function debounce(fn, wait) {
    var timer = null;
    return function () {
      var args = arguments;
      var self = this;
      clearTimeout(timer);
      timer = setTimeout(function () { fn.apply(self, args); }, wait);
    };
  }

  var bus = new EventTarget();

  DD.utils = {
    esc: esc,
    clone: clone,
    uid: uid,
    clamp: clamp,
    pad2: pad2,
    pad3: pad3,
    fmtBytes: fmtBytes,
    fmtMs: fmtMs,
    fmtCount: fmtCount,
    fmtClock: fmtClock,
    fmtDateTime: fmtDateTime,
    fmtRelative: fmtRelative,
    statusClass: statusClass,
    statusText: statusText,
    methodClass: methodClass,
    typeLabel: typeLabel,
    contentTypeByType: contentTypeByType,
    isJsonContent: isJsonContent,
    safeJsonParse: safeJsonParse,
    prettyJson: prettyJson,
    renderCode: renderCode,
    hexDump: hexDump,
    lineDiff: lineDiff,
    wildcardMatch: wildcardMatch,
    requestToCurl: requestToCurl,
    copyText: copyText,
    byteLength: byteLength,
    debounce: debounce,
    toDate: toDate
  };

  DD.bus = bus;
  DD.emit = function (scope, detail) {
    bus.dispatchEvent(new CustomEvent('change', { detail: Object.assign({ scope: scope }, detail || {}) }));
  };
  DD.on = function (handler) {
    bus.addEventListener('change', function (event) { handler(event.detail); });
  };
})();
