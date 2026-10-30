(function () {
  'use strict';

  var DD = window.DD;
  var U = DD.utils;
  var UI = DD.ui;
  var S = DD.selectors;

  function phaseLabel(phase) {
    return phase === 'response' ? '响应阶段' : '请求阶段';
  }

  function phaseChip(phase) {
    return '<span class="chip ' + (phase === 'response' ? 'chip--ice' : 'chip--amber') + '">' + phaseLabel(phase) + '</span>';
  }

  function countdown(item, compact) {
    var ms = item.remainingMs == null ? 30000 : item.remainingMs;
    var pct = Math.max(0, Math.min(100, (ms / 30000) * 100));
    var sec = Math.max(0, Math.ceil(ms / 1000));
    return '<span class="countdown' + (compact ? ' countdown--compact' : '') + (sec <= 10 ? ' is-urgent' : '') + '" data-countdown-id="' + U.esc(item.id) + '">' +
      '<span class="countdown__track"><span class="countdown__bar" style="width:' + pct + '%"></span></span>' +
      '<span class="countdown__text">' + sec + 's</span>' +
    '</span>';
  }

  function renderQueueItem(item) {
    var selected = DD.state.intercept.selectedId === item.id;
    var classes = ['queue-item'];
    if (selected) classes.push('is-selected');
    if (item.modified) classes.push('is-modified');
    return '<button type="button" class="' + classes.join(' ') + '" data-action="intercept.select" data-id="' + U.esc(item.id) + '" title="' + U.esc(item.url) + '">' +
      '<span class="queue-item__top">' +
        UI.methodBadge(item.method) +
        phaseChip(item.phase) +
        (item.response ? UI.statusBadge(item.response.statusCode) : '') +
        '<span class="spacer"></span>' +
        '<span class="queue-item__time">' + U.fmtRelative(item.timestamp) + '</span>' +
      '</span>' +
      '<span class="queue-item__path"><span class="queue-item__host">' + U.esc(item.host) + '</span><span class="queue-item__url">' + U.esc(item.path) + '</span></span>' +
      '<span class="queue-item__bottom">' +
        '<span class="queue-item__id">#' + U.esc(item.id) + '</span>' +
        (item.modified ? '<span class="chip chip--amber">已修改</span>' : '') +
        '<span class="spacer"></span>' +
        countdown(item, true) +
      '</span>' +
    '</button>';
  }

  function headerRows(item, section) {
    var headers = section === 'response' ? item.draft.responseHeaders : item.draft.headers;
    if (!headers || !headers.length) {
      return '<div class="header-empty">尚未添加 Header</div>';
    }
    return headers.map(function (header, index) {
      return '<div class="header-row">' +
        '<input class="input header-row__key" name="intercept-' + section + '-header-name-' + index + '" value="' + U.esc(header.name) + '" placeholder="Header 名称" spellcheck="false" aria-label="Header 名称" data-qheader data-qsection="' + section + '" data-qindex="' + index + '" data-qpart="name">' +
        '<input class="input header-row__value" name="intercept-' + section + '-header-value-' + index + '" value="' + U.esc(header.value) + '" placeholder="Header 值" spellcheck="false" aria-label="Header 值" data-qheader data-qsection="' + section + '" data-qindex="' + index + '" data-qpart="value">' +
        '<button type="button" class="icon-btn icon-btn--sm" data-action="intercept.header.remove" data-section="' + section + '" data-index="' + index + '" title="删除 Header" aria-label="删除 Header">' + UI.icon('close', 'icon--xs') + '</button>' +
      '</div>';
    }).join('');
  }

  function sectionHead(title, count, section) {
    return '<div class="editor-section__head"><span class="editor-section__title">' + title + '</span>' +
      (count != null ? '<span class="panel-count">' + count + '</span>' : '') +
      '<span class="spacer"></span>' +
      '<button type="button" class="btn btn--ghost btn--xs" data-action="intercept.header.add" data-section="' + section + '">' + UI.icon('plus', 'icon--xs') + '<span>添加 Header</span></button>' +
    '</div>';
  }

  function renderRequestEditor(item) {
    var methodOptions = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'HEAD'].map(function (method) {
      return '<option value="' + method + '"' + (item.draft.method === method ? ' selected' : '') + '>' + method + '</option>';
    }).join('');
    return '<div class="editor-scroll scroll">' +
      '<section class="editor-section">' +
        '<div class="editor-section__head"><span class="editor-section__title">请求行</span><span class="editor-section__hint">修改后可直接转发</span></div>' +
        '<div class="editor-line">' +
          '<select class="select editor-line__method" id="intercept-method" name="intercept-method" data-qfield="method" aria-label="请求方法">' + methodOptions + '</select>' +
          '<input class="input editor-line__url" id="intercept-url" name="intercept-url" value="' + U.esc(item.draft.url) + '" spellcheck="false" data-qfield="url" aria-label="请求 URL">' +
        '</div>' +
      '</section>' +
      '<section class="editor-section">' +
        sectionHead('请求头', item.draft.headers.length, 'request') +
        '<div class="header-editor">' + headerRows(item, 'request') + '</div>' +
      '</section>' +
      '<section class="editor-section editor-section--grow">' +
        '<div class="editor-section__head"><span class="editor-section__title">请求正文</span><span class="editor-section__hint">' + (item.request.body === item.draft.body ? '未修改' : '已修改') + '</span></div>' +
        '<textarea class="textarea editor-body" id="intercept-body" name="intercept-body" spellcheck="false" data-qfield="body" aria-label="请求正文">' + U.esc(item.draft.body) + '</textarea>' +
      '</section>' +
    '</div>';
  }

  function renderResponseEditor(item) {
    return '<div class="editor-scroll scroll">' +
      '<section class="editor-section">' +
        '<div class="editor-section__head"><span class="editor-section__title">响应状态</span><span class="editor-section__hint">仅响应阶段可修改</span></div>' +
        '<div class="editor-line editor-line--status">' +
          '<input class="input editor-status" id="intercept-status" name="intercept-status" type="number" min="100" max="599" value="' + U.esc(item.draft.responseStatus) + '" data-qfield="statusCode" aria-label="响应状态码">' +
          '<span class="status">' + U.esc(U.statusText(item.draft.responseStatus) || '自定义状态') + '</span>' +
        '</div>' +
      '</section>' +
      '<section class="editor-section">' +
        sectionHead('响应头', item.draft.responseHeaders.length, 'response') +
        '<div class="header-editor">' + headerRows(item, 'response') + '</div>' +
      '</section>' +
      '<section class="editor-section editor-section--grow">' +
        '<div class="editor-section__head"><span class="editor-section__title">响应正文</span><span class="editor-section__hint">' + (item.response && item.response.body === item.draft.responseBody ? '未修改' : '已修改') + '</span></div>' +
        '<textarea class="textarea editor-body" id="intercept-response-body" name="intercept-response-body" spellcheck="false" data-qfield="responseBody" aria-label="响应正文">' + U.esc(item.draft.responseBody) + '</textarea>' +
      '</section>' +
    '</div>';
  }

  function renderEditor() {
    var item = S.selectedQueue();
    if (!item) {
      return UI.empty({
        icon: 'bell',
        title: '选择一条拦截请求',
        text: '左侧队列中的请求会在这里展开。修改 Header 或正文后，可选择「转发修改后」。'
      });
    }
    var tab = DD.state.intercept.editorTab;
    var isRequest = tab === 'request';
    var showResponsePlaceholder = !isRequest && item.phase === 'request';
    var content;
    if (showResponsePlaceholder) {
      content = '<div class="empty editor-placeholder">' +
        '<div class="empty__icon">' + UI.icon('clock', 'icon--2xl') + '</div>' +
        '<div class="empty__title">响应尚未返回</div>' +
        '<p class="empty__text">当前请求处于请求阶段。转发后可在实时流量查看响应；如需修改响应，请在响应阶段拦截。</p>' +
      '</div>';
    } else {
      content = isRequest ? renderRequestEditor(item) : renderResponseEditor(item);
    }
    return '<div class="editor-head">' +
        '<div class="editor-head__top">' +
          '<div class="editor-title">' + UI.methodBadge(item.method) + '<span class="editor-url" title="' + U.esc(item.draft.url) + '">' + U.esc(item.draft.url) + '</span></div>' +
          countdown(item, false) +
        '</div>' +
        '<div class="editor-head__meta">' +
          phaseChip(item.phase) +
          (item.modified ? '<span class="chip chip--amber" data-queue-dirty-chip>已修改</span>' : '<span class="chip chip--muted" data-queue-dirty-chip>原始</span>') +
          '<span class="meta-sep">·</span><span>到达于 ' + U.fmtClock(item.timestamp) + '</span>' +
          '<span class="meta-sep">·</span><span>超时后自动转发原始请求</span>' +
          '<span class="spacer"></span>' +
          '<span class="editor-id num">#' + U.esc(item.id) + '</span>' +
        '</div>' +
      '</div>' +
      '<div class="tabs" role="tablist" aria-label="修改请求或响应">' +
        '<button type="button" class="tabs__btn" role="tab" aria-selected="' + isRequest + '" data-action="intercept.editor.tab" data-value="request">请求</button>' +
        '<button type="button" class="tabs__btn" role="tab" aria-selected="' + (!isRequest) + '" data-action="intercept.editor.tab" data-value="response">响应' + (item.response ? ' ' + UI.statusBadge(item.response.statusCode) : '') + '</button>' +
        '<span class="tabs__meta">' + (item.modified ? '<span class="dirty-mark">● 已修改</span>' : '未修改') + '</span>' +
      '</div>' +
      '<div class="editor-content">' + content + '</div>' +
      '<div class="editor-foot">' +
        UI.button({ action: 'intercept.drop', label: '丢弃请求', icon: 'trash', variant: 'danger', size: 'sm' }) +
        '<span class="editor-foot__hint">' + (item.phase === 'request' ? '转发后模拟返回响应并写入流量列表' : '响应修改会随转发一并写回') + '</span>' +
        '<span class="spacer"></span>' +
        UI.button({ action: 'intercept.forwardOriginal', label: '转发原始', icon: 'arrow-right', variant: 'secondary', size: 'sm' }) +
        UI.button({ action: 'intercept.forwardModified', label: '转发修改后', icon: 'send', variant: 'primary', size: 'sm', disabled: !item.modified, attrs: 'data-queue-forward-modified="' + U.esc(item.id) + '"' }) +
      '</div>';
  }

  function render() {
    var state = DD.state;
    var queue = state.intercept.queue;
    var enabled = state.intercept.enabled;
    var badge = '<span class="chip ' + (enabled && queue.length ? 'chip--amber' : 'chip--muted') + '"><span class="dot"></span>' + (enabled ? queue.length + ' 条待处理' : '拦截已暂停') + '</span>';
    var actions =
      UI.switchControl({ action: 'intercept.toggle', checked: enabled, label: enabled ? '拦截开启' : '拦截关闭', name: 'intercept-enabled' }) +
      UI.button({ action: 'intercept.rules.open', label: '规则', icon: 'filter', variant: 'secondary', size: 'sm' }) +
      UI.button({ action: 'intercept.forwardAll', label: '全部转发', icon: 'send', variant: 'secondary', size: 'sm', disabled: !queue.length }) +
      UI.button({ action: 'intercept.dropAll', label: '全部丢弃', icon: 'trash', variant: 'danger', size: 'sm', disabled: !queue.length });
    var queueContent = queue.length
      ? queue.map(renderQueueItem).join('')
      : UI.empty({
        icon: 'bell',
        compact: false,
        title: '队列为空',
        text: enabled ? '拦截已开启。命中规则的请求会在此等待处理。' : '拦截当前关闭。打开拦截后，匹配规则的请求会进入队列。',
        actions: UI.button({ action: 'intercept.reload', label: '载入示例请求', icon: 'download', variant: 'secondary', size: 'sm' }) +
          (enabled ? '' : UI.button({ action: 'intercept.toggle', label: '开启拦截', icon: 'play', variant: 'primary', size: 'sm' }))
      });

    return '<div class="view intercept-view">' +
      UI.viewHead({
        num: '02',
        english: 'INTERCEPT',
        title: '拦截队列',
        subtitle: '命中规则的请求在此等待处理 · 30 秒超时自动转发原始请求（原型模拟）',
        badge: badge,
        actions: actions
      }) +
      (!enabled && queue.length ? '<div class="banner banner--warn">' + UI.icon('pause', 'icon--sm') + '<span class="banner__text">拦截已暂停，现有 ' + queue.length + ' 条请求仍待处理</span>' + UI.button({ action: 'intercept.toggle', label: '恢复拦截', size: 'xs', variant: 'secondary' }) + '</div>' : '') +
      '<div class="intercept-layout">' +
        '<section class="panel queue-panel" aria-label="拦截队列">' +
          '<div class="panel-head"><span class="panel-title">等待处理的请求</span><span class="panel-count">' + queue.length + '</span><span class="spacer"></span><span class="queue-panel__legend"><span class="dot"></span> 30s 后自动 Forward</span></div>' +
          '<div class="queue-list" id="queue-list">' + queueContent + '</div>' +
          '<div class="queue-foot">' +
            '<span>' + (enabled ? '拦截匹配按规则 OR 计算' : '拦截暂停，倒计时已停止') + '</span>' +
            '<span class="spacer"></span>' +
            UI.button({ action: 'intercept.reload', label: '载入示例', icon: 'reset', variant: 'ghost', size: 'xs' }) +
          '</div>' +
        '</section>' +
        '<section class="panel queue-editor" id="queue-editor" aria-label="拦截编辑器">' + renderEditor() + '</section>' +
      '</div>' +
    '</div>';
  }

  function renderRuleCard(rule, index) {
    var methodOptions = ['ANY', 'GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'].map(function (method) {
      return '<option value="' + method + '"' + (rule.method === method ? ' selected' : '') + '>' + (method === 'ANY' ? '全部方法' : method) + '</option>';
    }).join('');
    return '<div class="rule-card' + (rule.enabled ? '' : ' is-disabled') + '">' +
      '<div class="rule-card__head">' +
        '<label class="switch switch--ice"><input type="checkbox" name="intercept-rule-enabled-' + index + '" data-action="intercept.rule.toggle" data-index="' + index + '" ' + (rule.enabled ? 'checked' : '') + ' aria-label="启用规则"><span class="switch__track"></span></label>' +
        '<span class="rule-card__index">RULE ' + U.pad2(index + 1) + '</span>' +
        '<span class="spacer"></span>' +
        '<button type="button" class="icon-btn icon-btn--sm" data-action="intercept.rule.remove" data-index="' + index + '" title="删除规则" aria-label="删除规则">' + UI.icon('trash', 'icon--xs') + '</button>' +
      '</div>' +
      '<div class="rule-grid">' +
        '<label class="rule-field"><span>方法</span><select class="select" name="rule-' + index + '-method" data-rule-index="' + index + '" data-rule-field="method">' + methodOptions + '</select></label>' +
        '<label class="rule-field"><span>主机</span><input class="input" name="rule-' + index + '-host" value="' + U.esc(rule.host) + '" placeholder="api.acme.test" data-rule-index="' + index + '" data-rule-field="host"></label>' +
        '<label class="rule-field rule-field--wide"><span>URL 模式</span><input class="input" name="rule-' + index + '-pattern" value="' + U.esc(rule.pattern) + '" placeholder="*/v1/auth/*" data-rule-index="' + index + '" data-rule-field="pattern"></label>' +
        '<label class="rule-field rule-field--wide"><span>内容类型</span><input class="input" name="rule-' + index + '-content-type" value="' + U.esc(rule.contentType) + '" placeholder="application/json（可留空）" data-rule-index="' + index + '" data-rule-field="contentType"></label>' +
      '</div>' +
      '<p class="rule-note">' + U.esc(rule.note || '') + '</p>' +
    '</div>';
  }

  function renderRulesDrawer() {
    var state = DD.state;
    if (!state.ui.rulesOpen || !state.intercept.rulesDraft) return '';
    var rules = state.intercept.rulesDraft;
    var cards = rules.length ? rules.map(renderRuleCard).join('') :
      UI.empty({ icon: 'filter', compact: true, title: '暂无规则', text: '未配置规则时，所有请求都会被拦截。' });
    return '<div class="overlay overlay--drawer">' +
      '<div class="drawer-backdrop" data-action="intercept.rules.close"></div>' +
      '<aside class="drawer rules-drawer" role="dialog" aria-modal="true" aria-labelledby="rules-title">' +
        '<div class="drawer__head">' +
          '<div><div class="eyebrow"><span class="eyebrow__num">RULES</span><span>INTERCEPT</span></div><div class="drawer__title" id="rules-title">拦截规则</div><div class="drawer__sub">无规则时拦截全部；多条规则按 OR 匹配</div></div>' +
          '<span class="spacer"></span>' +
          UI.button({ action: 'intercept.rules.close', icon: 'close', variant: 'ghost', size: 'sm', iconOnly: true, title: '关闭规则' }) +
        '</div>' +
        '<div class="drawer__body">' +
          '<div class="rules-hint">' + UI.icon('info', 'icon--sm') + '<span>URL 模式支持 <code>*</code> 与 <code>?</code> 通配。规则仅保存在原型内存中，不会写入后端。</span></div>' +
          '<div class="rules-list">' + cards + '</div>' +
          UI.button({ action: 'intercept.rule.add', label: '新增规则', icon: 'plus', variant: 'secondary', size: 'sm', block: true, className: 'rules-add' }) +
        '</div>' +
        '<div class="drawer__foot">' +
          UI.button({ action: 'intercept.rules.close', label: '取消', variant: 'ghost', size: 'sm' }) +
          UI.button({ action: 'intercept.rules.save', label: '保存规则', icon: 'check', variant: 'primary', size: 'sm' }) +
        '</div>' +
      '</aside>' +
    '</div>';
  }

  function patchCountdowns() {
    var queue = DD.state.intercept.queue;
    queue.forEach(function (item) {
      var ms = item.remainingMs == null ? 30000 : item.remainingMs;
      var pct = Math.max(0, Math.min(100, (ms / 30000) * 100));
      var sec = Math.max(0, Math.ceil(ms / 1000));
      document.querySelectorAll('[data-countdown-id="' + item.id + '"]').forEach(function (node) {
        var bar = node.querySelector('.countdown__bar');
        var text = node.querySelector('.countdown__text');
        if (bar) bar.style.width = pct + '%';
        if (text) text.textContent = sec + 's';
        node.classList.toggle('is-urgent', sec > 0 && sec <= 10);
      });
    });
  }

  function patchDirty() {
    var item = S.selectedQueue();
    if (!item) return;
    var btn = document.querySelector('[data-queue-forward-modified]');
    if (btn) btn.disabled = !item.modified;
    var chip = document.querySelector('[data-queue-dirty-chip]');
    if (chip) {
      chip.textContent = item.modified ? '已修改' : '原始';
      chip.className = 'chip ' + (item.modified ? 'chip--amber' : 'chip--muted');
    }
    var tabsMeta = document.querySelector('.queue-editor .tabs__meta');
    if (tabsMeta) {
      tabsMeta.innerHTML = item.modified ? '<span class="dirty-mark">● 已修改</span>' : '未修改';
    }
  }

  DD.views = DD.views || {};
  DD.views.intercept = {
    render: render,
    renderRulesDrawer: renderRulesDrawer,
    patchCountdowns: patchCountdowns,
    patchDirty: patchDirty
  };
})();
