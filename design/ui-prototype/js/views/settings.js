(function () {
  'use strict';

  var DD = window.DD;
  var U = DD.utils;
  var UI = DD.ui;
  var S = DD.selectors;

  var GROUPS = [
    { id: 'proxy', label: '代理', hint: '监听与连接', icon: 'server' },
    { id: 'capture', label: '捕获', hint: '留存与展示', icon: 'wave' },
    { id: 'interface', label: '界面', hint: '密度与字体', icon: 'sliders' },
    { id: 'performance', label: '性能', hint: '缓存与线程', icon: 'clock' },
    { id: 'about', label: '关于原型', hint: '范围与重置', icon: 'info' }
  ];

  function countDirty(a, b) {
    var count = 0;
    Object.keys(a || {}).forEach(function (key) {
      if (a[key] && typeof a[key] === 'object' && !Array.isArray(a[key])) {
        count += countDirty(a[key], b ? b[key] : {});
      } else if (a[key] !== (b ? b[key] : undefined)) {
        count++;
      }
    });
    return count;
  }

  function row(options) {
    var id = 'err-' + String(options.key || '').replace(/\./g, '-');
    var controlId = options.key ? fieldId(options.key) : '';
    return '<div class="setting-row' + (options.stacked ? ' setting-row--stacked' : '') + '">' +
      '<div class="setting-row__text">' +
        '<label class="setting-row__label"' + (controlId ? ' for="' + controlId + '"' : '') + '>' + U.esc(options.label) + '</label>' +
        (options.hint ? '<p class="setting-row__hint">' + U.esc(options.hint) + '</p>' : '') +
        (options.key ? '<span class="setting-error" id="' + id + '" data-error-for="' + U.esc(options.key) + '"></span>' : '') +
      '</div>' +
      '<div class="setting-row__control">' + options.control + '</div>' +
    '</div>';
  }

  function fieldId(key) {
    return 'setting-' + String(key).replace(/\./g, '-');
  }

  function numberControl(key, value, min, max, step) {
    return '<input class="input input--num" id="' + fieldId(key) + '" name="' + fieldId(key) + '" type="number" data-setting="' + key + '" value="' + U.esc(value) + '" min="' + min + '" max="' + max + '" step="' + (step || 1) + '" aria-label="' + key + '">';
  }

  function selectControl(key, value, options) {
    return '<select class="select setting-select" id="' + fieldId(key) + '" name="' + fieldId(key) + '" data-setting="' + key + '" aria-label="' + key + '">' + options.map(function (item) {
      var val = Array.isArray(item) ? item[0] : item;
      var label = Array.isArray(item) ? item[1] : item;
      return '<option value="' + U.esc(val) + '"' + (String(value) === String(val) ? ' selected' : '') + '>' + U.esc(label) + '</option>';
    }).join('') + '</select>';
  }

  function choiceControl(key, value, options, label) {
    return '<div class="seg" role="group" aria-label="' + U.esc(label || key) + '">' + options.map(function (item) {
      var active = String(value) === String(item.value);
      return '<button type="button" class="seg__btn' + (active ? ' is-active' : '') + '" data-action="settings.choice" data-setting-key="' + U.esc(key) + '" data-value="' + U.esc(item.value) + '" aria-pressed="' + active + '">' + U.esc(item.label) + '</button>';
    }).join('') + '</div>';
  }

  function sectionHead(title, description) {
    return '<header class="settings-section__head"><h2 class="settings-section__title">' + U.esc(title) + '</h2><p class="settings-section__desc">' + U.esc(description) + '</p></header>';
  }

  function renderProxy() {
    var d = DD.state.settings.draft.proxy;
    return '<section class="settings-section">' + sectionHead('代理服务器', '控制本地监听端口、HTTPS MITM 与连接行为。保存后写入本次会话。') +
      '<div class="settings-card">' +
        row({ label: '监听端口', hint: '客户端需要将代理指向该端口。', key: 'proxy.port', control: numberControl('proxy.port', d.port, 1024, 65535) }) +
        row({ label: '自动启动代理', hint: '应用启动后自动开始监听。', key: 'proxy.autoStart', control: UI.switchControl({ field: 'proxy.autoStart', checked: d.autoStart }) }) +
        row({ label: 'HTTPS MITM', hint: '为匹配的域名动态签发叶证书。', key: 'proxy.https', control: UI.switchControl({ field: 'proxy.https', checked: d.https }) }) +
        row({ label: '最大连接数', hint: '同时保持的客户端连接上限。', key: 'proxy.maxConnections', control: numberControl('proxy.maxConnections', d.maxConnections, 100, 10000, 100) }) +
        row({ label: '请求超时', hint: '单位毫秒；超时后按失败处理。', key: 'proxy.timeout', control: numberControl('proxy.timeout', d.timeout, 1000, 300000, 1000) }) +
        row({ label: '日志级别', hint: '仅影响本地开发日志。', key: 'proxy.logLevel', control: selectControl('proxy.logLevel', d.logLevel, [['info', 'INFO'], ['debug', 'DEBUG'], ['warn', 'WARN'], ['error', 'ERROR']]) }) +
      '</div>' +
    '</section>';
  }

  function renderCapture() {
    var d = DD.state.settings.draft.capture;
    return '<section class="settings-section">' + sectionHead('捕获与留存', '控制实时列表的跟随行为、留存上限与正文展示。') +
      '<div class="settings-card">' +
        row({ label: '自动跟随新请求', hint: '新流量到达时把列表滚动到最新位置。', key: 'capture.autoFollow', control: UI.switchControl({ field: 'capture.autoFollow', checked: d.autoFollow, ice: true }) }) +
        row({ label: '列表保留上限', hint: '原型演示上限为 120 条，可在 20–500 之间调整。', key: 'capture.maxItems', control: numberControl('capture.maxItems', d.maxItems, 20, 500, 10) }) +
        row({ label: '正文展示上限', hint: '超过上限的正文会被截断显示。', key: 'capture.maxBodyMb', control: numberControl('capture.maxBodyMb', d.maxBodyMb, 0.5, 50, 0.5) }) +
        row({ label: '解压 gzip / br', hint: '响应正文在展示前自动解压。', key: 'capture.decode', control: UI.switchControl({ field: 'capture.decode', checked: d.decode, ice: true }) }) +
        row({ label: '启动时开启拦截', hint: '应用启动后默认进入拦截模式。', key: 'capture.interceptOnLaunch', control: UI.switchControl({ field: 'capture.interceptOnLaunch', checked: d.interceptOnLaunch }) }) +
      '</div>' +
    '</section>';
  }

  function renderInterface() {
    var d = DD.state.settings.draft.ui;
    return '<section class="settings-section">' + sectionHead('界面', '调整数据密度与可读性。主题固定为仪器台暗色。') +
      '<div class="settings-card">' +
        row({ label: '表格密度', hint: '紧凑为 36px 行高，标准为 40px。', control: choiceControl('ui.density', d.density, [{ value: 'compact', label: '紧凑' }, { value: 'comfortable', label: '标准' }], '表格密度') }) +
        row({ label: '数据字号', hint: '仅影响表格与正文等宽数据。', control: choiceControl('ui.fontSize', d.fontSize, [{ value: 12, label: '12' }, { value: 13, label: '13' }, { value: 14, label: '14' }], '数据字号') }) +
        row({ label: '显示行号', hint: '在正文与十六进制视图中显示行号。', key: 'ui.lineNumbers', control: UI.switchControl({ field: 'ui.lineNumbers', checked: d.lineNumbers, ice: true }) }) +
        row({ label: '减少动效', hint: '关闭呼吸灯、行淡入与过渡动画。', key: 'ui.reduceMotion', control: UI.switchControl({ field: 'ui.reduceMotion', checked: d.reduceMotion }) }) +
        row({ label: '主题', hint: '原型只提供深色仪表台主题。', control: '<span class="chip chip--ice">仪器台暗色 · 当前</span>' }) +
      '</div>' +
    '</section>';
  }

  function renderPerformance() {
    var d = DD.state.settings.draft.performance;
    return '<section class="settings-section">' + sectionHead('性能', '原型仅演示设置结构，不会实际改变代理性能。') +
      '<div class="settings-card">' +
        row({ label: '启用响应缓存', hint: '对静态资源启用本地缓存。', key: 'performance.cache', control: UI.switchControl({ field: 'performance.cache', checked: d.cache }) }) +
        row({ label: '缓存大小', hint: '单位 MB。', key: 'performance.cacheSize', control: numberControl('performance.cacheSize', d.cacheSize, 10, 1024, 8) }) +
        row({ label: '保持连接', hint: '复用上游连接以减少握手开销。', key: 'performance.keepAlive', control: UI.switchControl({ field: 'performance.keepAlive', checked: d.keepAlive, ice: true }) }) +
        row({ label: '工作线程', hint: '用于数据库与解析的线程数。', key: 'performance.workers', control: numberControl('performance.workers', d.workers, 1, 16) }) +
      '</div>' +
      '<p class="proto-note">' + UI.icon('info', 'icon--xs') + '<span>原型仅保存设置到本次会话，不改变真实代理行为。</span></p>' +
    '</section>';
  }

  function renderAbout() {
    var state = DD.state;
    return '<section class="settings-section">' + sectionHead('关于原型', 'Signal Desk 是叮咚 UI 的独立原生设计原型，不连接真实代理、数据库或证书存储。') +
      '<div class="planned-grid">' + state.planned.map(function (item) {
        return '<div class="planned-card"><div class="planned-card__head"><strong>' + U.esc(item.name) + '</strong><span class="chip chip--proto">规划中</span></div><p>' + U.esc(item.note) + '</p></div>';
      }).join('') + '</div>' +
      '<div class="settings-card about-card">' +
        row({ label: '原型版本', hint: '纯原生 HTML + CSS + JavaScript，无构建依赖。', control: '<span class="mono dim">v0.1 · Signal Desk</span>' }) +
        row({ label: '数据与隐私', hint: '所有流量、证书与重放记录均为本页内存中的模拟数据。', control: '<span class="chip chip--green">本地模拟</span>' }) +
        row({ label: '重置演示', hint: '恢复全部种子数据、队列、历史与设置，并回到实时流量。', control: UI.button({ action: 'settings.resetDemo', label: '重置演示', icon: 'reset', variant: 'danger', size: 'sm' }) }) +
      '</div>' +
    '</section>';
  }

  function renderGroup() {
    var group = DD.state.settings.activeGroup;
    if (group === 'capture') return renderCapture();
    if (group === 'interface') return renderInterface();
    if (group === 'performance') return renderPerformance();
    if (group === 'about') return renderAbout();
    return renderProxy();
  }

  function renderNav() {
    var active = DD.state.settings.activeGroup;
    return '<nav class="panel settings-nav" aria-label="设置分类">' +
      '<div class="panel-head"><span class="panel-title">设置分类</span></div>' +
      '<div class="settings-nav__list">' + GROUPS.map(function (group) {
        return '<button type="button" class="settings-nav__item' + (active === group.id ? ' is-active' : '') + '" data-action="settings.group" data-value="' + group.id + '" aria-current="' + (active === group.id ? 'page' : 'false') + '">' +
          UI.icon(group.icon, 'icon--sm') +
          '<span class="settings-nav__text"><span>' + group.label + '</span><small>' + group.hint + '</small></span>' +
          UI.icon('chevron-right', 'icon--xs') +
        '</button>';
      }).join('') + '</div>' +
      '<div class="settings-nav__foot">' + UI.icon('info', 'icon--xs') + '<span>设置仅保存在<br>本次会话</span></div>' +
    '</nav>';
  }

  function renderSummary() {
    var state = DD.state;
    var stats = S.stats();
    var lastSaved = state.settings.lastSavedAt ? U.fmtClock(state.settings.lastSavedAt) : '尚未保存';
    return '<aside class="settings-summary">' +
      '<div class="panel summary-card">' +
        '<div class="panel-head"><span class="panel-title">运行摘要</span><span class="spacer"></span><span class="dot dot--live"></span></div>' +
        '<div class="summary-body">' +
          '<dl class="summary-list">' +
            '<div><dt>代理状态</dt><dd class="' + (state.proxy.running ? 'text-green' : 'text-coral') + '">' + (state.proxy.running ? '运行中' : '已停止') + '</dd></div>' +
            '<div><dt>监听端口</dt><dd class="mono">' + state.proxy.port + '</dd></div>' +
            '<div><dt>CA 信任</dt><dd>' + (state.cert.trust === 'trusted' ? '已安装' : state.cert.trust === 'installing' ? '安装中' : '未安装') + '</dd></div>' +
            '<div><dt>已捕获</dt><dd class="mono">' + U.fmtCount(stats.total) + '</dd></div>' +
            '<div><dt>待处理队列</dt><dd class="mono">' + stats.queue + '</dd></div>' +
            '<div><dt>上次保存</dt><dd class="mono">' + lastSaved + '</dd></div>' +
          '</dl>' +
          '<div class="summary-note">' + UI.icon('info', 'icon--xs') + '<span>原型不持久化设置，刷新页面即恢复初始值。</span></div>' +
        '</div>' +
      '</div>' +
      '<div class="panel summary-tip">' +
        '<div class="summary-tip__icon">' + UI.icon('keyboard', 'icon--sm') + '</div>' +
        '<div><strong>快速导航</strong><p><span class="kbd">1</span>–<span class="kbd">5</span> 切换视图<br><span class="kbd">?</span> 查看全部快捷键</p></div>' +
      '</div>' +
    '</aside>';
  }

  function renderSaveBar() {
    var state = DD.state;
    var errors = S.settingsErrors();
    var errorCount = Object.keys(errors).length;
    var dirty = state.settings.dirty;
    var label;
    if (errorCount) label = errorCount + ' 项校验未通过';
    else if (dirty) label = countDirty(state.settings.saved, state.settings.draft) + ' 项更改未保存';
    else label = '所有更改已保存';
    return '<div class="settings-savebar">' +
      '<span class="settings-savebar__status' + (errorCount ? ' is-error' : dirty ? ' is-dirty' : '') + '" id="settings-save-label">' +
        (errorCount ? UI.icon('alert', 'icon--xs') : dirty ? '<span class="dot"></span>' : UI.icon('check', 'icon--xs')) + '<span>' + label + '</span>' +
      '</span>' +
      '<span class="settings-savebar__hint">端口修改会在下次启动代理时生效</span>' +
      '<span class="spacer"></span>' +
      UI.button({ action: 'settings.discard', label: '放弃更改', variant: 'ghost', size: 'sm', disabled: !dirty, id: 'settings-discard-button' }) +
      UI.button({ action: 'settings.save', label: '保存更改', icon: 'check', variant: 'primary', size: 'sm', disabled: !dirty || !!errorCount, id: 'settings-save-button' }) +
    '</div>';
  }

  function render() {
    var state = DD.state;
    var errors = S.settingsErrors();
    var dirty = state.settings.dirty;
    var badge = dirty
      ? '<span class="chip chip--amber"><span class="dot"></span>未保存更改</span>'
      : '<span class="chip chip--green"><span class="dot"></span>已同步</span>';
    if (Object.keys(errors).length) badge = '<span class="chip chip--coral"><span class="dot"></span>校验未通过</span>';
    return '<div class="view settings-view">' +
      UI.viewHead({
        num: '05',
        english: 'SETTINGS',
        title: '设置',
        subtitle: '代理、捕获、界面与性能偏好 · 仅保存在本次会话，不写入后端',
        badge: '<span id="settings-head-badge">' + badge + '</span>',
        actions: UI.button({ action: 'settings.resetDefaults', label: '恢复默认', icon: 'reset', variant: 'ghost', size: 'sm' })
      }) +
      '<div class="settings-layout">' +
        renderNav() +
        '<section class="panel settings-panel">' +
          '<div class="settings-scroll scroll" id="settings-scroll">' + renderGroup() + '</div>' +
        '</section>' +
        renderSummary() +
      '</div>' +
      renderSaveBar() +
    '</div>';
  }

  function patchState() {
    var state = DD.state;
    var errors = S.settingsErrors();
    var errorCount = Object.keys(errors).length;
    var dirty = state.settings.dirty;
    document.querySelectorAll('[data-error-for]').forEach(function (node) {
      var key = node.getAttribute('data-error-for');
      node.textContent = errors[key] || '';
    });
    document.querySelectorAll('[data-setting]').forEach(function (input) {
      var key = input.getAttribute('data-setting');
      if (key) input.setAttribute('aria-invalid', errors[key] ? 'true' : 'false');
    });
    var label = document.getElementById('settings-save-label');
    if (label) {
      var text = errorCount ? errorCount + ' 项校验未通过' : dirty ? countDirty(state.settings.saved, state.settings.draft) + ' 项更改未保存' : '所有更改已保存';
      label.className = 'settings-savebar__status' + (errorCount ? ' is-error' : dirty ? ' is-dirty' : '');
      label.innerHTML = (errorCount ? UI.icon('alert', 'icon--xs') : dirty ? '<span class="dot"></span>' : UI.icon('check', 'icon--xs')) + '<span>' + text + '</span>';
    }
    var save = document.getElementById('settings-save-button');
    if (save) save.disabled = !dirty || !!errorCount;
    var discard = document.getElementById('settings-discard-button');
    if (discard) discard.disabled = !dirty;
    var badge = document.getElementById('settings-head-badge');
    if (badge) {
      badge.innerHTML = errorCount
        ? '<span class="chip chip--coral"><span class="dot"></span>校验未通过</span>'
        : dirty
          ? '<span class="chip chip--amber"><span class="dot"></span>未保存更改</span>'
          : '<span class="chip chip--green"><span class="dot"></span>已同步</span>';
    }
  }

  DD.views = DD.views || {};
  DD.views.settings = {
    render: render,
    patchState: patchState
  };
})();
