(function () {
  'use strict';

  var DD = window.DD;
  var U = DD.utils;
  var state;

  function clone(value) { return U.clone(value); }

  function parseUrl(url) {
    try {
      var parsed = new URL(url);
      var path = parsed.pathname + parsed.search;
      return {
        protocol: parsed.protocol,
        host: parsed.hostname,
        port: parsed.port,
        path: path || '/',
        isTLS: parsed.protocol === 'https:'
      };
    } catch (error) {
      var match = String(url || '').match(/^(https?):\/\/([^/]+)(.*)$/);
      if (!match) return { protocol: 'https:', host: 'invalid.local', port: '', path: '/', isTLS: true };
      return {
        protocol: match[1] + ':',
        host: match[2],
        port: '',
        path: match[3] || '/',
        isTLS: match[1] === 'https'
      };
    }
  }

  function editorFromOriginal(original) {
    if (!original) {
      return { method: 'GET', url: '', headers: [], body: '', dirty: false };
    }
    return {
      method: original.method,
      url: original.url,
      headers: clone(original.headers),
      body: original.body || '',
      dirty: false
    };
  }

  function editorFromHistory(history) {
    return {
      method: history.method,
      url: history.url,
      headers: clone(history.headers),
      body: history.body || '',
      dirty: false
    };
  }

  function buildState() {
    var seed = DD.data.buildSeed();
    var firstItem = seed.capture[0];
    var firstOriginal = seed.originals[0];
    var firstQueue = seed.queue[0];

    return {
      route: 'capture',
      proxy: {
        running: true,
        port: seed.settings.proxy.port,
        https: true,
        startedAt: Date.now(),
        nextSeq: seed.capture.length + 1
      },
      capture: {
        items: seed.capture,
        selectedId: firstItem ? firstItem.id : null,
        checkedIds: [],
        filters: { q: '', method: '', status: 'all', protocol: 'all' },
        autoFollow: seed.settings.capture.autoFollow
      },
      inspector: { tab: 'request', section: 'headers', mode: 'pretty' },
      intercept: {
        enabled: true,
        queue: seed.queue,
        seedQueue: clone(seed.queue),
        selectedId: firstQueue ? firstQueue.id : null,
        rules: seed.rules,
        rulesDraft: null,
        countdownStarted: false,
        editorTab: 'request'
      },
      repeater: {
        originals: seed.originals,
        selectedOriginalId: firstOriginal ? firstOriginal.id : null,
        history: seed.history,
        selectedHistoryId: null,
        editor: editorFromOriginal(firstOriginal),
        requestTab: 'body',
        responseTab: 'body',
        responseMode: 'pretty',
        sending: false,
        error: '',
        query: ''
      },
      cert: {
        info: seed.cert,
        trust: seed.cert.trust,
        platform: 'linux',
        installing: false,
        downloading: false,
        log: clone(seed.cert.log)
      },
      settings: {
        saved: clone(seed.settings),
        defaults: clone(seed.settings),
        draft: clone(seed.settings),
        activeGroup: 'proxy',
        dirty: false,
        lastSavedAt: null
      },
      guides: seed.guides,
      planned: seed.planned,
      liveTemplates: seed.liveTemplates,
      ui: { rulesOpen: false, shortcutsOpen: false }
    };
  }

  function findCapture(id) {
    for (var i = 0; i < state.capture.items.length; i++) {
      if (state.capture.items[i].id === id) return state.capture.items[i];
    }
    return null;
  }

  function findOriginal(id) {
    for (var i = 0; i < state.repeater.originals.length; i++) {
      if (state.repeater.originals[i].id === id) return state.repeater.originals[i];
    }
    return null;
  }

  function findHistory(id) {
    for (var i = 0; i < state.repeater.history.length; i++) {
      if (state.repeater.history[i].id === id) return state.repeater.history[i];
    }
    return null;
  }

  function findQueue(id) {
    for (var i = 0; i < state.intercept.queue.length; i++) {
      if (state.intercept.queue[i].id === id) return state.intercept.queue[i];
    }
    return null;
  }

  function selectedCapture() {
    return findCapture(state.capture.selectedId);
  }

  function selectedQueue() {
    return findQueue(state.intercept.selectedId);
  }

  function selectedOriginal() {
    return findOriginal(state.repeater.selectedOriginalId);
  }

  function selectedHistory() {
    return findHistory(state.repeater.selectedHistoryId);
  }

  function repeaterResponse() {
    var history = selectedHistory();
    if (history) {
      return {
        statusCode: history.statusCode,
        statusText: history.statusText,
        headers: history.responseHeaders,
        body: history.responseBody,
        duration: history.duration,
        at: history.at,
        success: history.success,
        error: history.error
      };
    }
    var original = selectedOriginal();
    if (!original) return null;
    return {
      statusCode: original.response.statusCode,
      statusText: original.response.statusText,
      headers: original.response.headers,
      body: original.response.body,
      duration: original.response.duration,
      at: original.response.timestamp,
      success: true,
      error: ''
    };
  }

  function repeaterBaseline() {
    var history = selectedHistory();
    if (history) return history.originalResponseBody || '';
    var original = selectedOriginal();
    return original ? (original.originalResponseBody || original.response.body || '') : '';
  }

  function filteredCapture() {
    var filters = state.capture.filters;
    var q = String(filters.q || '').trim().toLowerCase();
    return state.capture.items.filter(function (item) {
      if (filters.method && item.method !== filters.method) return false;
      if (filters.status !== 'all' && U.statusClass(item.statusCode) !== filters.status) return false;
      if (filters.protocol === 'https' && !item.isTLS) return false;
      if (filters.protocol === 'http' && item.isTLS) return false;
      if (!q) return true;
      var haystack = [item.method, item.host, item.path, item.url, item.note, String(item.statusCode || '')].join(' ').toLowerCase();
      return haystack.indexOf(q) >= 0;
    });
  }

  function stats() {
    var items = state.capture.items;
    var completed = items.filter(function (item) { return item.state !== 'pending'; });
    var success = completed.filter(function (item) { return item.statusCode >= 200 && item.statusCode < 400; }).length;
    var errors = completed.filter(function (item) { return item.statusCode >= 400; }).length;
    var totalBytes = completed.reduce(function (sum, item) { return sum + (item.responseLength || 0); }, 0);
    var durations = completed.filter(function (item) { return item.duration > 0; });
    var avg = durations.length ? Math.round(durations.reduce(function (sum, item) { return sum + item.duration; }, 0) / durations.length) : 0;
    return {
      total: items.length,
      pending: items.length - completed.length,
      success: success,
      errors: errors,
      totalBytes: totalBytes,
      avgDuration: avg,
      queue: state.intercept.queue.length,
      successRate: completed.length ? Math.round((success / completed.length) * 100) : 0
    };
  }

  function settingsErrors() {
    var draft = state.settings.draft;
    var errors = {};
    var port = Number(draft.proxy.port);
    if (!Number.isInteger(port) || port < 1024 || port > 65535) errors['proxy.port'] = '端口需为 1024–65535 的整数';
    var connections = Number(draft.proxy.maxConnections);
    if (!Number.isInteger(connections) || connections < 100 || connections > 10000) errors['proxy.maxConnections'] = '连接数需在 100–10000 之间';
    var timeout = Number(draft.proxy.timeout);
    if (!Number.isInteger(timeout) || timeout < 1000 || timeout > 300000) errors['proxy.timeout'] = '超时需在 1000–300000 ms 之间';
    var maxItems = Number(draft.capture.maxItems);
    if (!Number.isInteger(maxItems) || maxItems < 20 || maxItems > 500) errors['capture.maxItems'] = '演示上限需在 20–500 之间';
    var maxBody = Number(draft.capture.maxBodyMb);
    if (!(maxBody >= 0.5 && maxBody <= 50)) errors['capture.maxBodyMb'] = '正文上限需在 0.5–50 MB 之间';
    var cacheSize = Number(draft.performance.cacheSize);
    if (!Number.isInteger(cacheSize) || cacheSize < 10 || cacheSize > 1024) errors['performance.cacheSize'] = '缓存大小需在 10–1024 MB 之间';
    var workers = Number(draft.performance.workers);
    if (!Number.isInteger(workers) || workers < 1 || workers > 16) errors['performance.workers'] = '工作线程需在 1–16 之间';
    return errors;
  }

  function draftSnapshot(item) {
    return {
      method: item.draft.method,
      url: item.draft.url,
      headers: item.draft.headers,
      body: item.draft.body,
      responseStatus: Number(item.draft.responseStatus) || (item.response ? item.response.statusCode : 0),
      responseHeaders: item.draft.responseHeaders,
      responseBody: item.draft.responseBody
    };
  }

  function baselineSnapshot(item) {
    return {
      method: item.request.method,
      url: item.request.url,
      headers: item.request.headers,
      body: item.request.body,
      responseStatus: item.response ? item.response.statusCode : 0,
      responseHeaders: item.response ? item.response.headers : [],
      responseBody: item.response ? item.response.body : ''
    };
  }

  function markQueueDirty(item) {
    item.modified = JSON.stringify(draftSnapshot(item)) !== JSON.stringify(baselineSnapshot(item));
    return item.modified;
  }

  function guessType(body, fallback, headers) {
    var type = '';
    (headers || []).forEach(function (header) {
      if (/^content-type$/i.test(header.name)) type = header.value;
    });
    if (/json/i.test(type)) return 'json';
    if (/html/i.test(type)) return 'html';
    if (/css/i.test(type)) return 'css';
    if (/javascript/i.test(type)) return 'js';
    if (/svg/i.test(type)) return 'svg';
    if (/image\/png/i.test(type)) return 'png';
    if (/font/i.test(type)) return 'font';
    var text = String(body || '').trim();
    if (/^[\[{]/.test(text)) return 'json';
    if (/^</.test(text)) return 'html';
    return fallback || 'text';
  }

  function captureFromQueue(item, modified) {
    var draft = modified ? draftSnapshot(item) : baselineSnapshot(item);
    var parsed = parseUrl(draft.url);
    var source = findCapture(item.sourceId) || {};
    var responseStatus = Number(draft.responseStatus) || source.statusCode || 200;
    var responseBody = item.response ? (draft.responseBody || '') : (source.responseBody || '');
    var responseHeaders = item.response ? clone(draft.responseHeaders || []) : clone(source.responseHeaders || []);
    if (!responseHeaders.length) {
      responseHeaders = [
        { name: 'Content-Type', value: 'application/json; charset=utf-8' },
        { name: 'Content-Length', value: String(U.byteLength(responseBody)) },
        { name: 'Server', value: 'edge-demo' },
        { name: 'X-Dingdong-Intercept', value: 'forwarded' }
      ];
    }
    var type = guessType(responseBody, source.type, responseHeaders);
    var headersText = (draft.headers || []).map(function (h) { return h.name + ': ' + h.value; }).join('\n');
    return {
      id: U.uid('req_int'),
      seq: state.proxy.nextSeq++,
      method: draft.method,
      host: parsed.host,
      path: parsed.path,
      url: draft.url,
      statusCode: responseStatus,
      statusText: U.statusText(responseStatus),
      responseLength: U.byteLength(responseBody),
      requestSize: U.byteLength(headersText) + U.byteLength(draft.body),
      duration: source.duration || 120,
      contentType: (responseHeaders.filter(function (h) { return /^content-type$/i.test(h.name); })[0] || {}).value || '',
      type: type,
      timestamp: Date.now(),
      isTLS: parsed.isTLS,
      isModified: !!modified,
      note: modified ? '拦截修改后转发' : '拦截原始转发',
      color: modified ? 'amber' : '',
      client: source.client || '192.0.2.14',
      listenPort: 8888,
      targetPort: parsed.isTLS ? 443 : 80,
      state: 'complete',
      binary: type === 'png' || type === 'font',
      requestHeaders: clone(draft.headers || []),
      responseHeaders: responseHeaders,
      requestBody: draft.body || '',
      responseBody: type === 'png' || type === 'font' ? '' : responseBody
    };
  }

  function pushCapture(items) {
    state.capture.items = items.concat(state.capture.items);
    var max = Number(state.settings.draft.capture.maxItems) || 120;
    while (state.capture.items.length > max) {
      var removed = state.capture.items.pop();
      state.capture.checkedIds = state.capture.checkedIds.filter(function (id) { return id !== removed.id; });
      if (state.capture.selectedId === removed.id) state.capture.selectedId = state.capture.items[0] ? state.capture.items[0].id : null;
    }
  }

  function selectNextQueue(index) {
    var queue = state.intercept.queue;
    if (!queue.length) {
      state.intercept.selectedId = null;
      return;
    }
    state.intercept.selectedId = queue[Math.min(index, queue.length - 1)].id;
  }

  function forwardQueueInternal(item, modified) {
    var capture = captureFromQueue(item, modified);
    pushCapture([capture]);
    state.capture.selectedId = capture.id;
    return capture;
  }

  function addCapture(item) {
    state.capture.items.unshift(item);
    var max = Number(state.settings.draft.capture.maxItems) || 120;
    while (state.capture.items.length > max) {
      var removed = state.capture.items.pop();
      state.capture.checkedIds = state.capture.checkedIds.filter(function (id) { return id !== removed.id; });
      if (state.capture.selectedId === removed.id) state.capture.selectedId = state.capture.items[0] ? state.capture.items[0].id : null;
    }
  }

  function originalFromCapture(item) {
    return {
      id: item.id,
      method: item.method,
      url: item.url,
      host: item.host,
      path: item.path,
      headers: clone(item.requestHeaders),
      body: item.requestBody,
      source: '捕获',
      response: {
        statusCode: item.statusCode,
        statusText: item.statusText,
        headers: clone(item.responseHeaders),
        body: item.responseBody,
        contentType: item.contentType,
        duration: item.duration,
        timestamp: item.timestamp
      },
      originalResponseBody: item.responseBody
    };
  }

  function buildReplayResponse() {
    var base = repeaterResponse() || {
      statusCode: 200,
      statusText: 'OK',
      headers: [
        { name: 'Content-Type', value: 'application/json; charset=utf-8' },
        { name: 'Server', value: 'edge-demo' }
      ],
      body: JSON.stringify({ ok: true, replay: true }, null, 2),
      duration: 120
    };
    var body = base.body || '';
    var parsed = U.safeJsonParse(body);
    if (parsed && typeof parsed === 'object') {
      if (Array.isArray(parsed.items) && parsed.items.length) {
        if (typeof parsed.total === 'number') parsed.total += 10;
        if (typeof parsed.limit === 'number') parsed.limit = Math.max(1, parsed.limit - 10);
        if (parsed.items[0] && parsed.items[0].status) parsed.items[0].status = 'refunded';
      } else if (parsed.data && parsed.data.viewer) {
        parsed.data.viewer.login = 'replay-operator';
      } else if (parsed.user && parsed.user.display_name) {
        parsed.user.display_name = 'Replay Operator';
      } else if (typeof parsed.access_token === 'string') {
        parsed.expires_in = (Number(parsed.expires_in) || 3600) + 3600;
      } else {
        parsed.replayed = true;
      }
      parsed.replay_id = U.uid('replay').toUpperCase();
      body = JSON.stringify(parsed, null, 2);
    }
    var status = base.statusCode && base.statusCode > 0 ? base.statusCode : 200;
    var headers = clone(base.headers || []).filter(function (header) {
      return !/^(content-length|x-dingdong-replay)$/i.test(header.name);
    });
    headers.push({ name: 'Content-Length', value: String(U.byteLength(body)) });
    headers.push({ name: 'X-Dingdong-Replay', value: '1' });
    return {
      statusCode: status,
      statusText: U.statusText(status),
      headers: headers,
      body: body,
      duration: 62 + (U.byteLength(body) % 118),
      at: Date.now()
    };
  }

  function setSetting(path, value) {
    var parts = String(path).split('.');
    var root = state.settings.draft;
    var cursor = root;
    for (var i = 0; i < parts.length - 1; i++) {
      if (!cursor[parts[i]]) cursor[parts[i]] = {};
      cursor = cursor[parts[i]];
    }
    var key = parts[parts.length - 1];
    if (typeof cursor[key] === 'boolean') value = !!value;
    if (typeof cursor[key] === 'number') value = Number(value);
    cursor[key] = value;
    state.settings.dirty = JSON.stringify(state.settings.draft) !== JSON.stringify(state.settings.saved);
    DD.emit('settings-dirty');
  }

  function applySavedSettings() {
    var saved = state.settings.saved;
    state.capture.autoFollow = saved.capture.autoFollow;
    if (!state.proxy.running) state.proxy.port = Number(saved.proxy.port);
    var max = Number(saved.capture.maxItems) || 120;
    while (state.capture.items.length > max) {
      var removed = state.capture.items.pop();
      state.capture.checkedIds = state.capture.checkedIds.filter(function (id) { return id !== removed.id; });
      if (state.capture.selectedId === removed.id) state.capture.selectedId = state.capture.items[0] ? state.capture.items[0].id : null;
    }
  }

  state = buildState();
  DD.state = state;

  DD.actions = {
    resetAll: function () {
      state = buildState();
      DD.state = state;
      DD.emit('reset');
      return state;
    },
    setRoute: function (route) {
      state.route = route;
      DD.emit('route');
    },
    toggleProxy: function () {
      state.proxy.running = !state.proxy.running;
      if (state.proxy.running) {
        state.proxy.startedAt = Date.now();
        state.proxy.port = Number(state.settings.saved.proxy.port) || state.proxy.port;
      }
      DD.emit('shell');
      return state.proxy.running;
    },
    setCaptureFilter: function (key, value) {
      state.capture.filters[key] = value;
      DD.emit('capture-list');
    },
    resetCaptureFilters: function () {
      state.capture.filters = { q: '', method: '', status: 'all', protocol: 'all' };
      DD.emit('capture-list');
    },
    toggleAutoFollow: function () {
      state.capture.autoFollow = !state.capture.autoFollow;
      DD.emit('capture-list');
      return state.capture.autoFollow;
    },
    selectCapture: function (id) {
      if (!findCapture(id)) return;
      state.capture.selectedId = id;
      DD.emit('capture-select');
    },
    toggleChecked: function (id) {
      var index = state.capture.checkedIds.indexOf(id);
      if (index >= 0) state.capture.checkedIds.splice(index, 1);
      else state.capture.checkedIds.push(id);
      DD.emit('capture-list');
    },
    setCheckedAll: function (checked) {
      if (checked) {
        state.capture.checkedIds = filteredCapture().map(function (item) { return item.id; });
      } else {
        state.capture.checkedIds = [];
      }
      DD.emit('capture-list');
    },
    clearChecked: function () {
      state.capture.checkedIds = [];
      DD.emit('capture-list');
    },
    clearCapture: function () {
      state.capture.items = [];
      state.capture.selectedId = null;
      state.capture.checkedIds = [];
      state.proxy.nextSeq = 1;
      DD.emit('capture');
      DD.emit('shell');
    },
    loadCaptureSamples: function () {
      state.capture.items = DD.data.capture.seed();
      state.capture.selectedId = state.capture.items[0] ? state.capture.items[0].id : null;
      state.capture.checkedIds = [];
      state.proxy.nextSeq = state.capture.items.length + 1;
      DD.emit('capture');
      DD.emit('shell');
    },
    setInspector: function (patch) {
      Object.assign(state.inspector, patch);
      DD.emit('capture-inspector');
    },
    addLiveItem: function (template) {
      var row = Object.assign({}, template, { id: U.uid('req_live'), ago: 0, tls: true });
      var full = DD.data.capture.buildItem(row, state.proxy.nextSeq++);
      full.state = 'pending';
      full.pendingPayload = {
        statusCode: full.statusCode,
        statusText: full.statusText,
        responseLength: full.responseLength,
        responseHeaders: full.responseHeaders,
        responseBody: full.responseBody,
        contentType: full.contentType,
        duration: full.duration
      };
      full.statusCode = 0;
      full.statusText = '';
      full.responseLength = 0;
      full.responseHeaders = [];
      full.responseBody = '';
      full.duration = 0;
      full.contentType = full.pendingPayload.contentType;
      addCapture(full);
      if (!state.capture.selectedId) state.capture.selectedId = full.id;
      DD.emit('capture-list', { live: true });
      DD.emit('shell');
      return full;
    },
    completeLiveItem: function (id) {
      var item = findCapture(id);
      if (!item || !item.pendingPayload) return;
      var payload = item.pendingPayload;
      item.state = 'complete';
      item.statusCode = payload.statusCode;
      item.statusText = payload.statusText;
      item.responseLength = payload.responseLength;
      item.responseHeaders = payload.responseHeaders;
      item.responseBody = payload.responseBody;
      item.duration = payload.duration;
      item.contentType = payload.contentType;
      delete item.pendingPayload;
      DD.emit('capture-list');
      if (state.capture.selectedId === id) DD.emit('capture-inspector');
      DD.emit('shell');
    },
    sendToRepeater: function (ids) {
      var list = Array.isArray(ids) ? ids : [ids];
      var added = 0;
      var selected = null;
      list.forEach(function (id) {
        var item = findCapture(id);
        if (!item || item.state === 'pending') return;
        var existing = findOriginal(item.id);
        if (!existing) {
          existing = originalFromCapture(item);
          state.repeater.originals.unshift(existing);
          added++;
        }
        if (!selected) selected = existing;
      });
      if (!selected) return { added: 0 };
      state.repeater.selectedOriginalId = selected.id;
      state.repeater.selectedHistoryId = null;
      state.repeater.editor = editorFromOriginal(selected);
      state.repeater.error = '';
      state.repeater.sending = false;
      state.capture.checkedIds = [];
      state.route = 'repeater';
      DD.emit('repeater');
      DD.emit('route');
      return { added: added, selected: selected };
    },
    toggleIntercept: function () {
      state.intercept.enabled = !state.intercept.enabled;
      DD.emit('intercept');
      DD.emit('shell');
    },
    selectQueue: function (id) {
      if (!findQueue(id)) return;
      state.intercept.selectedId = id;
      DD.emit('intercept');
    },
    setQueueTab: function (tab) {
      state.intercept.editorTab = tab;
      DD.emit('intercept');
    },
    updateQueueField: function (id, field, value) {
      var item = findQueue(id);
      if (!item) return;
      if (field === 'statusCode') {
        item.draft.responseStatus = Number(value) || 0;
      } else {
        item.draft[field] = value;
      }
      markQueueDirty(item);
      DD.emit('queue-dirty', { id: id });
    },
    updateQueueHeader: function (id, section, index, part, value) {
      var item = findQueue(id);
      if (!item) return;
      var list = section === 'response' ? item.draft.responseHeaders : item.draft.headers;
      if (!list || !list[index]) return;
      list[index][part] = value;
      markQueueDirty(item);
      DD.emit('queue-dirty', { id: id });
    },
    addQueueHeader: function (id, section) {
      var item = findQueue(id);
      if (!item) return;
      var list = section === 'response' ? item.draft.responseHeaders : item.draft.headers;
      list.push({ name: '', value: '' });
      markQueueDirty(item);
      DD.emit('intercept');
    },
    removeQueueHeader: function (id, section, index) {
      var item = findQueue(id);
      if (!item) return;
      var list = section === 'response' ? item.draft.responseHeaders : item.draft.headers;
      list.splice(index, 1);
      markQueueDirty(item);
      DD.emit('intercept');
    },
    forwardQueue: function (id, modified) {
      var item = findQueue(id);
      if (!item) return null;
      var index = state.intercept.queue.indexOf(item);
      var capture = forwardQueueInternal(item, modified && item.modified);
      state.intercept.queue.splice(index, 1);
      selectNextQueue(index);
      DD.emit('intercept');
      DD.emit('capture-list');
      DD.emit('shell');
      return capture;
    },
    dropQueue: function (id) {
      var item = findQueue(id);
      if (!item) return null;
      var index = state.intercept.queue.indexOf(item);
      state.intercept.queue.splice(index, 1);
      selectNextQueue(index);
      DD.emit('intercept');
      DD.emit('shell');
      return item;
    },
    forwardAllQueue: function (modified) {
      var queue = state.intercept.queue.slice();
      if (!queue.length) return 0;
      var captures = queue.map(function (item) {
        return forwardQueueInternal(item, modified && item.modified);
      });
      state.intercept.queue = [];
      state.intercept.selectedId = null;
      state.capture.selectedId = captures.length ? captures[captures.length - 1].id : state.capture.selectedId;
      DD.emit('intercept');
      DD.emit('capture-list');
      DD.emit('shell');
      return captures.length;
    },
    dropAllQueue: function () {
      var count = state.intercept.queue.length;
      state.intercept.queue = [];
      state.intercept.selectedId = null;
      DD.emit('intercept');
      DD.emit('shell');
      return count;
    },
    reloadQueue: function () {
      state.intercept.queue = clone(state.intercept.seedQueue).map(function (item, index) {
        item.id = 'intercept_' + U.pad3(index + 1);
        item.remainingMs = 30000;
        item.timestamp = Date.now() - (index + 1) * 12 * 1000;
        item.modified = false;
        return item;
      });
      state.intercept.selectedId = state.intercept.queue[0] ? state.intercept.queue[0].id : null;
      state.intercept.countdownStarted = false;
      DD.emit('intercept');
      DD.emit('shell');
      return state.intercept.queue.length;
    },
    markQueueCountdownStarted: function () {
      state.intercept.countdownStarted = true;
    },
    tickQueue: function (millis) {
      var expired = [];
      state.intercept.queue.slice().forEach(function (item) {
        item.remainingMs = Math.max(0, item.remainingMs - millis);
        if (item.remainingMs <= 0) expired.push(item);
      });
      expired.forEach(function (item) {
        var index = state.intercept.queue.indexOf(item);
        if (index < 0) return;
        forwardQueueInternal(item, item.modified);
        state.intercept.queue.splice(index, 1);
        if (state.intercept.selectedId === item.id) {
          state.intercept.selectedId = state.intercept.queue[0] ? state.intercept.queue[0].id : null;
        }
      });
      if (expired.length) {
        DD.emit('intercept');
        DD.emit('capture-list');
        DD.emit('shell');
      }
      return expired;
    },
    openRules: function () {
      state.intercept.rulesDraft = clone(state.intercept.rules);
      state.ui.rulesOpen = true;
      DD.emit('overlay');
    },
    closeRules: function () {
      state.ui.rulesOpen = false;
      state.intercept.rulesDraft = null;
      DD.emit('overlay');
    },
    addRuleDraft: function () {
      if (!state.intercept.rulesDraft) return;
      state.intercept.rulesDraft.push({
        id: U.uid('rule'), enabled: true, method: 'ANY', host: '', pattern: '', contentType: '', note: '新规则'
      });
      DD.emit('rules-draft');
    },
    removeRuleDraft: function (index) {
      if (!state.intercept.rulesDraft) return;
      state.intercept.rulesDraft.splice(index, 1);
      DD.emit('rules-draft');
    },
    updateRuleDraft: function (index, field, value) {
      if (!state.intercept.rulesDraft || !state.intercept.rulesDraft[index]) return;
      if (field === 'enabled') value = !!value;
      state.intercept.rulesDraft[index][field] = value;
    },
    toggleRuleDraft: function (index) {
      if (!state.intercept.rulesDraft || !state.intercept.rulesDraft[index]) return;
      state.intercept.rulesDraft[index].enabled = !state.intercept.rulesDraft[index].enabled;
      DD.emit('rules-draft');
    },
    saveRules: function () {
      if (!state.intercept.rulesDraft) return 0;
      state.intercept.rules = clone(state.intercept.rulesDraft);
      state.intercept.rulesDraft = null;
      state.ui.rulesOpen = false;
      DD.emit('intercept');
      DD.emit('overlay');
      return state.intercept.rules.length;
    },
    selectOriginal: function (id) {
      var original = findOriginal(id);
      if (!original) return;
      state.repeater.selectedOriginalId = id;
      state.repeater.selectedHistoryId = null;
      state.repeater.editor = editorFromOriginal(original);
      state.repeater.error = '';
      state.repeater.sending = false;
      state.repeater.responseTab = 'body';
      DD.emit('repeater');
    },
    selectHistory: function (id) {
      var history = findHistory(id);
      if (!history) return;
      state.repeater.selectedHistoryId = id;
      state.repeater.selectedOriginalId = null;
      state.repeater.editor = editorFromHistory(history);
      state.repeater.error = '';
      state.repeater.sending = false;
      state.repeater.responseTab = 'body';
      DD.emit('repeater');
    },
    newRepeaterRequest: function () {
      state.repeater.selectedOriginalId = null;
      state.repeater.selectedHistoryId = null;
      state.repeater.editor = { method: 'GET', url: '', headers: [], body: '', dirty: false };
      state.repeater.error = '';
      state.repeater.sending = false;
      state.repeater.responseTab = 'body';
      DD.emit('repeater');
    },
    updateEditorField: function (field, value) {
      state.repeater.editor[field] = value;
      state.repeater.editor.dirty = true;
      state.repeater.error = '';
      DD.emit('repeater-dirty');
    },
    updateEditorHeader: function (index, part, value) {
      var header = state.repeater.editor.headers[index];
      if (!header) return;
      header[part] = value;
      state.repeater.editor.dirty = true;
      DD.emit('repeater-dirty');
    },
    addEditorHeader: function () {
      state.repeater.editor.headers.push({ name: '', value: '' });
      state.repeater.editor.dirty = true;
      DD.emit('repeater');
    },
    removeEditorHeader: function (index) {
      state.repeater.editor.headers.splice(index, 1);
      state.repeater.editor.dirty = true;
      DD.emit('repeater');
    },
    setRepeaterQuery: function (query) {
      state.repeater.query = query;
      DD.emit('repeater-originals');
    },
    setRepeaterTab: function (tab) {
      state.repeater.requestTab = tab;
      DD.emit('repeater');
    },
    setResponseTab: function (tab) {
      state.repeater.responseTab = tab;
      DD.emit('repeater');
    },
    setResponseMode: function (mode) {
      state.repeater.responseMode = mode;
      DD.emit('repeater');
    },
    setRepeaterError: function (message) {
      state.repeater.error = message || '';
      DD.emit('repeater-validation');
    },
    formatEditorBody: function () {
      var pretty = U.prettyJson(state.repeater.editor.body);
      if (pretty === state.repeater.editor.body) return false;
      state.repeater.editor.body = pretty;
      state.repeater.editor.dirty = true;
      DD.emit('repeater-editor-body');
      return true;
    },
    beginReplaySend: function () {
      var url = String(state.repeater.editor.url || '').trim();
      if (!/^https?:\/\/[^/\s]+/i.test(url)) {
        state.repeater.error = '请输入有效的 http(s) URL';
        DD.emit('repeater-validation');
        return false;
      }
      state.repeater.error = '';
      state.repeater.sending = true;
      state.repeater.responseTab = 'body';
      DD.emit('repeater');
      return true;
    },
    completeReplaySend: function () {
      if (!state.repeater.sending) return null;
      var response = buildReplayResponse();
      var editor = state.repeater.editor;
      var parsed = parseUrl(editor.url);
      var baseline = repeaterBaseline();
      var entry = {
        id: U.uid('replay'),
        originalId: state.repeater.selectedOriginalId || (selectedHistory() ? selectedHistory().originalId : null),
        method: editor.method,
        url: editor.url,
        host: parsed.host,
        path: parsed.path,
        headers: clone(editor.headers),
        body: editor.body || '',
        statusCode: response.statusCode,
        statusText: response.statusText,
        duration: response.duration,
        at: response.at,
        success: response.statusCode > 0 && response.statusCode < 500,
        error: '',
        responseHeaders: response.headers,
        responseBody: response.body,
        requestSize: U.byteLength(editor.body || '') + Math.min(900, U.byteLength(JSON.stringify(editor.headers || []))),
        responseSize: U.byteLength(response.body),
        originalResponseBody: baseline
      };
      state.repeater.history.unshift(entry);
      state.repeater.selectedHistoryId = entry.id;
      state.repeater.selectedOriginalId = null;
      state.repeater.sending = false;
      state.repeater.editor.dirty = false;
      state.repeater.responseTab = 'body';
      DD.emit('repeater');
      return entry;
    },
    clearReplayHistory: function () {
      var count = state.repeater.history.length;
      state.repeater.history = [];
      state.repeater.selectedHistoryId = null;
      DD.emit('repeater');
      return count;
    },
    setCertPlatform: function (platform) {
      state.cert.platform = platform;
      DD.emit('certificate');
    },
    beginCertDownload: function () {
      state.cert.downloading = true;
      DD.emit('certificate');
    },
    completeCertDownload: function () {
      state.cert.downloading = false;
      state.cert.log.unshift({ at: Date.now(), text: '已模拟准备 dingdong-ca.crt（未写入磁盘）' });
      DD.emit('certificate');
    },
    beginCertInstall: function () {
      state.cert.installing = true;
      state.cert.trust = 'installing';
      state.cert.log.unshift({ at: Date.now(), text: '开始模拟安装到系统信任存储…' });
      DD.emit('certificate');
    },
    completeCertInstall: function () {
      state.cert.installing = false;
      state.cert.trust = 'trusted';
      state.cert.log.unshift({ at: Date.now(), text: '模拟安装完成：根 CA 已加入信任存储（重启浏览器后生效）' });
      DD.emit('certificate');
      DD.emit('shell');
    },
    setSetting: setSetting,
    saveSettings: function () {
      var errors = settingsErrors();
      if (Object.keys(errors).length) return { ok: false, errors: errors };
      var oldPort = Number(state.settings.saved.proxy.port);
      state.settings.saved = clone(state.settings.draft);
      state.settings.dirty = false;
      state.settings.lastSavedAt = Date.now();
      var portChanged = oldPort !== Number(state.settings.saved.proxy.port);
      applySavedSettings();
      DD.emit('settings');
      DD.emit('shell');
      return { ok: true, portChanged: portChanged, running: state.proxy.running, settings: clone(state.settings.saved) };
    },
    discardSettings: function () {
      state.settings.draft = clone(state.settings.saved);
      state.settings.dirty = false;
      DD.emit('settings');
    },
    resetSettingsDefaults: function () {
      state.settings.draft = clone(state.settings.defaults);
      state.settings.dirty = JSON.stringify(state.settings.draft) !== JSON.stringify(state.settings.saved);
      DD.emit('settings');
    },
    setSettingsGroup: function (group) {
      state.settings.activeGroup = group;
      DD.emit('settings');
    }
  };

  DD.selectors = {
    filteredCapture: filteredCapture,
    selectedCapture: selectedCapture,
    selectedQueue: selectedQueue,
    selectedOriginal: selectedOriginal,
    selectedHistory: selectedHistory,
    repeaterResponse: repeaterResponse,
    repeaterBaseline: repeaterBaseline,
    stats: stats,
    settingsErrors: settingsErrors,
    draftSnapshot: draftSnapshot,
    baselineSnapshot: baselineSnapshot,
    parseUrl: parseUrl
  };
})();
