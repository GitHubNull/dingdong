(function () {
  'use strict';

  var DD = window.DD;
  var U = DD.utils;
  var UI = DD.ui;
  var A = DD.actions;
  var S = DD.selectors;

  function currentFilters() {
    return DD.state.capture.filters;
  }

  function renderEmptyRow() {
    var state = DD.state;
    var filtered = S.filteredCapture();
    var actions;
    if (!state.capture.items.length) {
      actions = UI.button({ action: state.proxy.running ? 'capture.loadSamples' : 'proxy.toggle', label: state.proxy.running ? '载入示例流量' : '启动代理', icon: state.proxy.running ? 'download' : 'play', variant: 'primary', size: 'sm' }) +
        UI.button({ action: 'capture.empty.guide', label: '配置说明', icon: 'info', variant: 'secondary', size: 'sm' });
      return '<tr><td colspan="10"><div class="capture-empty">' +
        '<div class="empty state-grid">' +
          '<div class="empty__icon">' + UI.icon('bell', 'icon--2xl') + '</div>' +
          '<div class="empty__title">还没有捕获到流量</div>' +
          '<p class="empty__text">把浏览器或终端的 HTTP 代理指向 <code class="inline-code">127.0.0.1:' + DD.state.proxy.port + '</code>，再安装根 CA 即可开始捕获 HTTPS。</p>' +
          '<div class="empty__actions">' + actions + '</div>' +
          '<div class="capture-empty__steps"><span><b>01</b> 配置代理</span><span><b>02</b> 信任 CA</span><span><b>03</b> 访问授权目标</span></div>' +
        '</div></div></td></tr>';
    }
    return '<tr><td colspan="10"><div class="capture-empty">' +
      '<div class="empty">' +
        '<div class="empty__icon">' + UI.icon('search', 'icon--2xl') + '</div>' +
        '<div class="empty__title">没有匹配的请求</div>' +
        '<p class="empty__text">尝试更换关键词，或重置当前筛选条件。</p>' +
        '<div class="empty__actions">' + UI.button({ action: 'capture.filters.reset', label: '重置筛选', icon: 'reset', variant: 'secondary', size: 'sm' }) + '</div>' +
      '</div></div></td></tr>';
  }

  function renderRow(item) {
    var state = DD.state;
    var checked = state.capture.checkedIds.indexOf(item.id) >= 0;
    var selected = state.capture.selectedId === item.id;
    var pending = item.state === 'pending';
    var classes = ['capture-row'];
    if (selected) classes.push('is-selected');
    if (pending) classes.push('is-pending');
    if (item.color) classes.push('row-color--' + item.color);
    var note = item.note ? '<span class="row-note" title="' + U.esc(item.note) + '">' + UI.icon('file', 'icon--xs') + '</span>' : '';
    var modified = item.isModified ? '<span class="row-flag">已修改</span>' : '';
    return '<tr class="' + classes.join(' ') + '" data-action="capture.select" data-id="' + U.esc(item.id) + '" tabindex="0" aria-selected="' + selected + '">' +
      '<td class="col-check cell--center"><input class="check" type="checkbox" name="capture-row-select" data-action="capture.check" data-id="' + U.esc(item.id) + '" aria-label="选择请求" ' + (checked ? 'checked' : '') + '></td>' +
      '<td class="col-seq cell--num cell--soft">' + item.seq + '</td>' +
      '<td class="col-method">' + UI.methodBadge(item.method) + '</td>' +
      '<td class="col-path"><div class="hostpath"><span class="hostpath__host" title="' + U.esc(item.host) + '">' + U.esc(item.host) + '</span><span class="hostpath__path" title="' + U.esc(item.url) + '">' + U.esc(item.path) + '</span>' + note + modified + '</div></td>' +
      '<td class="col-status">' + UI.statusBadge(item.statusCode) + '</td>' +
      '<td class="col-size cell--num">' + (pending ? '<span class="dim">—</span>' : U.fmtBytes(item.responseLength)) + '</td>' +
      '<td class="col-duration cell--num">' + (pending ? '<span class="dim">—</span>' : U.fmtMs(item.duration)) + '</td>' +
      '<td class="col-time cell--num cell--muted" title="' + U.esc(new Date(item.timestamp).toLocaleString('zh-CN')) + '">' + U.fmtDateTime(item.timestamp) + '</td>' +
      '<td class="col-type"><span class="type">' + U.typeLabel(item.type) + '</span></td>' +
      '<td class="col-open cell--center">' + (pending ? '' : '<button type="button" class="row-send" data-action="capture.sendOne" data-id="' + U.esc(item.id) + '" title="发送到重放器" aria-label="发送到重放器">' + UI.icon('send', 'icon--xs') + '</button>') + '</td>' +
    '</tr>';
  }

  function renderSelectionBar() {
    var state = DD.state;
    var checked = state.capture.checkedIds.length;
    if (!checked) {
      return '<span class="table-live"><span class="dot dot--live"></span><span>实时捕获</span><span class="dim">最新优先</span></span>';
    }
    return '<span class="selection-info">已选 <b>' + checked + '</b> 项</span>' +
      UI.button({ action: 'capture.batchSend', label: '发送到重放器', icon: 'send', variant: 'ice', size: 'xs' }) +
      UI.button({ action: 'capture.clearChecked', label: '清除选择', size: 'xs', variant: 'ghost' });
  }

  function renderTable() {
    var state = DD.state;
    var filtered = S.filteredCapture();
    var allChecked = filtered.length > 0 && filtered.every(function (item) { return state.capture.checkedIds.indexOf(item.id) >= 0; });
    return '<table class="data-table capture-table">' +
      '<thead><tr>' +
        '<th class="col-check cell--center"><input class="check" type="checkbox" name="capture-select-all" data-action="capture.checkAll" aria-label="全选当前结果" ' + (allChecked ? 'checked' : '') + '></th>' +
        '<th class="col-seq cell--num">#</th>' +
        '<th class="col-method">方法</th>' +
        '<th class="col-path">主机 / 路径</th>' +
        '<th class="col-status">状态</th>' +
        '<th class="col-size cell--num">大小</th>' +
        '<th class="col-duration cell--num">耗时</th>' +
        '<th class="col-time cell--num">时间</th>' +
        '<th class="col-type">类型</th>' +
        '<th class="col-open"></th>' +
      '</tr></thead>' +
      '<tbody>' + (filtered.length ? filtered.map(renderRow).join('') : renderEmptyRow()) + '</tbody>' +
    '</table>';
  }

  function renderInspector() {
    var state = DD.state;
    var item = S.selectedCapture();
    if (!item) {
      return '<div class="empty inspector-empty">' +
        '<div class="empty__icon">' + UI.icon('file', 'icon--2xl') + '</div>' +
        '<div class="empty__title">选择一条请求查看详情</div>' +
        '<p class="empty__text">左侧列表只携带元数据；请求头、响应头和正文会在这里按需展开。</p>' +
        '<div class="empty__actions">' +
          (state.capture.items.length ? '' : UI.button({ action: state.proxy.running ? 'capture.loadSamples' : 'proxy.toggle', label: state.proxy.running ? '载入示例流量' : '启动代理', icon: state.proxy.running ? 'download' : 'play', variant: 'primary', size: 'sm' })) +
        '</div>' +
      '</div>';
    }
    var tab = state.inspector.tab;
    var section = state.inspector.section;
    var mode = state.inspector.mode;
    var pending = item.state === 'pending';
    var isResponse = tab === 'response';
    var headers = isResponse ? item.responseHeaders : item.requestHeaders;
    var body = isResponse ? item.responseBody : item.requestBody;
    var contentType = isResponse ? item.contentType : (item.requestHeaders.filter(function (h) { return /^content-type$/i.test(h.name); })[0] || {}).value;
    var bodySize = isResponse ? item.responseLength : item.requestSize;
    var content;
    if (section === 'headers') {
      content = pending && isResponse
        ? '<div class="body-notice">' + UI.icon('clock', 'icon--xl') + '<strong>等待响应…</strong><span>拦截或网络延迟中，响应到达后会自动填充。</span><div class="pending-bars"><span></span><span></span><span></span></div></div>'
        : UI.headerKv(headers);
    } else if (pending && isResponse) {
      content = '<div class="body-notice">' + UI.icon('clock', 'icon--xl') + '<strong>响应尚未返回</strong><span>请求已发出，正在等待目标服务器响应。</span><div class="pending-bars"><span></span><span></span><span></span></div></div>';
    } else {
      content = UI.codeBody({
        body: body,
        contentType: contentType,
        mode: mode,
        binary: isResponse && item.binary,
        size: bodySize,
        emptyTitle: isResponse ? '没有响应正文' : '没有请求正文',
        emptyText: isResponse ? '例如 204 / 304 或响应体为空。' : '该请求没有携带正文。'
      });
    }

    return '<div class="inspector-head">' +
        '<div class="inspector-head__top">' +
          '<div class="inspector-title"><span class="method method--' + U.methodClass(item.method) + '">' + U.esc(item.method) + '</span><span class="inspector-path" title="' + U.esc(item.url) + '">' + U.esc(item.path) + '</span></div>' +
          '<div class="inspector-actions">' +
            UI.button({ action: 'capture.copyUrl', icon: 'copy', variant: 'ghost', size: 'sm', iconOnly: true, title: '复制 URL' }) +
            UI.button({ action: 'capture.copyCurl', icon: 'terminal', variant: 'ghost', size: 'sm', iconOnly: true, title: '复制为 cURL' }) +
            UI.button({ action: 'capture.sendCurrent', label: '发送到重放', icon: 'send', variant: 'secondary', size: 'sm' }) +
          '</div>' +
        '</div>' +
        '<div class="inspector-meta">' +
          UI.statusBadge(item.statusCode) +
          '<span class="inspector-status-text">' + U.esc(pending ? '等待响应' : item.statusText || '') + '</span>' +
          '<span class="meta-sep">·</span><span>' + U.esc(item.host) + '</span>' +
          '<span class="meta-sep">·</span><span class="num">' + (pending ? '—' : U.fmtBytes(item.responseLength)) + '</span>' +
          '<span class="meta-sep">·</span><span class="num">' + (pending ? '—' : U.fmtMs(item.duration)) + '</span>' +
        '</div>' +
        '<div class="inspector-connection num">' +
          '<span>' + U.esc(item.id) + '</span><span class="meta-sep">·</span>' +
          '<span>' + U.esc(item.client) + ' → ' + U.esc(item.host) + ':' + item.targetPort + '</span><span class="meta-sep">·</span>' +
          '<span>' + (item.isTLS ? 'TLS 1.3' : 'PLAIN HTTP') + '</span><span class="meta-sep">·</span><span>listen :' + item.listenPort + '</span>' +
        '</div>' +
      '</div>' +
      '<div class="tabs" role="tablist" aria-label="请求与响应">' +
        '<button type="button" class="tabs__btn" role="tab" aria-selected="' + (tab === 'request') + '" data-action="capture.inspector.tab" data-value="request">请求</button>' +
        '<button type="button" class="tabs__btn" role="tab" aria-selected="' + (tab === 'response') + '" data-action="capture.inspector.tab" data-value="response">响应 ' + UI.statusBadge(item.statusCode) + '</button>' +
        '<span class="tabs__meta">' + U.esc(U.fmtDateTime(item.timestamp)) + '</span>' +
      '</div>' +
      '<div class="inspector-subtabs">' +
        '<div class="seg seg--ice" role="group" aria-label="消息部分">' +
          '<button type="button" class="seg__btn ' + (section === 'headers' ? 'is-active' : '') + '" data-action="capture.inspector.section" data-value="headers" aria-pressed="' + (section === 'headers') + '">Headers</button>' +
          '<button type="button" class="seg__btn ' + (section === 'body' ? 'is-active' : '') + '" data-action="capture.inspector.section" data-value="body" aria-pressed="' + (section === 'body') + '">Body</button>' +
        '</div>' +
        (section === 'body' && !(pending && isResponse) ? '<div class="spacer"></div>' + UI.segmented({ items: [{ value: 'pretty', label: '美化' }, { value: 'raw', label: '原始' }, { value: 'hex', label: '十六进制' }], value: mode, action: 'capture.inspector.mode', ice: true, ariaLabel: '正文显示模式' }) + UI.button({ action: 'capture.copyBody', icon: 'copy', variant: 'ghost', size: 'sm', iconOnly: true, title: '复制正文' }) : '') +
      '</div>' +
      '<div class="inspector-body scroll" id="inspector-body">' + content + '</div>';
  }

  function render() {
    var state = DD.state;
    var running = state.proxy.running;
    var filtered = S.filteredCapture();
    var total = state.capture.items.length;
    var countText = filtered.length === total ? total + ' 条' : filtered.length + ' / ' + total + ' 条';
    var badge = running
      ? '<span class="chip chip--green"><span class="dot dot--live"></span>捕获中</span>'
      : '<span class="chip chip--muted"><span class="dot"></span>已暂停</span>';
    var filters = currentFilters();
    var methodOptions = [['', '全部方法'], ['GET', 'GET'], ['POST', 'POST'], ['PUT', 'PUT'], ['PATCH', 'PATCH'], ['DELETE', 'DELETE'], ['OPTIONS', 'OPTIONS']].map(function (pair) {
      return '<option value="' + pair[0] + '"' + (filters.method === pair[0] ? ' selected' : '') + '>' + pair[1] + '</option>';
    }).join('');

    return '<div class="view capture-view">' +
      UI.viewHead({
        num: '01',
        english: 'CAPTURE',
        title: '实时流量',
        subtitle: '通过 ' + DD.state.proxy.port + ' 端口捕获的 HTTP(S) 事务 · 列表只载入元数据，详情按需展开',
        badge: badge,
        actions: UI.button({ action: 'capture.clear', label: '清空历史', icon: 'trash', variant: 'ghost', size: 'sm', disabled: !total })
      }) +
      (running ? '' : '<div class="banner banner--warn">' + UI.icon('pause', 'icon--sm') + '<span class="banner__text">捕获已暂停 · 历史记录仍可查看</span>' + UI.button({ action: 'proxy.toggle', label: '启动代理', icon: 'play', size: 'xs', variant: 'secondary' }) + '</div>') +
      '<div class="filterbar">' +
        '<label class="search filterbar__search">' + UI.icon('search', 'icon--sm') + '<input class="input" id="capture-search" name="capture-search" type="search" data-search data-capture-filter="q" value="' + U.esc(filters.q) + '" placeholder="搜索 URL、主机、路径或备注…" aria-label="搜索请求"></label>' +
        '<select class="select filterbar__method" id="capture-method" name="capture-method" data-capture-filter="method" aria-label="筛选方法">' + methodOptions + '</select>' +
        UI.segmented({ items: [{ value: 'all', label: '全部' }, { value: '2xx', label: '2xx' }, { value: '3xx', label: '3xx' }, { value: '4xx', label: '4xx' }, { value: '5xx', label: '5xx' }], value: filters.status, action: 'capture.filter.status', ariaLabel: '状态筛选', ice: true }) +
        UI.segmented({ items: [{ value: 'all', label: 'HTTPS+HTTP' }, { value: 'https', label: 'HTTPS' }, { value: 'http', label: 'HTTP' }], value: filters.protocol, action: 'capture.filter.protocol', ariaLabel: '协议筛选', ice: true }) +
        '<span class="filterbar__count" id="capture-count">' + countText + '</span>' +
        UI.button({ action: 'capture.filters.reset', icon: 'reset', variant: 'ghost', size: 'sm', iconOnly: true, title: '重置筛选' }) +
      '</div>' +
      '<div class="capture-split">' +
        '<section class="capture-table-panel" aria-label="请求列表">' +
          '<div class="table-toolbar">' +
            '<div class="table-toolbar__selection" id="capture-selection">' + renderSelectionBar() + '</div>' +
            '<div class="spacer"></div>' +
            UI.switchControl({ action: 'capture.toggleAutoFollow', checked: state.capture.autoFollow, label: '自动跟随', name: 'capture-auto-follow', ice: true }) +
          '</div>' +
          '<div class="table-scroll table-wrap" id="capture-table-wrap">' + renderTable() + '</div>' +
          '<div class="table-foot">' +
            '<span>显示 <b>' + filtered.length + '</b> 条</span><span class="dot-sep">·</span><span>列表上限 ' + (state.settings.draft.capture.maxItems || 120) + '</span>' +
            '<span class="spacer"></span>' +
            '<span class="table-foot__hint">' + (running ? '<span class="dot dot--live"></span> 新请求会自动进入列表' : '代理停止，实时注入已暂停') + '</span>' +
          '</div>' +
        '</section>' +
        '<section class="capture-inspector" id="capture-inspector" aria-label="请求详情">' + renderInspector() + '</section>' +
      '</div>' +
    '</div>';
  }

  function patchFilterControls() {
    var state = DD.state;
    var filtered = S.filteredCapture();
    var total = state.capture.items.length;
    var count = document.getElementById('capture-count');
    if (count) count.textContent = filtered.length === total ? total + ' 条' : filtered.length + ' / ' + total + ' 条';
    ['status', 'protocol'].forEach(function (group) {
      var value = state.capture.filters[group];
      document.querySelectorAll('[data-action="capture.filter.' + group + '"]').forEach(function (btn) {
        var active = btn.getAttribute('data-value') === value;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', String(active));
      });
    });
    var selection = document.getElementById('capture-selection');
    if (selection) selection.innerHTML = renderSelectionBar();
    var auto = document.querySelector('[data-action="capture.toggleAutoFollow"]');
    if (auto) auto.checked = state.capture.autoFollow;
  }

  function patchTable() {
    var wrap = document.getElementById('capture-table-wrap');
    if (!wrap) return;
    var scroll = wrap.scrollTop;
    wrap.innerHTML = renderTable();
    wrap.scrollTop = scroll;
    patchFilterControls();
  }

  function patchInspector() {
    var panel = document.getElementById('capture-inspector');
    if (!panel) return;
    panel.innerHTML = renderInspector();
  }

  DD.views = DD.views || {};
  DD.views.capture = {
    render: render,
    patchTable: patchTable,
    patchInspector: patchInspector,
    patchAll: function () { patchTable(); patchInspector(); },
    focusSearch: function () {
      var input = document.querySelector('[data-search]');
      if (input) input.focus();
    }
  };
})();
