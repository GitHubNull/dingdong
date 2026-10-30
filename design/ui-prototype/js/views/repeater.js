(function () {
  'use strict';

  var DD = window.DD;
  var U = DD.utils;
  var UI = DD.ui;
  var S = DD.selectors;

  function selectedSourceLabel() {
    if (DD.state.repeater.selectedHistoryId) return '<span class="chip chip--ice">历史记录</span>';
    if (DD.state.repeater.selectedOriginalId) return '<span class="chip chip--muted">捕获请求</span>';
    return '<span class="chip chip--muted">新请求</span>';
  }

  function filteredOriginals() {
    var query = String(DD.state.repeater.query || '').trim().toLowerCase();
    return DD.state.repeater.originals.filter(function (original) {
      if (!query) return true;
      return [original.method, original.host, original.path, original.url].join(' ').toLowerCase().indexOf(query) >= 0;
    });
  }

  function renderOriginal(original) {
    var selected = DD.state.repeater.selectedOriginalId === original.id;
    return '<button type="button" class="mini-item' + (selected ? ' is-selected' : '') + '" data-action="repeater.selectOriginal" data-id="' + U.esc(original.id) + '" title="' + U.esc(original.url) + '">' +
      '<span class="mini-item__top">' + UI.methodBadge(original.method) + '<span class="mini-item__path">' + U.esc(original.path) + '</span></span>' +
      '<span class="mini-item__meta"><span class="truncate">' + U.esc(original.host) + '</span><span class="spacer"></span><span class="chip chip--muted">' + U.esc(original.source) + '</span></span>' +
    '</button>';
  }

  function renderHistory(entry) {
    var selected = DD.state.repeater.selectedHistoryId === entry.id;
    var status = entry.success ? UI.statusBadge(entry.statusCode) : '<span class="status status--5xx"><span class="dot"></span>失败</span>';
    return '<button type="button" class="mini-item mini-item--history' + (selected ? ' is-selected' : '') + '" data-action="repeater.selectHistory" data-id="' + U.esc(entry.id) + '" title="' + U.esc(entry.url) + '">' +
      '<span class="mini-item__top">' + status + UI.methodBadge(entry.method) + '<span class="mini-item__path">' + U.esc(entry.path) + '</span></span>' +
      '<span class="mini-item__meta"><span>' + U.esc(entry.host) + '</span><span class="spacer"></span><span class="num">' + U.fmtMs(entry.duration) + '</span><span class="dim">' + U.fmtRelative(entry.at) + '</span></span>' +
    '</button>';
  }

  function renderOriginalsPanel() {
    var originals = filteredOriginals();
    var state = DD.state;
    return '<section class="panel repeater-side-panel originals-panel">' +
      '<div class="panel-head"><span class="panel-title">原始请求</span><span class="panel-count">' + state.repeater.originals.length + '</span><span class="spacer"></span><span class="panel-note">选择后载入编辑器</span></div>' +
      '<div class="side-search"><label class="search">' + UI.icon('search', 'icon--sm') + '<input class="input" id="repeater-search" name="repeater-search" type="search" data-repeater-search value="' + U.esc(state.repeater.query) + '" placeholder="筛选 URL、主机或方法…" aria-label="筛选原始请求"></label></div>' +
      '<div class="mini-list scroll" id="repeater-originals">' +
        (originals.length ? originals.map(renderOriginal).join('') : UI.empty({ icon: 'search', compact: true, title: '没有匹配的请求', text: '调整关键词，或从实时流量发送一个请求到重放器。' })) +
      '</div>' +
      '<div class="side-foot"><span>' + (state.repeater.originals.length ? '来自捕获与示例' : '暂无原始请求') + '</span><span class="spacer"></span><span class="mono dim">' + originals.length + ' / ' + state.repeater.originals.length + '</span></div>' +
    '</section>';
  }

  function renderHistoryPanel() {
    var state = DD.state;
    return '<section class="panel repeater-side-panel history-panel">' +
      '<div class="panel-head"><span class="panel-title">重放历史</span><span class="panel-count">' + state.repeater.history.length + '</span><span class="spacer"></span>' +
        UI.button({ action: 'repeater.clearHistory', icon: 'trash', variant: 'ghost', size: 'sm', iconOnly: true, title: '清空重放历史', disabled: !state.repeater.history.length }) +
      '</div>' +
      '<div class="mini-list scroll" id="repeater-history">' +
        (state.repeater.history.length ? state.repeater.history.map(renderHistory).join('') : UI.empty({ icon: 'replay', compact: true, title: '暂无重放历史', text: '发送请求后，结果会在此累积。' })) +
      '</div>' +
      '<div class="side-foot"><span class="chip chip--proto">批量重放 · 规划中</span><span class="spacer"></span><span class="mono dim">最多 1,000 条</span></div>' +
    '</section>';
  }

  function renderHeadersEditor() {
    var editor = DD.state.repeater.editor;
    if (!editor.headers.length) {
      return '<div class="header-empty">尚未添加 Header</div>';
    }
    return editor.headers.map(function (header, index) {
      return '<div class="header-row">' +
        '<input class="input header-row__key" name="repeater-header-name-' + index + '" value="' + U.esc(header.name) + '" placeholder="Header 名称" spellcheck="false" aria-label="Header 名称" data-rheader data-index="' + index + '" data-part="name">' +
        '<input class="input header-row__value" name="repeater-header-value-' + index + '" value="' + U.esc(header.value) + '" placeholder="Header 值" spellcheck="false" aria-label="Header 值" data-rheader data-index="' + index + '" data-part="value">' +
        '<button type="button" class="icon-btn icon-btn--sm" data-action="repeater.header.remove" data-index="' + index + '" title="删除 Header" aria-label="删除 Header">' + UI.icon('close', 'icon--xs') + '</button>' +
      '</div>';
    }).join('');
  }

  function renderRequestPanel() {
    var state = DD.state;
    var editor = state.repeater.editor;
    var methodOptions = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'HEAD'].map(function (method) {
      return '<option value="' + method + '"' + (editor.method === method ? ' selected' : '') + '>' + method + '</option>';
    }).join('');
    var body = state.repeater.requestTab === 'body';
    return '<section class="panel repeater-request-panel" aria-label="重放请求编辑器">' +
      '<div class="request-bar">' +
        '<select class="select request-method" id="repeater-method" name="repeater-method" data-repeater-field="method" aria-label="请求方法">' + methodOptions + '</select>' +
        '<label class="request-url"><input class="input" id="repeater-url" name="repeater-url" value="' + U.esc(editor.url) + '" data-repeater-field="url" spellcheck="false" placeholder="https://api.example.test/v1/orders" aria-label="请求 URL"></label>' +
        UI.button({ action: 'repeater.send', label: state.repeater.sending ? '发送中…' : '发送', icon: 'send', variant: 'primary', size: 'sm', disabled: state.repeater.sending, className: 'send-button' }) +
      '</div>' +
      (state.repeater.sending ? '<div class="progress"><div class="progress__bar"></div></div>' : '') +
      '<div class="editor-error" id="repeater-error"' + (state.repeater.error ? '' : ' hidden') + '>' + UI.icon('alert', 'icon--xs') + '<span>' + U.esc(state.repeater.error || '') + '</span></div>' +
      '<div class="request-tabs">' +
        '<div class="tabs tabs--sm" role="tablist" aria-label="请求编辑区">' +
          '<button type="button" class="tabs__btn" role="tab" aria-selected="' + (!body) + '" data-action="repeater.tab" data-value="headers">Headers</button>' +
          '<button type="button" class="tabs__btn" role="tab" aria-selected="' + body + '" data-action="repeater.tab" data-value="body">Body</button>' +
        '</div>' +
        '<span class="dirty-mark" data-repeater-dirty' + (editor.dirty ? '' : ' hidden') + '>● 已修改</span>' +
        '<span class="spacer"></span>' + selectedSourceLabel() +
        '<span class="request-hint">直连目标 · 不经过代理</span>' +
      '</div>' +
      '<div class="request-editor scroll">' +
        (body
          ? '<div class="body-toolbar"><span class="editor-section__title">请求正文</span><span class="editor-section__hint">JSON / 文本</span><span class="spacer"></span>' + UI.button({ action: 'repeater.formatJson', label: '格式化 JSON', icon: 'code', variant: 'ghost', size: 'xs' }) + '</div>' +
            '<textarea class="textarea repeater-body" id="repeater-body" name="repeater-body" spellcheck="false" data-repeater-field="body" aria-label="请求正文">' + U.esc(editor.body) + '</textarea>'
          : '<div class="body-toolbar"><span class="editor-section__title">请求头</span><span class="editor-section__hint">' + editor.headers.length + ' 项</span><span class="spacer"></span>' + UI.button({ action: 'repeater.header.add', label: '添加 Header', icon: 'plus', variant: 'ghost', size: 'xs' }) + '</div>' +
            '<div class="header-editor">' + renderHeadersEditor() + '</div>') +
      '</div>' +
    '</section>';
  }

  function renderResponse() {
    var state = DD.state;
    var response = S.repeaterResponse();
    if (state.repeater.sending) {
      return '<div class="response-loading">' +
        '<div class="response-loading__head"><span class="skeleton" style="width:90px;height:12px"></span><span class="skeleton" style="width:56px;height:12px"></span><span class="skeleton" style="width:70px;height:12px"></span></div>' +
        '<div class="skeleton" style="width:72%;height:10px"></div>' +
        '<div class="skeleton" style="width:58%;height:10px"></div>' +
        '<div class="skeleton" style="width:64%;height:10px"></div>' +
        '<div class="skeleton" style="width:44%;height:10px"></div>' +
        '<p class="response-loading__hint">正在直连目标，等待响应…</p>' +
      '</div>';
    }
    if (!response) {
      return UI.empty({
        icon: 'send',
        title: '发送后在此查看响应',
        text: '重放器直接连接目标服务器，不经过本地代理。编辑 URL 与正文后点击发送。',
        actions: UI.button({ action: 'repeater.new', label: '新建请求', icon: 'plus', variant: 'secondary', size: 'sm' })
      });
    }
    var tab = state.repeater.responseTab;
    var mode = state.repeater.responseMode;
    var size = response.body ? U.byteLength(response.body) : 0;
    var isFailure = response.statusCode === 0 || response.success === false;
    var body;
    if (isFailure) {
      body = '<div class="response-failure">' + UI.icon('alert-circle', 'icon--xl') + '<strong>请求失败</strong><span>' + U.esc(response.error || '目标没有返回响应。') + '</span></div>';
    } else if (tab === 'headers') {
      body = UI.headerKv(response.headers);
    } else if (tab === 'diff') {
      body = UI.diffView(S.repeaterBaseline(), response.body || '');
    } else {
      body = UI.codeBody({ body: response.body, contentType: 'application/json; charset=utf-8', mode: mode });
    }
    return '<div class="response-summary">' +
        (isFailure ? '<span class="status status--5xx"><span class="dot"></span>失败</span>' : UI.statusBadge(response.statusCode) + '<span class="response-status-text">' + U.esc(response.statusText || '') + '</span>') +
        '<span class="meta-sep">·</span><span class="num">' + U.fmtMs(response.duration) + '</span>' +
        '<span class="meta-sep">·</span><span class="num">' + U.fmtBytes(size) + '</span>' +
        '<span class="meta-sep">·</span><span class="num">' + U.fmtClock(response.at || Date.now()) + '</span>' +
        '<span class="spacer"></span>' +
        '<span class="chip chip--ice">' + (state.repeater.selectedHistoryId ? '重放响应' : '原始响应') + '</span>' +
      '</div>' +
      '<div class="response-toolbar">' +
        '<div class="tabs tabs--sm" role="tablist" aria-label="响应视图">' +
          '<button type="button" class="tabs__btn" role="tab" aria-selected="' + (tab === 'headers') + '" data-action="repeater.responseTab" data-value="headers">Headers</button>' +
          '<button type="button" class="tabs__btn" role="tab" aria-selected="' + (tab === 'body') + '" data-action="repeater.responseTab" data-value="body">Body</button>' +
          '<button type="button" class="tabs__btn" role="tab" aria-selected="' + (tab === 'diff') + '" data-action="repeater.responseTab" data-value="diff">差异</button>' +
        '</div>' +
        '<span class="spacer"></span>' +
        (tab === 'body' && !isFailure ? UI.segmented({ items: [{ value: 'pretty', label: '美化' }, { value: 'raw', label: '原始' }, { value: 'hex', label: '十六进制' }], value: mode, action: 'repeater.responseMode', ice: true, ariaLabel: '响应显示模式' }) : '') +
      '</div>' +
      '<div class="response-content scroll" id="repeater-response">' + body + '</div>';
  }

  function render() {
    var state = DD.state;
    return '<div class="view repeater-view">' +
      UI.viewHead({
        num: '03',
        english: 'REPEATER',
        title: '重放器',
        subtitle: '编辑请求并直接发送到目标，不经过本地代理 · 结果写入重放历史',
        badge: '<span class="chip chip--ice"><span class="dot"></span>直连目标</span>',
        actions: UI.button({ action: 'repeater.new', label: '新建请求', icon: 'plus', variant: 'secondary', size: 'sm' })
      }) +
      '<div class="repeater-layout">' +
        '<aside class="repeater-side">' + renderOriginalsPanel() + renderHistoryPanel() + '</aside>' +
        '<div class="repeater-main">' + renderRequestPanel() +
          '<section class="panel repeater-response-panel" aria-label="重放响应" id="repeater-response-panel">' + renderResponse() + '</section>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  function patchOriginals() {
    var wrap = document.getElementById('repeater-originals');
    if (wrap) wrap.innerHTML = filteredOriginals().length ? filteredOriginals().map(renderOriginal).join('') : UI.empty({ icon: 'search', compact: true, title: '没有匹配的请求', text: '调整关键词，或从实时流量发送一个请求到重放器。' });
  }

  function patchDirty() {
    var editor = DD.state.repeater.editor;
    var chip = document.querySelector('[data-repeater-dirty]');
    if (chip) chip.hidden = !editor.dirty;
    var error = document.getElementById('repeater-error');
    if (error) error.hidden = true;
  }

  function patchValidation() {
    var error = document.getElementById('repeater-error');
    var message = DD.state.repeater.error;
    if (!error) return;
    error.hidden = !message;
    error.innerHTML = UI.icon('alert', 'icon--xs') + '<span>' + U.esc(message || '') + '</span>';
  }

  function patchEditorBody() {
    var area = document.querySelector('[data-repeater-field="body"]');
    if (area) area.value = DD.state.repeater.editor.body;
    patchDirty();
  }

  DD.views = DD.views || {};
  DD.views.repeater = {
    render: render,
    patchOriginals: patchOriginals,
    patchDirty: patchDirty,
    patchValidation: patchValidation,
    patchEditorBody: patchEditorBody
  };
})();
