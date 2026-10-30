(function () {
  'use strict';

  var DD = window.DD;
  var U = DD.utils;
  var UI = DD.ui;
  var A = DD.actions;
  var S = DD.selectors;

  var ROUTES = ['capture', 'intercept', 'repeater', 'certificates', 'settings'];
  var TITLES = { capture: '实时流量', intercept: '拦截队列', repeater: '重放器', certificates: '证书', settings: '设置' };
  var app;
  var viewRoot;
  var overlayRoot;
  var liveTimer = null;
  var completeTimer = null;
  var clockTimer = null;
  var countdownTimer = null;
  var scheduled = [];
  var confirmOptions = null;
  var confirmCallback = null;
  var overlayFocusReturn = null;
  var lastLiveTemplate = -1;

  function later(fn, ms) {
    var id = setTimeout(function () {
      scheduled = scheduled.filter(function (item) { return item !== id; });
      fn();
    }, ms);
    scheduled.push(id);
    return id;
  }

  function clearScheduled() {
    scheduled.forEach(function (id) { clearTimeout(id); });
    scheduled = [];
  }

  function routeFromHash() {
    var raw = String(location.hash || '').replace(/^#\/?/, '').trim();
    return ROUTES.indexOf(raw) >= 0 ? raw : 'capture';
  }

  function syncHash(route) {
    var target = '#/' + route;
    if (location.hash === target) return;
    try {
      history.replaceState(null, '', target);
    } catch (error) {
      /* file:// environments may reject replaceState; hash navigation still works. */
    }
  }

  function focusViewTitle() {
    var title = document.getElementById('view-title');
    if (title) title.focus({ preventScroll: true });
  }

  function closeAllOverlays() {
    confirmOptions = null;
    confirmCallback = null;
    DD.state.ui.rulesOpen = false;
    DD.state.intercept.rulesDraft = null;
    DD.state.ui.shortcutsOpen = false;
    overlayFocusReturn = null;
    renderOverlays();
  }

  function applyRoute(route, focus) {
    closeAllOverlays();
    DD.state.route = route;
    syncHash(route);
    renderView();
    updateShell();
    if (route === 'intercept') DD.state.intercept.countdownStarted = true;
    if (focus) focusViewTitle();
  }

  function renderView() {
    var view = DD.views[DD.state.route];
    if (!view) return;
    viewRoot.innerHTML = view.render();
  }

  function updateShell() {
    var state = DD.state;
    var stats = S.stats();
    app.dataset.view = state.route;
    document.title = TITLES[state.route] + ' · 叮咚 Signal Desk';

    document.querySelectorAll('.rail__item[data-route]').forEach(function (link) {
      var route = link.getAttribute('data-route');
      var active = route === state.route;
      link.classList.toggle('is-active', active);
      if (active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });

    var badge = document.getElementById('rail-queue-badge');
    if (badge) {
      badge.textContent = String(state.intercept.queue.length);
      badge.hidden = state.intercept.queue.length === 0;
    }

    var endpoint = '127.0.0.1:' + state.proxy.port;
    var topEndpoint = document.getElementById('top-endpoint');
    if (topEndpoint) topEndpoint.textContent = endpoint;
    var statusEndpoint = document.getElementById('status-endpoint');
    if (statusEndpoint) statusEndpoint.textContent = endpoint;

    var tls = document.getElementById('top-tls');
    if (tls) {
      tls.textContent = state.proxy.https ? 'TLS' : 'HTTP';
      tls.classList.toggle('is-off', !state.proxy.https);
    }

    var proxyButton = document.getElementById('proxy-toggle');
    if (proxyButton) {
      proxyButton.className = state.proxy.running ? 'btn btn--secondary btn--sm' : 'btn btn--primary btn--sm';
      proxyButton.innerHTML = state.proxy.running
        ? UI.icon('stop', 'icon--sm') + '<span>停止代理</span>'
        : UI.icon('play', 'icon--sm') + '<span>启动代理</span>';
    }

    var mode = document.getElementById('status-mode');
    if (mode) {
      mode.classList.toggle('is-stopped', !state.proxy.running);
      mode.innerHTML = '<span class="lamp' + (state.proxy.running ? '' : ' lamp--off') + '" aria-hidden="true"></span><span>' + (state.proxy.running ? 'LISTENING' : 'PAUSED') + '</span>';
    }

    var ca = document.getElementById('status-ca');
    if (ca) {
      ca.textContent = state.cert.trust === 'trusted' ? '已信任' : state.cert.trust === 'installing' ? '安装中' : '未安装';
      ca.className = state.cert.trust === 'trusted' ? 'text-green' : state.cert.trust === 'installing' ? 'text-amber' : 'text-coral';
    }

    var count = document.getElementById('status-count');
    if (count) count.textContent = U.fmtCount(stats.total);
    var queue = document.getElementById('status-queue');
    if (queue) queue.textContent = String(stats.queue);

    updateSparkline();
    var clock = document.getElementById('status-clock');
    if (clock) clock.textContent = U.fmtClock(Date.now());
  }

  function updateSparkline() {
    var el = document.getElementById('throughput');
    if (!el) return;
    var now = Date.now();
    var buckets = new Array(16).fill(0);
    DD.state.capture.items.forEach(function (item) {
      var age = now - item.timestamp;
      if (age < 0 || age > 32000) return;
      var index = 15 - Math.floor(age / 2000);
      if (index >= 0 && index < 16) buckets[index]++;
    });
    var max = Math.max(1, Math.max.apply(null, buckets));
    el.innerHTML = buckets.map(function (value) {
      var height = 2 + Math.round((value / max) * 14);
      return '<span class="spark__bar" style="height:' + height + 'px;opacity:' + (value ? 1 : .22) + '"></span>';
    }).join('');
    el.classList.toggle('is-paused', !DD.state.proxy.running);
  }

  function applySettingsToDocument() {
    var state = DD.state;
    var settings = state.settings.saved;
    var root = document.documentElement;
    root.style.setProperty('--row-h', settings.ui.density === 'comfortable' ? '40px' : '36px');
    root.style.setProperty('--fs-base', settings.ui.fontSize + 'px');
    root.style.setProperty('--fs-table', Math.max(10, settings.ui.fontSize - 1) + 'px');
    root.classList.toggle('reduce-motion', !!settings.ui.reduceMotion);
    app.dataset.lineNumbers = String(!!settings.ui.lineNumbers);
    state.capture.autoFollow = settings.capture.autoFollow;
    state.proxy.https = settings.proxy.https;
  }

  function startClock() {
    updateShell();
    if (clockTimer) clearInterval(clockTimer);
    clockTimer = setInterval(function () {
      var clock = document.getElementById('status-clock');
      if (clock) clock.textContent = U.fmtClock(Date.now());
    }, 1000);
  }

  function stopLiveSimulation() {
    if (liveTimer) {
      clearTimeout(liveTimer);
      liveTimer = null;
    }
  }

  function scheduleLive() {
    stopLiveSimulation();
    if (!DD.state.proxy.running) return;
    liveTimer = setTimeout(function () {
      liveTimer = null;
      if (!DD.state.proxy.running) return;
      if (!document.hidden) {
        var templates = DD.state.liveTemplates;
        var index = 0;
        if (templates.length > 1) {
          do { index = Math.floor(Math.random() * templates.length); } while (index === lastLiveTemplate);
        }
        lastLiveTemplate = index;
        var item = A.addLiveItem(U.clone(templates[index]));
        var delay = 280 + Math.floor(Math.random() * 640);
        if (completeTimer) clearTimeout(completeTimer);
        completeTimer = setTimeout(function () {
          completeTimer = null;
          A.completeLiveItem(item.id);
        }, delay);
      }
      scheduleLive();
    }, 2600 + Math.floor(Math.random() * 2400));
  }

  function resetDemo() {
    clearScheduled();
    stopLiveSimulation();
    if (completeTimer) {
      clearTimeout(completeTimer);
      completeTimer = null;
    }
    A.resetAll();
  }

  function startCountdown() {
    if (countdownTimer) clearInterval(countdownTimer);
    countdownTimer = setInterval(function () {
      var state = DD.state;
      if (state.route !== 'intercept' || document.hidden || !state.proxy.running || !state.intercept.enabled) return;
      if (!state.intercept.queue.length) return;
      state.intercept.countdownStarted = true;
      var expired = A.tickQueue(1000);
      DD.views.intercept.patchCountdowns();
      expired.forEach(function (item) {
        UI.toast('warn', '拦截超时自动转发', item.method + ' ' + item.path);
      });
    }, 1000);
  }

  function copyAndToast(text, successTitle) {
    U.copyText(String(text == null ? '' : text)).then(function (ok) {
      if (ok) UI.toast('success', successTitle || '已复制');
      else UI.toast('error', '复制失败', '浏览器阻止了剪贴板访问，请手动选择复制。');
    });
  }

  function sendToRepeater(ids) {
    if (!ids || (Array.isArray(ids) && !ids.length)) {
      UI.toast('warn', '没有可发送的请求', '请先选择一条已完成的请求。');
      return;
    }
    var result = A.sendToRepeater(ids);
    if (!result.added && result.selected) {
      UI.toast('info', '请求已在重放器中', '已切换到该请求。');
    } else if (result.added) {
      UI.toast('success', '已发送到重放器', '可编辑请求后直接发送。');
    } else {
      UI.toast('warn', '暂时无法重放', '等待响应的请求不能发送到重放器。');
    }
  }

  function sendReplay() {
    if (DD.state.repeater.sending) return;
    if (!A.beginReplaySend()) {
      UI.toast('warn', '无法发送', '请输入有效的 http(s) URL。');
      return;
    }
    later(function () {
      var entry = A.completeReplaySend();
      if (entry) {
        UI.toast(entry.success ? 'success' : 'error', entry.success ? '重放完成' : '重放失败', entry.statusCode + ' · ' + U.fmtMs(entry.duration));
      }
    }, 860);
  }

  function saveSettings() {
    var result = A.saveSettings();
    if (!result.ok) {
      DD.views.settings.patchState();
      UI.toast('error', '设置有误', '请先修正标红的字段。');
      return;
    }
    applySettingsToDocument();
    updateShell();
    if (result.portChanged && result.running) {
      UI.toast('success', '设置已保存', '端口变更将在下次启动代理时生效。');
    } else {
      UI.toast('success', '设置已保存', '更改仅保留在本次会话。');
    }
  }

  function openConfirm(options, callback) {
    confirmOptions = options;
    confirmCallback = callback;
    renderOverlays();
  }

  function closeConfirm() {
    confirmOptions = null;
    confirmCallback = null;
    renderOverlays();
  }

  function renderConfirm() {
    if (!confirmOptions) return '';
    var opts = confirmOptions;
    var list = '';
    if (opts.list && opts.list.length) {
      list = '<ul class="confirm-list">' + opts.list.slice(0, 6).map(function (item) {
        return '<li>' + UI.methodBadge(item.method) + '<span class="confirm-path">' + U.esc(item.path || item.url || '') + '</span></li>';
      }).join('') + '</ul>';
    }
    return '<div class="overlay" data-action="overlay.backdrop">' +
      '<div class="modal" role="dialog" aria-modal="true" aria-labelledby="confirm-title">' +
        '<div class="modal__head">' +
          '<span class="modal__icon ' + (opts.danger ? 'modal__icon--danger' : 'modal__icon--ice') + '">' + UI.icon(opts.icon || (opts.danger ? 'alert' : 'info'), 'icon--sm') + '</span>' +
          '<div><div class="modal__title" id="confirm-title">' + U.esc(opts.title) + '</div>' + (opts.subtitle ? '<div class="modal__sub">' + U.esc(opts.subtitle) + '</div>' : '') + '</div>' +
        '</div>' +
        '<div class="modal__body">' + (opts.message ? '<p>' + U.esc(opts.message) + '</p>' : '') + list + '</div>' +
        '<div class="modal__foot">' +
          UI.button({ action: 'confirm.cancel', label: opts.cancelLabel || '取消', variant: 'ghost', size: 'sm' }) +
          UI.button({ action: 'confirm.accept', label: opts.confirmLabel || '确认', variant: opts.danger ? 'danger' : 'primary', size: 'sm' }) +
        '</div>' +
      '</div>' +
    '</div>';
  }

  function renderShortcuts() {
    var rows = [
      ['1 – 5', '切换五个视图'],
      ['/', '聚焦当前视图的搜索框'],
      ['?', '打开快捷键说明'],
      ['Esc', '关闭弹层或抽屉'],
      ['↑ / ↓', '在流量列表中移动'],
      ['Space', '勾选当前请求'],
      ['⌘ / Ctrl + Enter', '在重放器发送请求'],
      ['Tab', '在弹层内循环焦点']
    ];
    return '<div class="overlay" data-action="overlay.backdrop">' +
      '<div class="modal modal--wide" role="dialog" aria-modal="true" aria-labelledby="shortcuts-title">' +
        '<div class="modal__head">' +
          '<span class="modal__icon modal__icon--ice">' + UI.icon('keyboard', 'icon--sm') + '</span>' +
          '<div><div class="modal__title" id="shortcuts-title">快捷键</div><div class="modal__sub">无需鼠标即可完成主要操作</div></div>' +
        '</div>' +
        '<div class="modal__body">' +
          '<div class="shortcut-list">' + rows.map(function (row) {
            return '<div class="shortcut-row"><span class="shortcut-row__label">' + row[1] + '</span><span class="shortcut-row__keys">' + row[0].split(' / ').map(function (key) {
              return '<span class="kbd">' + U.esc(key) + '</span>';
            }).join('') + '</span></div>';
          }).join('') + '</div>' +
          '<div class="shortcut-note">本原型仅用于视觉与交互演示，不连接真实代理、数据库或系统证书存储。所有流量与证书均为模拟数据。</div>' +
        '</div>' +
        '<div class="modal__foot">' + UI.button({ action: 'shortcuts.close', label: '关闭', variant: 'secondary', size: 'sm' }) + '</div>' +
      '</div>' +
    '</div>';
  }

  function renderOverlays() {
    if (!overlayRoot) return;
    var wasOpen = !!overlayRoot.firstElementChild;
    var html = '';
    if (confirmOptions) html = renderConfirm();
    else if (DD.state.ui.rulesOpen) html = DD.views.intercept.renderRulesDrawer();
    else if (DD.state.ui.shortcutsOpen) html = renderShortcuts();
    overlayRoot.innerHTML = html;
    var isOpen = !!overlayRoot.firstElementChild;
    if (!wasOpen && isOpen) {
      overlayFocusReturn = document.activeElement;
      focusFirstOverlay();
    } else if (wasOpen && !isOpen) {
      if (overlayFocusReturn && overlayFocusReturn.isConnected) overlayFocusReturn.focus();
      overlayFocusReturn = null;
    }
  }

  function focusableElements(container) {
    return Array.prototype.slice.call(container.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')).filter(function (el) {
      return el.offsetParent !== null;
    });
  }

  function focusFirstOverlay() {
    var items = focusableElements(overlayRoot);
    if (items.length) items[0].focus();
  }

  function trapOverlayFocus(event) {
    var items = focusableElements(overlayRoot);
    if (!items.length) return;
    var first = items[0];
    var last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function closeTopOverlay() {
    if (confirmOptions) {
      closeConfirm();
    } else if (DD.state.ui.rulesOpen) {
      A.closeRules();
    } else if (DD.state.ui.shortcutsOpen) {
      DD.state.ui.shortcutsOpen = false;
      renderOverlays();
    }
  }

  function handleChange(detail) {
    var scope = detail.scope;
    if (scope === 'capture-list') {
      if (DD.state.route === 'capture') {
        DD.views.capture.patchTable();
        if (detail.live && DD.state.capture.autoFollow) {
          var wrap = document.getElementById('capture-table-wrap');
          if (wrap) wrap.scrollTop = 0;
        }
      }
      return;
    }
    if (scope === 'capture-select') {
      if (DD.state.route === 'capture') {
        DD.views.capture.patchTable();
        DD.views.capture.patchInspector();
      }
      return;
    }
    if (scope === 'capture-inspector') {
      if (DD.state.route === 'capture') DD.views.capture.patchInspector();
      return;
    }
    if (scope === 'queue-dirty') {
      if (DD.state.route === 'intercept') DD.views.intercept.patchDirty();
      return;
    }
    if (scope === 'repeater-originals') {
      if (DD.state.route === 'repeater') DD.views.repeater.patchOriginals();
      return;
    }
    if (scope === 'repeater-dirty') {
      if (DD.state.route === 'repeater') DD.views.repeater.patchDirty();
      return;
    }
    if (scope === 'repeater-validation') {
      if (DD.state.route === 'repeater') DD.views.repeater.patchValidation();
      return;
    }
    if (scope === 'repeater-editor-body') {
      if (DD.state.route === 'repeater') DD.views.repeater.patchEditorBody();
      return;
    }
    if (scope === 'settings-dirty') {
      if (DD.state.route === 'settings') DD.views.settings.patchState();
      return;
    }
    if (scope === 'rules-draft') {
      renderOverlays();
      return;
    }
    if (scope === 'overlay') {
      renderOverlays();
      return;
    }
    if (scope === 'shell') {
      updateShell();
      return;
    }
    if (scope === 'route') {
      closeAllOverlays();
      syncHash(DD.state.route);
      renderView();
      updateShell();
      focusViewTitle();
      return;
    }
    if (scope === 'reset') {
      applySettingsToDocument();
      closeAllOverlays();
      syncHash('capture');
      renderView();
      updateShell();
      startClock();
      scheduleLive();
      UI.toast('success', '演示已重置', '种子数据、队列、历史与设置均已恢复。');
      return;
    }
    if (scope === 'certificate') {
      if (DD.state.route === 'certificates') {
        var certBody = document.querySelector('.cert-body');
        var certScroll = certBody ? certBody.scrollTop : 0;
        renderView();
        var nextCertBody = document.querySelector('.cert-body');
        if (nextCertBody) nextCertBody.scrollTop = certScroll;
        updateShell();
      }
      return;
    }
    if (scope === 'capture' || scope === 'intercept' || scope === 'repeater' || scope === 'settings') {
      if (DD.state.route === scope) {
        renderView();
        updateShell();
      }
      return;
    }
    updateShell();
  }

  function handleClick(event) {
    var actionEl = event.target.closest('[data-action]');
    if (!actionEl) return;
    var action = actionEl.getAttribute('data-action');
    var value = actionEl.getAttribute('data-value');
    var state = DD.state;

    if (action === 'overlay.backdrop') {
      if (event.target === actionEl) closeTopOverlay();
      return;
    }
    if (action === 'toast.close') {
      UI.dismissToast(actionEl.closest('.toast'));
      return;
    }
    if (action === 'confirm.accept') {
      var callback = confirmCallback;
      closeConfirm();
      if (callback) callback();
      return;
    }
    if (action === 'confirm.cancel' || action === 'overlay.close') {
      closeConfirm();
      return;
    }
    if (action === 'shortcuts.open') {
      closeConfirm();
      state.ui.rulesOpen = false;
      state.ui.shortcutsOpen = true;
      renderOverlays();
      return;
    }
    if (action === 'shortcuts.close') {
      state.ui.shortcutsOpen = false;
      renderOverlays();
      return;
    }
    if (action === 'proxy.toggle') {
      var running = A.toggleProxy();
      if (running) {
        scheduleLive();
        UI.toast('success', '代理已启动', '监听 127.0.0.1:' + state.proxy.port);
      } else {
        stopLiveSimulation();
        UI.toast('warn', '代理已停止', '捕获暂停，历史记录仍可查看。');
      }
      renderView();
      updateShell();
      return;
    }

    if (action === 'capture.select') {
      A.selectCapture(actionEl.getAttribute('data-id'));
      return;
    }
    if (action === 'capture.sendOne') {
      event.stopPropagation();
      sendToRepeater([actionEl.getAttribute('data-id')]);
      return;
    }
    if (action === 'capture.batchSend') {
      sendToRepeater(state.capture.checkedIds.slice());
      return;
    }
    if (action === 'capture.clearChecked') {
      A.clearChecked();
      return;
    }
    if (action === 'capture.clear') {
      openConfirm({
        title: '清空捕获历史？',
        subtitle: '此操作在当前会话中不可恢复',
        message: '将移除实时列表中的全部请求与当前选择，拦截队列不受影响。',
        list: state.capture.items.slice(0, 5),
        confirmLabel: '清空历史',
        danger: true,
        icon: 'trash'
      }, function () {
        A.clearCapture();
        UI.toast('success', '捕获历史已清空');
      });
      return;
    }
    if (action === 'capture.loadSamples') {
      A.loadCaptureSamples();
      UI.toast('success', '已载入示例流量', '共 ' + DD.state.capture.items.length + ' 条请求。');
      return;
    }
    if (action === 'capture.empty.guide') {
      applyRoute('certificates', true);
      UI.toast('info', '配置说明', '将浏览器代理指向 127.0.0.1:' + state.proxy.port + '，再按平台指南安装根 CA。');
      return;
    }
    if (action === 'capture.filters.reset') {
      A.resetCaptureFilters();
      renderView();
      updateShell();
      return;
    }
    if (action === 'capture.filter.status' || action === 'capture.filter.protocol') {
      A.setCaptureFilter(action === 'capture.filter.status' ? 'status' : 'protocol', value);
      return;
    }
    if (action === 'capture.inspector.tab') {
      A.setInspector({ tab: value });
      return;
    }
    if (action === 'capture.inspector.section') {
      A.setInspector({ section: value });
      return;
    }
    if (action === 'capture.inspector.mode') {
      A.setInspector({ mode: value });
      return;
    }
    if (action === 'capture.copyUrl' || action === 'capture.copyCurl' || action === 'capture.copyBody') {
      var item = S.selectedCapture();
      if (!item) return;
      if (action === 'capture.copyUrl') copyAndToast(item.url, '已复制 URL');
      else if (action === 'capture.copyCurl') copyAndToast(U.requestToCurl(item), '已复制 cURL');
      else {
        var body = state.inspector.tab === 'request' ? item.requestBody : item.responseBody;
        copyAndToast(body, '已复制正文');
      }
      return;
    }
    if (action === 'capture.sendCurrent') {
      var current = S.selectedCapture();
      if (current) sendToRepeater([current.id]);
      return;
    }

    if (action === 'intercept.toggle') {
      return;
    }
    if (action === 'intercept.select') {
      A.selectQueue(actionEl.getAttribute('data-id'));
      return;
    }
    if (action === 'intercept.editor.tab') {
      A.setQueueTab(value);
      return;
    }
    if (action === 'intercept.header.add') {
      var queueItem = S.selectedQueue();
      if (queueItem) A.addQueueHeader(queueItem.id, actionEl.getAttribute('data-section'));
      return;
    }
    if (action === 'intercept.header.remove') {
      var qItem = S.selectedQueue();
      if (qItem) A.removeQueueHeader(qItem.id, actionEl.getAttribute('data-section'), Number(actionEl.getAttribute('data-index')));
      return;
    }
    if (action === 'intercept.forwardOriginal' || action === 'intercept.forwardModified') {
      var forwardItem = S.selectedQueue();
      if (!forwardItem) return;
      var modified = action === 'intercept.forwardModified';
      if (modified && !forwardItem.modified) return;
      if (modified && !/^https?:\/\/[^/\s]+/i.test(forwardItem.draft.url)) {
        UI.toast('error', 'URL 无效', '请输入有效的 http(s) URL 后再转发。');
        return;
      }
      A.forwardQueue(forwardItem.id, modified);
      UI.toast(modified ? 'success' : 'info', modified ? '已转发修改后的请求' : '已转发原始请求', forwardItem.method + ' ' + forwardItem.path);
      return;
    }
    if (action === 'intercept.drop') {
      var dropItem = S.selectedQueue();
      if (!dropItem) return;
      A.dropQueue(dropItem.id);
      UI.toast('warn', '已丢弃请求', dropItem.method + ' ' + dropItem.path);
      return;
    }
    if (action === 'intercept.forwardAll') {
      openConfirm({
        title: '转发全部待处理请求？',
        message: '队列中共有 ' + state.intercept.queue.length + ' 条请求。已修改的请求将按修改后内容转发。',
        list: state.intercept.queue.slice(0, 5),
        confirmLabel: '全部转发',
        icon: 'send'
      }, function () {
        var invalid = state.intercept.queue.some(function (item) {
          return item.modified && !/^https?:\/\/[^/\s]+/i.test(item.draft.url);
        });
        if (invalid) {
          UI.toast('error', '存在无效 URL', '请先修正或丢弃带有无效 URL 的已修改请求。');
          return;
        }
        var count = A.forwardAllQueue(true);
        UI.toast('success', '已转发 ' + count + ' 条请求');
      });
      return;
    }
    if (action === 'intercept.dropAll') {
      openConfirm({
        title: '丢弃全部待处理请求？',
        subtitle: '此操作不可撤销',
        message: '将丢弃队列中的 ' + state.intercept.queue.length + ' 条请求，它们不会写入实时流量。',
        list: state.intercept.queue.slice(0, 5),
        confirmLabel: '全部丢弃',
        danger: true,
        icon: 'trash'
      }, function () {
        var count = A.dropAllQueue();
        UI.toast('warn', '已丢弃 ' + count + ' 条请求');
      });
      return;
    }
    if (action === 'intercept.reload') {
      var count = A.reloadQueue();
      UI.toast('success', '已载入示例拦截请求', count + ' 条请求等待处理。');
      return;
    }
    if (action === 'intercept.rules.open') {
      A.openRules();
      return;
    }
    if (action === 'intercept.rules.close') {
      A.closeRules();
      return;
    }
    if (action === 'intercept.rules.save') {
      var rules = A.saveRules();
      UI.toast('success', '拦截规则已保存', rules + ' 条规则生效（原型状态）。');
      return;
    }
    if (action === 'intercept.rule.add') {
      A.addRuleDraft();
      return;
    }
    if (action === 'intercept.rule.remove') {
      A.removeRuleDraft(Number(actionEl.getAttribute('data-index')));
      return;
    }

    if (action === 'repeater.selectOriginal') {
      A.selectOriginal(actionEl.getAttribute('data-id'));
      return;
    }
    if (action === 'repeater.selectHistory') {
      A.selectHistory(actionEl.getAttribute('data-id'));
      return;
    }
    if (action === 'repeater.new') {
      A.newRepeaterRequest();
      return;
    }
    if (action === 'repeater.send') {
      sendReplay();
      return;
    }
    if (action === 'repeater.clearHistory') {
      openConfirm({
        title: '清空重放历史？',
        message: '将移除当前会话中的全部重放记录，原始请求仍然保留。',
        confirmLabel: '清空历史',
        danger: true,
        icon: 'trash'
      }, function () {
        var count = A.clearReplayHistory();
        UI.toast('success', '已清空重放历史', count + ' 条记录已移除。');
      });
      return;
    }
    if (action === 'repeater.tab') {
      A.setRepeaterTab(value);
      return;
    }
    if (action === 'repeater.responseTab') {
      A.setResponseTab(value);
      return;
    }
    if (action === 'repeater.responseMode') {
      A.setResponseMode(value);
      return;
    }
    if (action === 'repeater.header.add') {
      A.addEditorHeader();
      return;
    }
    if (action === 'repeater.header.remove') {
      A.removeEditorHeader(Number(actionEl.getAttribute('data-index')));
      return;
    }
    if (action === 'repeater.formatJson') {
      if (U.safeJsonParse(state.repeater.editor.body) == null) {
        UI.toast('warn', '无法格式化', '请求正文不是有效的 JSON。');
        return;
      }
      var formatted = A.formatEditorBody();
      UI.toast(formatted ? 'success' : 'info', formatted ? '已格式化 JSON' : '正文已是格式化 JSON');
      return;
    }

    if (action === 'cert.copySha') {
      copyAndToast(state.cert.info.fingerprint, '已复制 SHA-256');
      return;
    }
    if (action === 'cert.copyCommand') {
      copyAndToast(actionEl.getAttribute('data-command'), '已复制命令');
      return;
    }
    if (action === 'cert.guide') {
      var guide = document.getElementById('platform-guide');
      if (guide) guide.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    if (action === 'cert.platform') {
      A.setCertPlatform(value);
      return;
    }
    if (action === 'cert.download') {
      if (state.cert.installing || state.cert.downloading) return;
      A.beginCertDownload();
      UI.toast('info', '正在准备模拟下载', '原型不会写入磁盘。');
      later(function () {
        A.completeCertDownload();
        UI.toast('success', '已模拟下载 CA', 'dingdong-ca.crt · 仅用于演示流程');
      }, 720);
      return;
    }
    if (action === 'cert.install') {
      if (state.cert.installing || state.cert.downloading) return;
      openConfirm({
        title: '模拟安装根 CA？',
        message: '点击继续后只会演示约 1.6 秒的安装流程，不会执行系统命令，也不会修改系统证书。',
        confirmLabel: '继续模拟安装',
        icon: 'shield'
      }, function () {
        A.beginCertInstall();
        UI.toast('info', '正在模拟安装', '原型不会写入系统信任存储。');
        later(function () {
          A.completeCertInstall();
          UI.toast('success', '模拟安装完成', '重启浏览器后生效（仅演示）。');
        }, 1600);
      });
      return;
    }

    if (action === 'settings.group') {
      A.setSettingsGroup(value);
      return;
    }
    if (action === 'settings.choice') {
      A.setSetting(actionEl.getAttribute('data-setting-key'), value);
      DD.emit('settings');
      return;
    }
    if (action === 'settings.save') {
      saveSettings();
      return;
    }
    if (action === 'settings.discard') {
      A.discardSettings();
      UI.toast('info', '已放弃未保存的更改');
      return;
    }
    if (action === 'settings.resetDefaults') {
      A.resetSettingsDefaults();
      UI.toast('info', '已恢复默认值', '保存后才会应用到当前会话。');
      return;
    }
    if (action === 'settings.resetDemo') {
      openConfirm({
        title: '重置整个演示？',
        subtitle: '此操作会重建所有种子数据',
        message: '实时流量、拦截队列、重放历史、证书状态与设置都会恢复到初始状态。',
        confirmLabel: '重置演示',
        danger: true,
        icon: 'reset'
      }, function () {
        resetDemo();
      });
      return;
    }
  }

  function handleInput(event) {
    var target = event.target;
    if (target.matches('[data-capture-filter="q"]')) {
      A.setCaptureFilter('q', target.value);
      return;
    }
    if (target.matches('[data-repeater-search]')) {
      A.setRepeaterQuery(target.value);
      return;
    }
    if (target.matches('[data-repeater-field]') && target.tagName !== 'SELECT') {
      A.updateEditorField(target.getAttribute('data-repeater-field'), target.value);
      return;
    }
    if (target.matches('[data-rheader]')) {
      A.updateEditorHeader(Number(target.getAttribute('data-index')), target.getAttribute('data-part'), target.value);
      return;
    }
    if (target.matches('[data-qfield]') && target.tagName !== 'SELECT') {
      var queueItem = S.selectedQueue();
      if (queueItem) A.updateQueueField(queueItem.id, target.getAttribute('data-qfield'), target.value);
      return;
    }
    if (target.matches('[data-qheader]')) {
      var item = S.selectedQueue();
      if (item) A.updateQueueHeader(item.id, target.getAttribute('data-qsection'), Number(target.getAttribute('data-qindex')), target.getAttribute('data-qpart'), target.value);
      return;
    }
    if (target.matches('[data-rule-field]')) {
      A.updateRuleDraft(Number(target.getAttribute('data-rule-index')), target.getAttribute('data-rule-field'), target.value);
      return;
    }
    if (target.matches('[data-setting]') && target.type !== 'checkbox' && target.tagName !== 'SELECT') {
      A.setSetting(target.getAttribute('data-setting'), target.value);
    }
  }

  function handleChangeEvent(event) {
    var target = event.target;
    if (target.matches('[data-action="capture.check"]')) {
      A.toggleChecked(target.getAttribute('data-id'));
      return;
    }
    if (target.matches('[data-action="capture.checkAll"]')) {
      A.setCheckedAll(target.checked);
      return;
    }
    if (target.matches('[data-action="capture.toggleAutoFollow"]')) {
      A.toggleAutoFollow();
      return;
    }
    if (target.matches('[data-action="intercept.toggle"]')) {
      var enabled = A.toggleIntercept();
      UI.toast(enabled ? 'success' : 'warn', enabled ? '拦截已开启' : '拦截已暂停', enabled ? '命中规则的请求将进入队列。' : '现有队列会保留，倒计时暂停。');
      return;
    }
    if (target.matches('[data-action="intercept.rule.toggle"]')) {
      A.toggleRuleDraft(Number(target.getAttribute('data-index')));
      return;
    }
    if (target.matches('[data-capture-filter="method"]')) {
      A.setCaptureFilter('method', target.value);
      return;
    }
    if (target.matches('[data-repeater-field]')) {
      A.updateEditorField(target.getAttribute('data-repeater-field'), target.value);
      return;
    }
    if (target.matches('[data-qfield]')) {
      var item = S.selectedQueue();
      if (item) A.updateQueueField(item.id, target.getAttribute('data-qfield'), target.value);
      return;
    }
    if (target.matches('[data-rule-field]')) {
      A.updateRuleDraft(Number(target.getAttribute('data-rule-index')), target.getAttribute('data-rule-field'), target.value);
      return;
    }
    if (target.matches('[data-setting]') && (target.type === 'checkbox' || target.tagName === 'SELECT')) {
      A.setSetting(target.getAttribute('data-setting'), target.type === 'checkbox' ? target.checked : target.value);
    }
  }

  function isTypingTarget(target) {
    return !!target && typeof target.matches === 'function' && (target.matches('input, textarea, select') || target.isContentEditable);
  }

  function focusCaptureRow(id) {
    requestAnimationFrame(function () {
      var row = document.querySelector('.capture-row[data-id="' + id + '"]');
      if (row) {
        row.focus({ preventScroll: true });
        row.scrollIntoView({ block: 'nearest' });
      }
    });
  }

  function handleRowKeys(event) {
    var row = event.target.closest && event.target.closest('.capture-row');
    if (!row || event.target !== row) return false;
    var id = row.getAttribute('data-id');
    var rows = Array.prototype.slice.call(document.querySelectorAll('.capture-row'));
    var index = rows.indexOf(row);
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      var next = event.key === 'ArrowDown' ? rows[index + 1] : rows[index - 1];
      if (next) {
        var nextId = next.getAttribute('data-id');
        A.selectCapture(nextId);
        focusCaptureRow(nextId);
      }
      return true;
    }
    if (event.key === ' ' || event.key === 'Spacebar') {
      event.preventDefault();
      A.toggleChecked(id);
      focusCaptureRow(id);
      return true;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      A.selectCapture(id);
      focusCaptureRow(id);
      return true;
    }
    return false;
  }

  function handleKeydown(event) {
    if (overlayRoot.firstElementChild) {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeTopOverlay();
        return;
      }
      if (event.key === 'Tab') {
        trapOverlayFocus(event);
        return;
      }
      return;
    }

    if (handleRowKeys(event)) return;
    if (isTypingTarget(event.target)) {
      if (event.key === 'Escape') event.target.blur();
      return;
    }

    if (event.key === '?') {
      event.preventDefault();
      closeConfirm();
      DD.state.ui.shortcutsOpen = true;
      renderOverlays();
      return;
    }
    if (event.key === '/') {
      var search = document.querySelector(DD.state.route === 'repeater' ? '[data-repeater-search]' : '[data-search]');
      if (search) {
        event.preventDefault();
        search.focus();
      }
      return;
    }
    if (event.key === 'Escape') {
      var active = document.activeElement;
      if (active && active.matches('input, textarea, select')) active.blur();
      return;
    }
    if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
      if (DD.state.route === 'repeater') {
        event.preventDefault();
        sendReplay();
      }
      return;
    }
    if (!event.metaKey && !event.ctrlKey && !event.altKey && /^[1-5]$/.test(event.key)) {
      var route = ROUTES[Number(event.key) - 1];
      if (route) {
        event.preventDefault();
        applyRoute(route, true);
      }
    }
  }

  function handleHashChange() {
    applyRoute(routeFromHash(), true);
  }

  function init() {
    app = document.getElementById('app');
    viewRoot = document.getElementById('view-root');
    overlayRoot = document.getElementById('overlay-root');

    DD.on(handleChange);
    document.addEventListener('click', handleClick);
    document.addEventListener('input', handleInput);
    document.addEventListener('change', handleChangeEvent);
    document.addEventListener('keydown', handleKeydown);
    window.addEventListener('hashchange', handleHashChange);

    applySettingsToDocument();
    applyRoute(routeFromHash(), false);
    startClock();
    startCountdown();
    scheduleLive();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
