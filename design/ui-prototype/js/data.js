(function () {
  'use strict';

  var DD = window.DD;

  DD.data.buildSeed = function () {
    var capture = DD.data.capture.seed();
    var workspaces = DD.data.workspaces(capture);
    return {
      capture: capture,
      queue: workspaces.queue,
      rules: workspaces.rules,
      originals: workspaces.originals,
      history: workspaces.history,
      cert: workspaces.cert,
      settings: workspaces.settings,
      guides: workspaces.guides,
      planned: workspaces.planned,
      liveTemplates: DD.data.capture.liveTemplates()
    };
  };
})();
