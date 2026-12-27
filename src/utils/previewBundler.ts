import type { ProjectFileMap } from '../types';

function normalizePath(rawPath: string): string {
  return rawPath
    .trim()
    .replace(/^\.\//, '')
    .replace(/^\/+/, '')
    .split('?')[0]
    .split('#')[0];
}

function buildSandboxRuntimeShimScript(): string {
  return `
<script data-source="sandbox-runtime-shim">
(function() {
  function makeMemoryStorage() {
    var store = Object.create(null);
    return {
      getItem: function(k) { return Object.prototype.hasOwnProperty.call(store, String(k)) ? store[String(k)] : null; },
      setItem: function(k, v) { store[String(k)] = String(v); },
      removeItem: function(k) { delete store[String(k)]; },
      clear: function() { store = Object.create(null); },
      key: function(i) { var keys = Object.keys(store); return i >= 0 && i < keys.length ? keys[i] : null; },
      get length() { return Object.keys(store).length; }
    };
  }
  ['localStorage', 'sessionStorage'].forEach(function(prop) {
    var blocked = false;
    try {
      var s = window[prop];
      if (!s) blocked = true;
      else {
        var t = '__nv_probe__';
        s.setItem(t, '1');
        s.removeItem(t);
      }
    } catch (e) {
      blocked = true;
    }
    if (blocked) {
      try {
        Object.defineProperty(window, prop, { value: makeMemoryStorage(), configurable: true });
      } catch (e) {}
    }
  });
  try {
    var origPush = window.history.pushState.bind(window.history);
    var origReplace = window.history.replaceState.bind(window.history);
    window.history.pushState = function(state, title, url) {
      try { return origPush(state, title, url); } catch (e) { return undefined; }
    };
    window.history.replaceState = function(state, title, url) {
      try { return origReplace(state, title, url); } catch (e) { return undefined; }
    };
  } catch (e) {}
  try {
    void document.cookie;
  } catch (e) {
    try {
      var memCookie = '';
      Object.defineProperty(document, 'cookie', {
        configurable: true,
        get: function() { return memCookie; },
        set: function(v) { memCookie = String(v); }
      });
    } catch (e2) {}
  }
})();
</script>`;
}

function buildBridgeScript(): string {
  return `
<script>
(function() {
  function makeMemoryStorage() {
    var store = Object.create(null);
    return {
      getItem: function(k) { return Object.prototype.hasOwnProperty.call(store, String(k)) ? store[String(k)] : null; },
      setItem: function(k, v) { store[String(k)] = String(v); },
      removeItem: function(k) { delete store[String(k)]; },
      clear: function() { store = Object.create(null); },
      key: function(i) { var keys = Object.keys(store); return i >= 0 && i < keys.length ? keys[i] : null; },
      get length() { return Object.keys(store).length; }
    };
  }
  ['localStorage', 'sessionStorage'].forEach(function(prop) {
    var blocked = false;
    try {
      var s = window[prop];
      if (!s) blocked = true;
      else {
        var t = '__nv_probe__';
        s.setItem(t, '1');
        s.removeItem(t);
      }
    } catch (e) {
      blocked = true;
    }
    if (blocked) {
      try {
        Object.defineProperty(window, prop, { value: makeMemoryStorage(), configurable: true });
      } catch (e) {}
    }
  });
  try {
    var origPush = window.history.pushState.bind(window.history);
    var origReplace = window.history.replaceState.bind(window.history);
    window.history.pushState = function(state, title, url) {
      try { return origPush(state, title, url); } catch (e) { return undefined; }
    };
    window.history.replaceState = function(state, title, url) {
      try { return origReplace(state, title, url); } catch (e) { return undefined; }
    };
  } catch (e) {}
  try {
    void document.cookie;
  } catch (e) {
    try {
      var memCookie = '';
      Object.defineProperty(document, 'cookie', {
        configurable: true,
        get: function() { return memCookie; },
        set: function(v) { memCookie = String(v); }
      });
    } catch (e2) {}
  }

  var inspectEnabled = false;
  var overlay = null;
  var labelEl = null;

  function serializeArg(arg) {
    if (arg instanceof Error) return arg.stack || arg.message || String(arg);
    if (typeof arg === 'string') return arg;
    try {
      return typeof arg === 'object' ? JSON.stringify(arg) : String(arg);
    } catch (e) {
      return String(arg);
    }
  }

  function postLog(level, args, meta) {
    try {
      var message = Array.prototype.map.call(args, serializeArg).join(' ');
      window.parent.postMessage({
        type: 'builder:console',
        payload: {
          level: level,
          message: message,
          source: meta && meta.source,
          line: meta && meta.line,
          column: meta && meta.column,
          timestamp: Date.now()
        }
      }, '*');
    } catch (e) {}
  }

  ['log', 'warn', 'error', 'info'].forEach(function(level) {
    var original = console[level];
    console[level] = function() {
      postLog(level, arguments);
      if (typeof original === 'function') {
        original.apply(console, arguments);
      }
    };
  });

  window.addEventListener('error', function(event) {
    postLog('error', [event.message || 'Runtime error'], {
      source: event.filename || 'app.js',
      line: event.lineno,
      column: event.colno
    });
  });

  window.addEventListener('unhandledrejection', function(event) {
    var reason = event.reason;
    var msg = reason instanceof Error ? (reason.message || String(reason)) : String(reason);
    postLog('error', ['Unhandled promise rejection: ' + msg], {
      source: 'promise'
    });
  });

  function ensureOverlay() {
    if (overlay) return;
    overlay = document.createElement('div');
    overlay.setAttribute('data-builder-ui', 'true');
    overlay.style.cssText = 'position:fixed;pointer-events:none;z-index:2147483646;border:2px solid #2563eb;background:rgba(37,99,235,0.08);border-radius:4px;transition:all 80ms ease;display:none;';
    labelEl = document.createElement('div');
    labelEl.setAttribute('data-builder-ui', 'true');
    labelEl.style.cssText = 'position:fixed;pointer-events:none;z-index:2147483647;background:#2563eb;color:#ffffff;font:600 11px/1.2 -apple-system,BlinkMacSystemFont,sans-serif;padding:3px 6px;border-radius:4px;display:none;white-space:nowrap;box-shadow:0 2px 6px rgba(15,23,42,0.2);';
    document.body.appendChild(overlay);
    document.body.appendChild(labelEl);
  }

  function hideOverlay() {
    if (overlay) overlay.style.display = 'none';
    if (labelEl) labelEl.style.display = 'none';
  }

  function computeSelector(el) {
    if (!el || el.nodeType !== 1) return '';
    if (el.id) return '#' + el.id;
    var parts = [];
    var cur = el;
    var depth = 0;
    while (cur && cur.nodeType === 1 && cur !== document.body && depth < 4) {
      var seg = cur.tagName.toLowerCase();
      if (cur.id) {
        parts.unshift('#' + cur.id);
        break;
      }
      if (cur.className && typeof cur.className === 'string') {
        var classes = cur.className.trim().split(/\\s+/).filter(Boolean).slice(0, 2);
        if (classes.length) seg += '.' + classes.join('.');
      }
      var parent = cur.parentElement;
      if (parent) {
        var siblings = Array.prototype.filter.call(parent.children, function(ch) {
          return ch.tagName === cur.tagName;
        });
        if (siblings.length > 1) {
          var idx = siblings.indexOf(cur) + 1;
          seg += ':nth-of-type(' + idx + ')';
        }
      }
      parts.unshift(seg);
      cur = cur.parentElement;
      depth++;
    }
    return parts.join(' > ') || el.tagName.toLowerCase();
  }

  function handleMouseMove(e) {
    if (!inspectEnabled) return;
    var target = e.target;
    if (!target || target === document.body || target === document.documentElement) {
      hideOverlay();
      return;
    }
    if (target.getAttribute && target.getAttribute('data-builder-ui') === 'true') return;
    ensureOverlay();
    var rect = target.getBoundingClientRect();
    overlay.style.display = 'block';
    overlay.style.top = rect.top + 'px';
    overlay.style.left = rect.left + 'px';
    overlay.style.width = rect.width + 'px';
    overlay.style.height = rect.height + 'px';

    var tag = target.tagName.toLowerCase();
    var idPart = target.id ? '#' + target.id : '';
    var clsPart = (typeof target.className === 'string' && target.className.trim())
      ? '.' + target.className.trim().split(/\\s+/)[0]
      : '';
    labelEl.textContent = tag + idPart + clsPart;
    labelEl.style.display = 'block';
    var topPos = rect.top - 24;
    labelEl.style.top = (topPos < 4 ? rect.bottom + 4 : topPos) + 'px';
    labelEl.style.left = Math.max(4, Math.min(rect.left, window.innerWidth - 140)) + 'px';
  }

  function handleClick(e) {
    if (!inspectEnabled) return;
    var target = e.target;
    if (!target || (target.getAttribute && target.getAttribute('data-builder-ui') === 'true')) return;
    e.preventDefault();
    e.stopPropagation();

    var text = (target.innerText || target.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 120);
    var outer = (target.outerHTML || '').replace(/\\s+/g, ' ').slice(0, 320);

    window.parent.postMessage({
      type: 'builder:element-selected',
      payload: {
        selector: computeSelector(target),
        tagName: target.tagName.toLowerCase(),
        id: target.id || undefined,
        className: typeof target.className === 'string' ? target.className.trim() : undefined,
        textSnippet: text,
        outerHtmlSnippet: outer
      }
    }, '*');

    inspectEnabled = false;
    document.body.style.cursor = '';
    hideOverlay();
  }

  document.addEventListener('mousemove', handleMouseMove, true);
  document.addEventListener('click', handleClick, true);
  document.addEventListener('mouseleave', hideOverlay);

  var canvasContextMap = typeof WeakMap === 'function' ? new WeakMap() : null;
  var cachedWebglProbe = null;

  function readRendererLabel(gl) {
    if (!gl) return undefined;
    try {
      var ext = gl.getExtension('WEBGL_debug_renderer_info');
      var param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      var label = String(gl.getParameter(param) || '').trim();
      return label ? label.slice(0, 96) : undefined;
    } catch (e) {
      return undefined;
    }
  }

  function isProbeCanvas(el) {
    if (!el) return true;
    if (el.__nvProbeCanvas || el.__nvDisposedCanvas) return true;
    if (!el.isConnected && el.width <= 2 && el.height <= 2) return true;
    return false;
  }

  function probeWebglSupport() {
    var existing = findPrimaryCanvas();
    var existingMeta = (existing && canvasContextMap) ? canvasContextMap.get(existing) : null;
    if (existingMeta && existingMeta.isWebgl) {
      cachedWebglProbe = { supported: true, version: existingMeta.version, renderer: existingMeta.renderer };
      return cachedWebglProbe;
    }
    if (cachedWebglProbe) return cachedWebglProbe;
    var supported = false;
    var version = 'None';
    var rendererName = undefined;
    try {
      var p = document.createElement('canvas');
      p.__nvProbeCanvas = true;
      p.width = 1;
      p.height = 1;
      var gl2 = p.getContext('webgl2', { failIfMajorPerformanceCaveat: false });
      if (gl2) {
        supported = true;
        version = 'WebGL 2';
        rendererName = readRendererLabel(gl2);
        var lose2 = gl2.getExtension('WEBGL_lose_context');
        if (lose2) lose2.loseContext();
      } else {
        var gl1 = p.getContext('webgl', { failIfMajorPerformanceCaveat: false }) || p.getContext('experimental-webgl');
        if (gl1) {
          supported = true;
          version = 'WebGL 1';
          rendererName = readRendererLabel(gl1);
          var lose1 = gl1.getExtension('WEBGL_lose_context');
          if (lose1) lose1.loseContext();
        }
      }
    } catch (e) {}
    cachedWebglProbe = { supported: supported, version: version, renderer: rendererName };
    return cachedWebglProbe;
  }

  function findPrimaryCanvas() {
    var list = document.querySelectorAll('canvas');
    if (!list || list.length === 0) return null;
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      var m = canvasContextMap ? canvasContextMap.get(c) : null;
      if (m && m.isWebgl && c.width > 0 && c.height > 0) return c;
    }
    for (var j = 0; j < list.length; j++) {
      if (list[j].width > 0 && list[j].height > 0) return list[j];
    }
    return list[0];
  }

  try {
    if (canvasContextMap && HTMLCanvasElement && HTMLCanvasElement.prototype && !HTMLCanvasElement.prototype.__nvWebglPatched) {
      var origGetContext = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function(contextType, contextAttrs) {
        var ctx = null;
        var normType = typeof contextType === 'string' ? contextType.toLowerCase() : '';
        var wantsGl = normType === 'webgl2' || normType === 'webgl' || normType === 'experimental-webgl';
        ctx = origGetContext.call(this, contextType, contextAttrs);
        if (!ctx && wantsGl) {
          var relaxed = Object.assign({}, contextAttrs || {}, {
            failIfMajorPerformanceCaveat: false,
            powerPreference: 'default',
            antialias: false
          });
          try { ctx = origGetContext.call(this, contextType, relaxed); } catch (e) {}
          if (!ctx && normType === 'webgl2') {
            try { ctx = origGetContext.call(this, 'webgl', relaxed); } catch (e) {}
          }
        }
        if (ctx && typeof contextType === 'string' && !isProbeCanvas(this)) {
          var normalized = normType;
          var prev = canvasContextMap.get(this);
          if (!prev) {
            var isGl2 = typeof WebGL2RenderingContext !== 'undefined' && ctx instanceof WebGL2RenderingContext;
            var isGl1 = !isGl2 && (normalized === 'webgl2' || normalized === 'webgl' || normalized === 'experimental-webgl');
            var meta = {
              type: normalized,
              context: ctx,
              isWebgl: isGl2 || isGl1,
              version: isGl2 ? 'WebGL 2' : (isGl1 ? 'WebGL 1' : 'None'),
              renderer: (isGl2 || isGl1) ? readRendererLabel(ctx) : undefined,
              lost: false,
              lostTimer: null
            };
            canvasContextMap.set(this, meta);
            if (isGl2 || isGl1) {
              var canvasRef = this;
              canvasRef.addEventListener('webglcontextlost', function(evt) {
                if (evt && typeof evt.preventDefault === 'function') evt.preventDefault();
                if (isProbeCanvas(canvasRef) || !canvasRef.isConnected) return;
                var currentMeta = canvasContextMap.get(canvasRef);
                if (!currentMeta) return;
                currentMeta.lost = true;
                sampleCanvasMetrics(false);
                if (currentMeta.lostTimer) clearTimeout(currentMeta.lostTimer);
                currentMeta.lostTimer = setTimeout(function() {
                  var latest = canvasContextMap.get(canvasRef);
                  var stillLost = Boolean(
                    latest &&
                    latest.lost &&
                    canvasRef.isConnected &&
                    !isProbeCanvas(canvasRef) &&
                    (!latest.context || typeof latest.context.isContextLost !== 'function' || latest.context.isContextLost())
                  );
                  if (stillLost) {
                    postLog('error', ['WebGL context terputus (webglcontextlost). Coba muat ulang pratinjau.'], { source: 'webgl' });
                  } else if (latest && latest.lost && (!latest.context || (typeof latest.context.isContextLost === 'function' && !latest.context.isContextLost()))) {
                    latest.lost = false;
                  }
                }, 1500);
              }, false);
              canvasRef.addEventListener('webglcontextrestored', function() {
                var currentMeta = canvasContextMap.get(canvasRef);
                if (currentMeta) {
                  if (currentMeta.lostTimer) {
                    clearTimeout(currentMeta.lostTimer);
                    currentMeta.lostTimer = null;
                  }
                  currentMeta.lost = false;
                }
                if (!isProbeCanvas(canvasRef) && canvasRef.isConnected) {
                  postLog('info', ['WebGL context pulih dan kembali aktif.'], { source: 'webgl' });
                  sampleCanvasMetrics(false);
                }
              }, false);
              canvasRef.addEventListener('webglcontextcreationerror', function(evt) {
                if (isProbeCanvas(canvasRef)) return;
                postLog('error', ['Gagal membuat konteks WebGL: ' + ((evt && evt.statusMessage) || 'tidak diketahui')], { source: 'webgl' });
              }, false);
            }
          }
        }
        return ctx;
      };
      HTMLCanvasElement.prototype.__nvWebglPatched = true;
    }
  } catch (e) {}

  window.__nvWebglStatus = function() {
    var canvas = findPrimaryCanvas();
    var meta = (canvas && canvasContextMap) ? canvasContextMap.get(canvas) : null;
    var probe = (meta && meta.isWebgl) ? null : probeWebglSupport();
    return {
      canvasFound: Boolean(canvas),
      hasWebgl: Boolean(meta ? meta.isWebgl : false),
      webglVersion: meta && meta.isWebgl ? meta.version : (probe ? probe.version : 'None'),
      webglRenderer: (meta && meta.renderer) || (probe && probe.renderer),
      webglContextLost: Boolean(meta && meta.lost),
      webglSupported: meta && meta.isWebgl ? true : (probe ? probe.supported : false)
    };
  };

  function computeVarianceFromBytes(bytes, stride) {
    var sum = 0;
    var sumSq = 0;
    var count = 0;
    for (var i = 0; i < bytes.length; i += stride) {
      var lum = 0.299 * bytes[i] + 0.587 * bytes[i + 1] + 0.114 * bytes[i + 2];
      sum += lum;
      sumSq += lum * lum;
      count++;
    }
    if (count === 0) return { variance: 0, isBlank: true };
    var mean = sum / count;
    var variance = Math.max(0, (sumSq / count) - (mean * mean));
    return { variance: variance, isBlank: variance < 1.2 };
  }

  function sampleCanvasMetrics(includePixels) {
    var canvas = findPrimaryCanvas();
    var hook = window.__nvGame || window.__GAME_TEST__;
    var state = {};
    if (hook && typeof hook.getState === 'function') {
      try { state = hook.getState() || {}; } catch (e) {}
    }
    var width = canvas ? canvas.width : 0;
    var height = canvas ? canvas.height : 0;
    var meta = (canvas && canvasContextMap) ? canvasContextMap.get(canvas) : null;
    var hasWebgl = Boolean((meta && meta.isWebgl) || state.hasWebgl);
    var webglVersion = meta && meta.isWebgl
      ? meta.version
      : (state.webglVersion && state.webglVersion !== 'None' ? state.webglVersion : 'None');
    var webglRenderer = meta && meta.renderer ? meta.renderer : undefined;
    var webglContextLost = Boolean((meta && meta.lost) || state.contextLost);
    var probe = includePixels && !hasWebgl ? probeWebglSupport() : cachedWebglProbe;
    if (!webglRenderer && probe && probe.renderer && (hasWebgl || !canvas)) {
      webglRenderer = probe.renderer;
    }
    if (canvas && !meta && width > 0 && height > 0 && includePixels && !state.hasWebgl) {
      // Only check without mutating uninitialized canvas contexts via probe metadata
      hasWebgl = false;
    }
    var pixelVariance = undefined;
    var isBlank = undefined;
    if (canvas && includePixels && width > 0 && height > 0) {
      try {
        var p = document.createElement('canvas');
        p.width = 48;
        p.height = 36;
        var pctx = p.getContext('2d');
        if (pctx) {
          pctx.drawImage(canvas, 0, 0, 48, 36);
          var img = pctx.getImageData(0, 0, 48, 36).data;
          var res2d = computeVarianceFromBytes(img, 4);
          pixelVariance = res2d.variance;
          isBlank = res2d.isBlank;
        }
      } catch (e) {}
      if ((isBlank === true || pixelVariance === undefined) && meta && meta.isWebgl && meta.context && !meta.lost && canvas.isConnected) {
        try {
          var gl = meta.context;
          var sampleW = Math.min(32, Math.max(1, width));
          var sampleH = Math.min(24, Math.max(1, height));
          var startX = Math.max(0, Math.floor((width - sampleW) / 2));
          var startY = Math.max(0, Math.floor((height - sampleH) / 2));
          var buf = new Uint8Array(sampleW * sampleH * 4);
          gl.readPixels(startX, startY, sampleW, sampleH, gl.RGBA, gl.UNSIGNED_BYTE, buf);
          var resGl = computeVarianceFromBytes(buf, 4);
          if (pixelVariance === undefined || resGl.variance > pixelVariance) {
            pixelVariance = resGl.variance;
            isBlank = resGl.isBlank;
          }
        } catch (e) {}
      }
    }
    window.parent.postMessage({
      type: 'builder:game-metrics',
      payload: {
        canvasFound: Boolean(canvas),
        width: width,
        height: height,
        hasWebgl: hasWebgl,
        webglVersion: hasWebgl ? webglVersion : (probe ? probe.version : 'None'),
        webglRenderer: webglRenderer,
        webglContextLost: webglContextLost,
        webglSupported: probe ? probe.supported : undefined,
        pixelVariance: pixelVariance,
        isBlank: isBlank,
        mode: state.mode,
        level: state.level,
        score: state.score,
        health: state.health,
        maxHealth: state.maxHealth,
        fps: state.fps,
        drawCalls: state.drawCalls,
        triangles: state.triangles,
        geometries: state.geometries,
        textures: state.textures,
        objects: state.objects,
        seed: state.seed,
        hasTestHook: Boolean(hook),
        updatedAt: Date.now()
      }
    }, '*');
  }

  setInterval(function() {
    if (document.querySelector('canvas') || window.__nvGame) {
      sampleCanvasMetrics(false);
    }
  }, 1500);

  window.addEventListener('load', function() {
    setTimeout(function() {
      sampleCanvasMetrics(false);
    }, 350);
  });

  window.addEventListener('message', function(e) {
    if (!e.data || typeof e.data !== 'object') return;
    if (e.data.type === 'builder:inspect') {
      inspectEnabled = Boolean(e.data.enabled);
      document.body.style.cursor = inspectEnabled ? 'crosshair' : '';
      if (!inspectEnabled) hideOverlay();
    } else if (e.data.type === 'builder:game-command') {
      var cmd = e.data.command;
      var hook = window.__nvGame || window.__GAME_TEST__;
      if (cmd === 'inspectCanvas' || cmd === 'checkWebgl') {
        sampleCanvasMetrics(true);
      } else if (hook && cmd === 'pause' && typeof hook.pause === 'function') {
        hook.pause();
        sampleCanvasMetrics(false);
      } else if (hook && cmd === 'resume' && typeof hook.resume === 'function') {
        hook.resume();
        sampleCanvasMetrics(false);
      } else if (hook && cmd === 'restart' && typeof hook.restart === 'function') {
        hook.restart();
        sampleCanvasMetrics(false);
      } else if (hook && cmd === 'toggleDebug' && typeof hook.toggleDebug === 'function') {
        hook.toggleDebug();
      }
    }
  });
})();
</script>`;
}

function escapeInlineStyle(css: string): string {
  return css.replace(/<\/style/gi, '<\\/style');
}

function escapeInlineScript(js: string): string {
  return js.replace(/<\/script/gi, '<\\/script');
}

export function isReactTsProject(files: ProjectFileMap): boolean {
  const normalized = new Map<string, string>();
  for (const [k, v] of Object.entries(files)) {
    normalized.set(normalizePath(k), v);
  }
  const isDevTool = (p: string) =>
    /^(?:scripts|tests|__tests__)\/|(?:\.|^)(?:config|test|spec)\.[cm]?[jt]s$|^package\.json$|^tsconfig\.json$/i.test(p);

  const keys = Array.from(normalized.keys()).filter((k) => !isDevTool(k));
  const lowerKeys = new Set(keys.map((k) => k.toLowerCase()));

  if (keys.some((k) => /\.(tsx|jsx)$/i.test(k))) {
    return true;
  }

  const entryPaths = [
    'src/main.tsx',
    'src/main.jsx',
    'src/main.ts',
    'src/main.js',
    'src/index.tsx',
    'src/index.jsx',
    'src/index.ts',
    'src/index.js',
    'src/app.tsx',
    'src/app.jsx',
    'src/game/main.tsx',
    'src/game/main.ts',
    'src/game/index.ts',
    'main.tsx',
    'main.jsx',
    'main.ts',
    'index.tsx',
    'index.jsx',
    'index.ts',
    'app.tsx',
    'app.jsx',
  ];
  if (entryPaths.some((p) => lowerKeys.has(p))) {
    return true;
  }

  const indexHtml = normalized.get('index.html') || '';
  if (indexHtml) {
    const modMatches = Array.from(
      indexHtml.matchAll(/<script\b([^>]*)src=["']([^"']+)["'][^>]*>/gi)
    );
    const hasModuleTsOrSrc = modMatches.some((m) => {
      const isMod = /\btype=["']module["']/i.test(m[1] || '');
      const src = normalizePath(m[2] || '');
      return isMod && (/\.(tsx|ts|jsx|mjs)$/i.test(src) || src.startsWith('src/')) && lowerKeys.has(src.toLowerCase());
    });
    if (hasModuleTsOrSrc) return true;

    const hasStaticJs = modMatches.some((m) => {
      const src = normalizePath(m[2] || '');
      return /\.js$/i.test(src) && lowerKeys.has(src.toLowerCase());
    });
    if (hasStaticJs) return false;
  }

  return keys.some((k) => /\.ts$/i.test(k) && !/\.d\.ts$/i.test(k));
}

export function needsVirtualModuleBundler(files: ProjectFileMap): boolean {
  if (isReactTsProject(files)) return true;
  const html =
    Object.entries(files).find(([k]) => normalizePath(k).toLowerCase() === 'index.html')?.[1] || '';
  if (!html) return false;
  return Array.from(html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)).some((m) => {
    const attrs = m[1] || '';
    const body = m[2] || '';
    if (!/\btype=["']module["']/i.test(attrs)) return false;
    if (/\bsrc=["'][^"']+["']/i.test(attrs)) return true;
    return /^\s*import\s+/m.test(body);
  });
}

export function buildPreviewBridgeScript(): string {
  return buildBridgeScript();
}

export function buildPreviewSrcDoc(files: ProjectFileMap, injectBridge = true): string {
  const htmlKey =
    Object.keys(files).find((k) => normalizePath(k) === 'index.html') ||
    Object.keys(files).find((k) => k.endsWith('.html'));

  let html =
    (htmlKey ? files[htmlKey] : '') ||
    `<!doctype html><html lang="id"><head><meta charset="UTF-8"><title>Pratinjau</title></head><body style="font-family:sans-serif;padding:2rem;color:#334155;">File index.html tidak ditemukan.</body></html>`;

  const fileLookup = new Map<string, string>();
  for (const [k, v] of Object.entries(files)) {
    fileLookup.set(normalizePath(k), v);
  }

  // Inline local stylesheet links (escaping </style> to prevent tag breakout)
  html = html.replace(
    /<link\b[^>]*href=["']([^"']+)["'][^>]*>/gi,
    (match, href: string) => {
      if (!/rel=["']stylesheet["']/i.test(match)) return match;
      if (/^(https?:)?\/\//i.test(href) || href.startsWith('data:')) return match;
      const css = fileLookup.get(normalizePath(href));
      if (css !== undefined) {
        return `<style data-source="${normalizePath(href)}">\n${escapeInlineStyle(css)}\n</style>`;
      }
      return match;
    }
  );

  // Inline local script tags (escaping </script> to prevent tag breakout)
  html = html.replace(
    /<script\b([^>]*)src=["']([^"']+)["']([^>]*)><\/script>/gi,
    (match, before: string, src: string, after: string) => {
      if (/^(https?:)?\/\//i.test(src) || src.startsWith('data:')) return match;
      const js = fileLookup.get(normalizePath(src));
      if (js !== undefined) {
        const isModule = /type=["']module["']/i.test(before + after);
        const typeAttr = isModule ? ' type="module"' : '';
        return `<script${typeAttr} data-source="${normalizePath(src)}">\n${escapeInlineScript(js)}\n</script>`;
      }
      return match;
    }
  );

  if (injectBridge) {
    html = injectBridgeIntoHtml(html);
  } else {
    html = injectScriptIntoHtml(html, buildSandboxRuntimeShimScript());
  }

  return html;
}

function injectScriptIntoHtml(html: string, scriptTag: string): string {
  // Keep importmap intact before any module scripts; place script right after importmap if present
  const importMapMatch = html.match(/<script\b[^>]*type=["']importmap["'][^>]*>[\s\S]*?<\/script>/i);
  if (importMapMatch && importMapMatch.index !== undefined) {
    const insertAt = importMapMatch.index + importMapMatch[0].length;
    return `${html.slice(0, insertAt)}\n${scriptTag}${html.slice(insertAt)}`;
  }
  const headOpenMatch = html.match(/<head\b[^>]*>/i);
  if (headOpenMatch && headOpenMatch.index !== undefined) {
    const insertAt = headOpenMatch.index + headOpenMatch[0].length;
    return `${html.slice(0, insertAt)}\n${scriptTag}${html.slice(insertAt)}`;
  }
  if (/<\/head>/i.test(html)) {
    return html.replace(/<\/head>/i, `${scriptTag}\n</head>`);
  }
  if (/<\/body>/i.test(html)) {
    return html.replace(/<\/body>/i, `${scriptTag}\n</body>`);
  }
  return html + scriptTag;
}

export function injectBridgeIntoHtml(html: string): string {
  return injectScriptIntoHtml(html, buildBridgeScript());
}
