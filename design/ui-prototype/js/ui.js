(function () {
  'use strict';

  var DD = window.DD;
  var U = DD.utils;

  function icon(name, className) {
    return '<svg class="icon ' + (className || '') + '" aria-hidden="true"><use href="#i-' + name + '"></use></svg>';
  }

  function brandMark(className) {
    return '<svg class="' + (className || '') + '" aria-hidden="true"><use href="#i-brand"></use></svg>';
  }

  function button(options) {
    var opts = options || {};
    var classes = ['btn'];
    if (opts.variant) classes.push('btn--' + opts.variant);
    if (opts.size) classes.push('btn--' + opts.size);
    if (opts.iconOnly) classes.push('btn--icon');
    if (opts.block) classes.push('btn--block');
    if (opts.className) classes.push(opts.className);
    var attrs = [];
    if (opts.action) attrs.push('data-action="' + U.esc(opts.action) + '"');
    if (opts.id) attrs.push('id="' + U.esc(opts.id) + '"');
    if (opts.title) attrs.push('title="' + U.esc(opts.title) + '"');
    if (opts.ariaLabel) attrs.push('aria-label="' + U.esc(opts.ariaLabel) + '"');
    if (opts.disabled) attrs.push('disabled');
    if (opts.attrs) attrs.push(opts.attrs);
    var content = (opts.icon ? icon(opts.icon, opts.size === 'sm' ? 'icon--sm' : '') : '') +
      (opts.label && !opts.iconOnly ? '<span>' + U.esc(opts.label) + '</span>' : '');
    if (opts.iconOnly && !opts.ariaLabel && opts.title) attrs.push('aria-label="' + U.esc(opts.title) + '"');
    return '<button class="' + classes.join(' ') + '" type="button" ' + attrs.join(' ') + '>' + content + '</button>';
  }

  function viewHead(options) {
    var opts = options || {};
    return '<header class="view-head">' +
      '<div class="view-head__main">' +
        '<div class="eyebrow"><span class="eyebrow__num">' + U.esc(opts.num) + '</span><span>' + U.esc(opts.english) + '</span><span class="eyebrow__rule"></span></div>' +
        '<div class="view-head__title-row"><h1 class="view-title" id="view-title" tabindex="-1">' + U.esc(opts.title) + '</h1>' + (opts.badge || '') + '</div>' +
        '<p class="view-sub">' + U.esc(opts.subtitle) + '</p>' +
      '</div>' +
      '<div class="view-head__actions">' + (opts.actions || '') + '</div>' +
    '</header>';
  }

  function chip(label, variant, attrs) {
    return '<span class="chip' + (variant ? ' chip--' + variant : '') + '"' + (attrs ? ' ' + attrs : '') + '>' + label + '</span>';
  }

  function methodBadge(method) {
    return '<span class="method method--' + U.methodClass(method) + '">' + U.esc(method || '—') + '</span>';
  }

  function statusBadge(code, muted) {
    var cls = U.statusClass(code);
    var text;
    if (!code) text = '…';
    else text = String(code);
    return '<span class="status status--' + cls + (muted ? ' muted' : '') + '"><span class="dot"></span>' + text + '</span>';
  }

  function switchControl(options) {
    var opts = options || {};
    var attrs = [];
    if (opts.action) attrs.push('data-action="' + U.esc(opts.action) + '"');
    if (opts.field) attrs.push('data-setting="' + U.esc(opts.field) + '"');
    if (opts.id || opts.field) attrs.push('id="' + U.esc(opts.id || ('setting-' + opts.field.replace(/\./g, '-'))) + '"');
    if (opts.name || opts.field) attrs.push('name="' + U.esc(opts.name || opts.field) + '"');
    if (opts.ariaLabel || opts.label || opts.field) attrs.push('aria-label="' + U.esc(opts.ariaLabel || opts.label || opts.field) + '"');
    if (opts.disabled) attrs.push('disabled');
    return '<label class="switch' + (opts.ice ? ' switch--ice' : '') + '">' +
      '<input type="checkbox" ' + (opts.checked ? 'checked' : '') + ' ' + attrs.join(' ') + '>' +
      '<span class="switch__track"></span>' +
      (opts.label ? '<span class="switch__label">' + U.esc(opts.label) + '</span>' : '') +
    '</label>';
  }

  function segmented(options) {
    var opts = options || {};
    var items = (opts.items || []).map(function (item) {
      var active = String(item.value) === String(opts.value);
      return '<button type="button" class="seg__btn' + (active ? ' is-active' : '') + '" ' +
        'data-action="' + U.esc(opts.action) + '" data-value="' + U.esc(item.value) + '" ' +
        'aria-pressed="' + active + '">' + U.esc(item.label) + '</button>';
    }).join('');
    return '<div class="seg' + (opts.ice ? ' seg--ice' : '') + '" role="group" aria-label="' + U.esc(opts.ariaLabel || '选项') + '">' + items + '</div>';
  }

  function empty(options) {
    var opts = options || {};
    return '<div class="empty' + (opts.compact ? ' empty--compact' : '') + '">' +
      '<div class="empty__icon">' + icon(opts.icon || 'bell', opts.compact ? 'icon--lg' : 'icon--2xl') + '</div>' +
      '<div class="empty__title">' + U.esc(opts.title || '暂无数据') + '</div>' +
      (opts.text ? '<p class="empty__text">' + U.esc(opts.text) + '</p>' : '') +
      (opts.actions ? '<div class="empty__actions">' + opts.actions + '</div>' : '') +
    '</div>';
  }

  function headerKv(headers) {
    if (!headers || !headers.length) {
      return '<div class="body-notice"><strong>没有 Header</strong><span>此消息未携带可显示的头字段。</span></div>';
    }
    return '<div class="kv">' + headers.map(function (header) {
      var name = header.name || header.key || '';
      var value = header.value == null ? '' : header.value;
      return '<div class="kv__k">' + U.esc(name) + '</div><div class="kv__v">' + U.esc(value) + '</div>';
    }).join('') + '</div>';
  }

  function codeBody(options) {
    var opts = options || {};
    if (opts.binary) {
      return '<div class="body-notice">' + icon('file', 'icon--xl') + '<strong>二进制正文</strong><span>原型仅展示大小 ' + U.esc(U.fmtBytes(opts.size || 0)) + '，不在浏览器内渲染图片或字体。</span></div>';
    }
    if (!opts.body) {
      return '<div class="body-notice">' + icon('file', 'icon--xl') + '<strong>' + U.esc(opts.emptyTitle || '正文为空') + '</strong><span>' + U.esc(opts.emptyText || '此消息没有可显示的正文。') + '</span></div>';
    }
    if (opts.mode === 'hex') {
      return '<div class="code-view code-view--nowrap">' + U.hexDump(opts.body, 2048) + '</div>';
    }
    var code = U.renderCode(opts.body, {
      mode: opts.mode === 'pretty' ? 'pretty' : 'raw',
      contentType: opts.contentType
    });
    return '<div class="code-view' + (opts.mode === 'raw' ? ' code-view--nowrap' : '') + '">' + code + '</div>';
  }

  function diffView(before, after) {
    var beforeText = U.prettyJson(String(before == null ? '' : before));
    var afterText = U.prettyJson(String(after == null ? '' : after));
    var result = U.lineDiff(beforeText, afterText);
    if (!result.added && !result.removed) {
      return '<div class="empty empty--compact">' +
        '<div class="empty__icon">' + icon('check', 'icon--lg') + '</div>' +
        '<div class="empty__title">两次响应一致</div>' +
        '<p class="empty__text">当前响应与基线没有可显示的差异。</p>' +
      '</div>';
    }
    var rows = result.rows.map(function (row) {
      var sign = row.type === 'add' ? '+' : row.type === 'remove' ? '−' : ' ';
      var lineNo = row.type === 'add' ? row.bLine : (row.aLine || '');
      return '<div class="diff-line diff-line--' + row.type + '">' +
        '<span class="diff-line__num">' + lineNo + '</span>' +
        '<span class="diff-line__sign">' + sign + '</span>' +
        '<span class="diff-line__text">' + U.esc(row.text) + '</span>' +
      '</div>';
    }).join('');
    return '<div class="diff-stats">' +
      '<span class="diff-stat--add">+' + result.added + ' 行</span>' +
      '<span class="diff-stat--remove">−' + result.removed + ' 行</span>' +
      '<span>统一视图</span>' +
      '<span class="spacer"></span>' +
      '<span>最多对比 300 行</span>' +
    '</div><div class="diff-view">' + rows + '</div>';
  }

  var toastTimers = [];

  function dismissToast(element) {
    if (!element || element.classList.contains('is-leaving')) return;
    element.classList.add('is-leaving');
    setTimeout(function () { element.remove(); }, 220);
  }

  function toast(type, title, message) {
    var root = document.getElementById('toast-root');
    if (!root) return;
    var iconName = type === 'success' ? 'check-circle' : type === 'error' ? 'alert-circle' : type === 'warn' ? 'alert' : 'info';
    var el = document.createElement('div');
    el.className = 'toast toast--' + (type || 'info');
    el.innerHTML =
      '<span class="toast__icon">' + icon(iconName, 'icon--sm') + '</span>' +
      '<div class="toast__main">' +
        '<div class="toast__title">' + U.esc(title) + '</div>' +
        (message ? '<div class="toast__msg">' + U.esc(message) + '</div>' : '') +
      '</div>' +
      '<button type="button" class="toast__close" data-action="toast.close" aria-label="关闭通知">' + icon('close', 'icon--xs') + '</button>';
    root.appendChild(el);
    var timer = setTimeout(function () { dismissToast(el); }, 3800);
    toastTimers.push(timer);
    el.addEventListener('mouseenter', function () { clearTimeout(timer); });
    el.addEventListener('mouseleave', function () {
      timer = setTimeout(function () { dismissToast(el); }, 1400);
      toastTimers.push(timer);
    });
  }

  function protoNote(text) {
    return '<p class="proto-note">' + icon('info', 'icon--xs') + '<span>' + U.esc(text) + '</span></p>';
  }

  DD.ui = {
    icon: icon,
    brandMark: brandMark,
    button: button,
    viewHead: viewHead,
    chip: chip,
    methodBadge: methodBadge,
    statusBadge: statusBadge,
    switchControl: switchControl,
    segmented: segmented,
    empty: empty,
    headerKv: headerKv,
    codeBody: codeBody,
    diffView: diffView,
    toast: toast,
    dismissToast: dismissToast,
    protoNote: protoNote
  };
})();
