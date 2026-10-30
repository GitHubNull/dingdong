(function () {
  'use strict';

  var DD = window.DD;
  var U = DD.utils;
  var UI = DD.ui;

  function trustMeta(trust) {
    if (trust === 'trusted') {
      return {
        label: '已安装到信任存储',
        sub: '重启浏览器后，本地签发的 HTTPS 证书将被信任。',
        chip: '<span class="chip chip--green"><span class="dot"></span>已信任</span>',
        icon: 'check-circle'
      };
    }
    if (trust === 'installing') {
      return {
        label: '正在模拟安装…',
        sub: '原型仅演示流程，不会执行任何系统命令。',
        chip: '<span class="chip chip--amber"><span class="dot"></span>安装中</span>',
        icon: 'clock'
      };
    }
    return {
      label: '尚未安装到信任存储',
      sub: '安装根 CA 后，浏览器才会信任本地签发的 HTTPS 证书。',
      chip: '<span class="chip chip--muted"><span class="dot"></span>未安装</span>',
      icon: 'shield'
    };
  }

  function renderSteps(trust) {
    var step2 = trust === 'trusted' ? 'is-done' : trust === 'installing' ? 'is-active' : '';
    var step3 = trust === 'trusted' ? 'is-active' : '';
    return '<ol class="trust-steps">' +
      '<li class="is-done"><span class="trust-step__index">1</span><div><strong>根 CA 已就绪</strong><span class="trust-step__text">本机存在可用的 Dingdong Local CA</span></div></li>' +
      '<li class="' + step2 + '"><span class="trust-step__index">2</span><div><strong>安装到信任存储</strong><span class="trust-step__text">' + (trust === 'trusted' ? '模拟安装已完成' : 'Linux 使用 NSS 用户库') + '</span></div></li>' +
      '<li class="' + step3 + '"><span class="trust-step__index">3</span><div><strong>重启浏览器</strong><span class="trust-step__text">完全退出并重新打开浏览器</span></div></li>' +
    '</ol>';
  }

  function renderLog(log) {
    if (!log.length) return '';
    return '<div class="install-log"><div class="install-log__head">' + UI.icon('terminal', 'icon--xs') + '<span>模拟日志</span></div>' +
      log.slice(0, 4).map(function (entry) {
        return '<div class="install-log__line"><span class="dim">' + U.fmtClock(entry.at) + '</span><span>' + U.esc(entry.text) + '</span></div>';
      }).join('') +
    '</div>';
  }

  function renderTrustCard() {
    var state = DD.state;
    var meta = trustMeta(state.cert.trust);
    var installing = state.cert.installing;
    var downloading = state.cert.downloading;
    return '<section class="panel trust-card">' +
      '<div class="trust-head">' +
        '<span class="trust-icon trust-icon--' + state.cert.trust + '">' + UI.icon(meta.icon, 'icon--lg') + '</span>' +
        '<div><h3 class="trust-title">' + meta.label + '</h3><p class="trust-sub">' + meta.sub + '</p></div>' +
      '</div>' +
      renderSteps(state.cert.trust) +
      '<div class="trust-actions">' +
        UI.button({ action: 'cert.install', label: installing ? '正在模拟安装…' : (state.cert.trust === 'trusted' ? '再次模拟安装' : '模拟安装到系统'), icon: installing ? 'clock' : 'shield', variant: 'primary', size: 'sm', disabled: installing || downloading, block: true }) +
        UI.button({ action: 'cert.download', label: downloading ? '正在准备…' : '模拟下载 CA', icon: downloading ? 'clock' : 'download', variant: 'secondary', size: 'sm', disabled: installing || downloading, block: true }) +
      '</div>' +
      '<div class="trust-note">' +
        '<div>' + UI.icon('info', 'icon--xs') + '<span>Chrome / Chromium 使用 NSS 用户证书库；Firefox 使用独立证书库，需要手动导入。</span></div>' +
        '<div>' + UI.icon('alert', 'icon--xs') + '<span>本页所有操作均为原型模拟，不写入系统证书，也不执行命令。</span></div>' +
      '</div>' +
      renderLog(state.cert.log) +
    '</section>';
  }

  function renderGuide() {
    var state = DD.state;
    var guide = state.guides[state.cert.platform];
    var tabs = ['linux', 'macos', 'windows'].map(function (platform) {
      return '<button type="button" class="seg__btn ' + (state.cert.platform === platform ? 'is-active' : '') + '" data-action="cert.platform" data-value="' + platform + '" aria-pressed="' + (state.cert.platform === platform) + '">' + U.esc(state.guides[platform].title) + '</button>';
    }).join('');
    return '<section class="panel platform-guide" id="platform-guide">' +
      '<div class="guide-head">' +
        '<div><div class="eyebrow"><span class="eyebrow__num">TRUST</span><span>GUIDE</span><span class="eyebrow__rule"></span></div><h3 class="guide-title">平台信任指南</h3></div>' +
        '<div class="seg" role="group" aria-label="选择平台">' + tabs + '</div>' +
      '</div>' +
      '<p class="guide-summary">' + U.esc(guide.summary) + '</p>' +
      '<ol class="guide-steps">' + guide.steps.map(function (step, index) {
        return '<li class="guide-step">' +
          '<span class="guide-step__num">' + U.pad2(index + 1) + '</span>' +
          '<div class="guide-step__main"><strong>' + U.esc(step.title) + '</strong><p>' + U.esc(step.text) + '</p>' +
            (step.command ? '<div class="command"><code>' + U.esc(step.command) + '</code><button type="button" class="icon-btn icon-btn--sm" data-action="cert.copyCommand" data-command="' + U.esc(step.command) + '" title="复制命令" aria-label="复制命令">' + UI.icon('copy', 'icon--xs') + '</button></div>' : '') +
          '</div>' +
        '</li>';
      }).join('') + '</ol>' +
      '<p class="proto-note">' + UI.icon('info', 'icon--xs') + '<span>原型模拟，不执行系统命令，不写入证书文件。生产版本会按平台检测实际的信任状态。</span></p>' +
    '</section>';
  }

  function render() {
    var state = DD.state;
    var info = state.cert.info;
    var meta = trustMeta(state.cert.trust);
    return '<div class="view certificates-view">' +
      UI.viewHead({
        num: '04',
        english: 'CERTIFICATES',
        title: '证书',
        subtitle: '本机根 CA 与浏览器信任配置 · 仅对已授权的测试目标使用',
        badge: meta.chip,
        actions: UI.button({ action: 'cert.copySha', label: '复制 SHA-256', icon: 'copy', variant: 'secondary', size: 'sm' }) +
          UI.button({ action: 'cert.guide', label: '平台指南', icon: 'chevron-down', variant: 'ghost', size: 'sm' })
      }) +
      '<div class="cert-body scroll">' +
        '<div class="cert-grid">' +
          '<section class="cert-doc" aria-label="根 CA 信息">' +
            '<div class="cert-doc__top">' +
              '<div class="cert-brand">' + UI.brandMark('cert-mark') + '<div><span class="cert-brand__title">Dingdong Local CA</span><span class="cert-brand__meta">LOCAL ROOT CERTIFICATE AUTHORITY</span></div></div>' +
              '<span class="chip chip--proto">PROTOTYPE</span>' +
            '</div>' +
            '<div class="cert-doc__heading"><h2>根 CA 文档</h2><p>用于为授权测试目标签发本地 HTTPS 叶证书。私钥只保存在本机。</p></div>' +
            '<dl class="cert-fields">' +
              '<div><dt>Subject</dt><dd>' + U.esc(info.subject) + '</dd></div>' +
              '<div><dt>Issuer</dt><dd>' + U.esc(info.issuer) + '</dd></div>' +
              '<div><dt>Algorithm</dt><dd>' + U.esc(info.algorithm) + '</dd></div>' +
              '<div><dt>Validity</dt><dd class="num">' + U.esc(info.notBefore) + ' → ' + U.esc(info.notAfter) + '</dd></div>' +
              '<div class="cert-fields__wide"><dt>CA File</dt><dd class="mono cert-path">' + U.esc(info.path) + '</dd></div>' +
              '<div class="cert-fields__wide"><dt>SHA-256</dt><dd class="mono cert-fingerprint">' + U.esc(info.fingerprint) + '</dd></div>' +
            '</dl>' +
            '<div class="cert-doc__foot">' + UI.icon('lock', 'icon--sm') + '<span>私钥仅保存在本机 · 原型不读写证书文件</span><span class="spacer"></span><span class="mono dim">PEM · X.509</span></div>' +
            '<span class="cert-seal" aria-hidden="true">LOCAL<br>CA</span>' +
          '</section>' +
          renderTrustCard() +
        '</div>' +
        renderGuide() +
      '</div>' +
    '</div>';
  }

  DD.views = DD.views || {};
  DD.views.certificates = { render: render };
})();
