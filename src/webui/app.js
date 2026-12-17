/*
 * Sightline graphical app — plain browser JavaScript, no build step and no CDN.
 * The strings live in the HTML (`window.__SL_STRINGS__`), so switching language never reloads.
 *
 * Language policy: the interface is English or Persian. Technical values (URLs, header names,
 * selectors, the audited page's own title) are always shown exactly as found — they must be
 * copyable — and the Persian view adds a one-line Persian explanation next to each finding.
 */
(function () {
  'use strict';

  var S = window.__SL_STRINGS__ || { en: {}, fa: {} };
  var FA_HINTS = window.__SL_FA_HINTS__ || [];
  var RULES = window.__SL_PRESET__ || null;

  var state = {
    lang: 'en',
    view: 'home',          // home | running | report
    modules: ['rules', 'seo', 'links', 'website'],
    filter: 'all',
    report: null,
    progress: { step: '', pct: 0 },
    error: '',
    abort: null,
    ai: { status: null, result: '', warning: '', loading: false, asking: false, chat: [] },
    upd: { supported: false, updateAvailable: false, running: false, current: '', latest: '', repo: '', branch: '' },
    auditHeaders: null,
    diff: null,        // ReportDiff from the last re-check, rendered on top of the report
    lastAudit: null,   // inputs of the last audit, so the Re-check button can repeat it
  };

  // Named access on window (an element with id="view") would otherwise shadow `$`/`$$`,
  // because a named property on the object is preferred over `var` on the global scope.
  var q1 = function (sel, root) { return (root || document).querySelector(sel); };
  var qa = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  var $ = q1;
  var $$ = qa;

  function t(key, vars) {
    var dict = S[state.lang] || S.en;
    var s = dict[key] !== undefined ? dict[key] : (S.en[key] !== undefined ? S.en[key] : key);
    if (vars) s = s.replace(/\{(\w+)\}/g, function (_, k) { return vars[k] === undefined ? '{' + k + '}' : String(vars[k]); });
    return s;
  }

  // Hints arrive as { match: 'pfx:…' | 'inc:…' | 'rx:…' | [rules], text } — the same
  // table the server uses for the Persian report, so the wording never drifts.
  function hintMatches(rule, id) {
    if (typeof rule !== 'string') return false;
    if (rule.indexOf('pfx:') === 0) return id.indexOf(rule.slice(4)) === 0;
    if (rule.indexOf('inc:') === 0) return id.indexOf(rule.slice(4)) !== -1;
    if (rule.indexOf('rx:') === 0) { try { return new RegExp(rule.slice(3)).test(id); } catch (e) { return false; } }
    return false;
  }

  function faHint(id) {
    for (var i = 0; i < FA_HINTS.length; i++) {
      var m = FA_HINTS[i] && FA_HINTS[i].match;
      var rules = Array.isArray(m) ? m : [m];
      for (var j = 0; j < rules.length; j++) if (hintMatches(rules[j], id)) return FA_HINTS[i].text;
    }
    return '';
  }

  function esc(s) {
    return String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === 'class') node.className = attrs[k];
      else if (k === 'html') node.innerHTML = attrs[k];
      else if (k === 'text') node.textContent = attrs[k];
      else if (k === 'data-t') { node.setAttribute('data-t', attrs[k]); node.textContent = t(attrs[k]); }
      else if (k === 'data-t-placeholder') { node.setAttribute('data-t-placeholder', attrs[k]); node.placeholder = t(attrs[k]); }
      else if (k === 'data-t-aria') { node.setAttribute('data-t-aria', attrs[k]); node.setAttribute('aria-label', t(attrs[k])); }
      else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
      else if (attrs[k] !== undefined && attrs[k] !== null && attrs[k] !== false) node.setAttribute(k, attrs[k]);
    });
    (children || []).forEach(function (c) {
      if (c === undefined || c === null || c === false) return;
      node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    });
    return node;
  }

  // ---------- language ----------
  function applyLang(lang) {
    state.lang = lang;
    try { localStorage.setItem('sl.lang', lang); } catch (e) { /* private mode */ }
    var rtl = lang === 'fa';
    document.documentElement.lang = lang === 'fa' ? 'fa' : 'en';
    document.documentElement.dir = rtl ? 'rtl' : 'ltr';
    $$('[data-t]').forEach(function (el) { el.textContent = t(el.getAttribute('data-t')); });
    $$('[data-t-placeholder]').forEach(function (el) { el.setAttribute('placeholder', t(el.getAttribute('data-t-placeholder'))); });
    $$('[data-t-aria]').forEach(function (el) { el.setAttribute('aria-label', t(el.getAttribute('data-t-aria'))); });
    $$('#lang button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-lang') === lang)); });
    render();
    renderUpdBadge();
  }

  // ---------- routing ----------
  function render() {
    var root = $('#view');
    root.innerHTML = '';
    if (state.view === 'home') root.appendChild(homeView());
    else if (state.view === 'running') root.appendChild(runningView());
    else if (state.view === 'report') root.appendChild(reportView());
    $$('#nav button').forEach(function (b) {
      var target = b.getAttribute('data-view');
      b.setAttribute('aria-current', String(target === state.view || (target === 'audit' && state.view !== 'rules')));
    });
    window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
  }

  // ---------- home ----------
  function homeView() {
    var wrap = el('section', { class: 'page hero' });
    wrap.appendChild(el('h1', { class: 'display', text: t('hero.title') }));
    wrap.appendChild(el('p', { class: 'lead', text: t('hero.lead') }));

    var input = el('input', { id: 'url', type: 'url', class: 'url', 'data-t-placeholder': 'url.placeholder', dir: 'ltr', autocomplete: 'url', spellcheck: 'false' });
    input.value = localStorage.getItem('sl.url') || '';
    input.addEventListener('input', function () { state.auditHeaders = null; });
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter') start(); });
    var label = el('label', { for: 'url', class: 'label', text: t('url.label') });

    var go = el('button', { class: 'btn primary', type: 'button', text: t('btn.audit'), onclick: function () { start(); } });
    var goRules = el('button', { class: 'btn', type: 'button', text: t('btn.rulesAudit'), onclick: function () { start(true); } });

    wrap.appendChild(el('div', { class: 'field' }, [label, input, el('div', { class: 'row' }, [go, goRules])]));

    // modules + options
    var mods = el('div', { class: 'chips' });
    var ALL = ['rules', 'seo', 'links', 'website', 'security', 'cloudflare', 'hreflang', 'secrets'];
    ALL.forEach(function (m) {
      var on = state.modules.indexOf(m) !== -1;
      var chip = el('button', { class: 'chip' + (on ? ' on' : ''), type: 'button', 'aria-pressed': String(on), text: t('modules.' + m) });
      chip.addEventListener('click', function () {
        var i = state.modules.indexOf(m);
        if (i === -1) state.modules.push(m); else state.modules.splice(i, 1);
        chip.classList.toggle('on'); chip.setAttribute('aria-pressed', String(i === -1));
      });
      mods.appendChild(chip);
    });
    wrap.appendChild(el('div', { class: 'block' }, [el('h2', { class: 'h2', text: t('modules.title') }), mods]));

    var pages = el('input', { type: 'number', min: '1', max: '200', class: 'num', id: 'pages', value: String(state.pages || 25) });
    var links = el('input', { type: 'number', min: '1', max: '2000', class: 'num', id: 'links', value: String(state.links || 150) });
    var cfg = el('input', { type: 'text', class: 'text', id: 'config', dir: 'ltr', 'data-t-placeholder': 'options.configHelp' });
    cfg.value = localStorage.getItem('sl.config') || '';
    wrap.appendChild(el('div', { class: 'block' }, [
      el('h2', { class: 'h2', text: t('options.title') }),
      el('div', { class: 'opts' }, [
        el('div', { class: 'opt' }, [el('label', { for: 'pages', class: 'label', text: t('options.pages') }), pages]),
        el('div', { class: 'opt' }, [el('label', { for: 'links', class: 'label', text: t('options.links') }), links]),
      ]),
      el('div', { class: 'opt wide' }, [el('label', { for: 'config', class: 'label', text: t('options.config') }), cfg]),
    ]));

    // saved site connections (address + optional access headers)
    wrap.appendChild(connCard());

    // the Pishkan rules, read from the real preset on the server
    wrap.appendChild(rulesCard());
    return wrap;
  }

  function rulesCard() {
    var card = el('div', { class: 'block card' });
    card.appendChild(el('h2', { class: 'h2', text: t('rules.title') }));
    if (!RULES) {
      card.appendChild(el('p', { class: 'muted', text: t('rules.error') }));
      return card;
    }
    card.appendChild(el('p', { class: 'lead small', text: t('rules.lead') }));

    function group(titleKey, items, cls) {
      if (!items || !items.length) return null;
      var ul = el('ul', { class: 'list ' + (cls || '') });
      items.forEach(function (x) { ul.appendChild(el('li', { class: 'mono', dir: 'ltr', text: x })); });
      return el('div', { class: 'rule-group' }, [el('h3', { class: 'h3', text: t(titleKey) }), ul]);
    }

    var pages = (RULES.pages || []);
    var pub = pages.filter(function (p) { return p.indexable === true; }).map(function (p) { return p.url; });
    var priv = pages.filter(function (p) { return p.indexable === false; }).map(function (p) { return p.url; });
    var grid = el('div', { class: 'rule-grid' });
    [
      group('rules.public', pub, 'ok'),
      group('rules.private', priv, 'lock'),
      group('rules.robotsDisallow', (RULES.robots || {}).mustIncludeDisallow),
      group('rules.robotsAllow', (RULES.robots || {}).mustNotIncludeDisallow, 'ok'),
      group('rules.sitemapInclude', (RULES.sitemap || {}).mustInclude, 'ok'),
      group('rules.sitemapExclude', (RULES.sitemap || {}).mustNotInclude, 'lock'),
    ].forEach(function (g) { if (g) grid.appendChild(g); });
    card.appendChild(grid);

    var schema = pages.filter(function (p) { return (p.requiredSchemaTypes || []).length; });
    if (schema.length) {
      var list = el('ul', { class: 'list' });
      schema.forEach(function (p) {
        list.appendChild(el('li', {}, [
          el('code', { dir: 'ltr', text: p.url }),
          el('span', { class: 'muted', text: ' — ' }),
          el('span', { dir: 'ltr', text: (p.requiredSchemaTypes || []).join(', ') }),
        ]));
      });
      card.appendChild(el('div', { class: 'rule-group wide' }, [el('h3', { class: 'h3', text: t('rules.schema') }), list]));
    }
    return card;
  }

  // ---------- run ----------
  function start(withRules) {
    var urlInput = $('#url');
    var url = (urlInput && urlInput.value || '').trim();
    if (!url) { flashError(t('error.url')); return; }
    try { localStorage.setItem('sl.url', url); } catch (e) { /* ignore */ }
    var cfgEl = $('#config');
    var config = cfgEl && cfgEl.value.trim() ? cfgEl.value.trim() : '';
    try { localStorage.setItem('sl.config', config); } catch (e) { /* ignore */ }

    state.pages = Number(($('#pages') || {}).value) || 25;
    state.links = Number(($('#links') || {}).value) || 150;
    var modules = state.modules.slice();
    if (withRules && modules.indexOf('rules') === -1) modules.push('rules');
    if (withRules && !config) config = 'preset';   // server resolves the Pishkan preset

    state.lastAudit = { url: url, config: config, modules: modules, pages: state.pages, links: state.links, headers: state.auditHeaders || null };
    runAuditStream(state.lastAudit);
  }

  /** Re-check: run the very same audit again so the server can diff it against the last one. */
  function recheck() {
    if (!state.lastAudit) { state.view = 'home'; render(); return; }
    runAuditStream(state.lastAudit);
  }

  function runAuditStream(a) {
    state.error = '';
    state.report = null;
    state.diff = null;
    state.progress = { step: t('progress.starting'), pct: 0 };
    state.view = 'running';
    render();

    var controller = new AbortController();
    state.abort = controller;
    fetch('/api/audit', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ url: a.url, modules: a.modules, maxPages: a.pages, maxLinks: a.links, config: a.config, headers: a.headers || undefined }),
      signal: controller.signal,
    }).then(function (res) {
      if (!res.ok) return res.json().then(function (j) { throw new Error(j.error || ('HTTP ' + res.status)); });
      if (!res.body || !res.body.getReader) return res.text().then(handleLines);
      var reader = res.body.getReader();
      var decoder = new TextDecoder();
      var buffer = '';
      function pump() {
        return reader.read().then(function (r) {
          if (r.done) { if (buffer.trim()) handleLine(buffer); return; }
          buffer += decoder.decode(r.value, { stream: true });
          var parts = buffer.split('\n');
          buffer = parts.pop();
          parts.forEach(handleLine);
          return pump();
        });
      }
      return pump();
    }).catch(function (err) {
      if (err && err.name === 'AbortError') { state.view = 'home'; render(); return; }
      state.error = err.message || String(err);
      state.view = 'home';
      render();
      flashError(state.error);
    });
  }

  function handleLines(text) { text.split('\n').forEach(handleLine); }

  function handleLine(line) {
    if (!line || !line.trim()) return;
    var msg;
    try { msg = JSON.parse(line); } catch (e) { return; }
    if (msg.type === 'progress') {
      state.progress = { step: msg.step, pct: msg.pct };
      if (state.view === 'running') updateProgress();
    } else if (msg.type === 'report') {
      state.report = msg.report;
      state.diff = msg.diff || null;
      state.view = 'report';
      state.filter = 'all';
      state.ai.result = '';
      state.ai.warning = '';
      state.ai.chat = [];
      render();
    } else if (msg.type === 'error') {
      state.error = msg.error;
      state.view = 'home';
      render();
      flashError(msg.error);
    }
  }

  function runningView() {
    var wrap = el('section', { class: 'page run' });
    wrap.appendChild(el('h1', { class: 'display small', text: t('progress.title') }));
    var bar = el('div', { class: 'bar' }, [el('i', { id: 'bar-fill', style: 'width:' + state.progress.pct + '%' })]);
    wrap.appendChild(bar);
    wrap.appendChild(el('p', { class: 'step', id: 'step', text: state.progress.step }));
    wrap.appendChild(el('button', {
      class: 'btn', type: 'button', text: t('btn.cancel'),
      onclick: function () { if (state.abort) state.abort.abort(); },
    }));
    return wrap;
  }

  function updateProgress() {
    var fill = $('#bar-fill'); if (fill) fill.style.width = state.progress.pct + '%';
    var step = $('#step'); if (step) step.textContent = state.progress.step;
  }

  function flashError(msg) { flashMsg(msg, 'flash'); }
  function flashOk(msg) { flashMsg(msg, 'flash ok'); }
  function flashMsg(msg, cls) {
    var box = $('#flash');
    if (!box) return;
    box.className = cls;
    box.textContent = msg;
    box.hidden = false;
    clearTimeout(flashMsg._t);
    flashMsg._t = setTimeout(function () { box.hidden = true; }, 8000);
  }

  // ---------- progress strip for long operations (update, restart) ----------
  function showTask(label, pct) {
    var box = $('#task');
    if (!box) return;
    box.hidden = false;
    $('#task-label').textContent = label;
    $('#task-pct').textContent = pct + '%';
    $('#task-fill').style.width = pct + '%';
  }
  function hideTask() {
    var box = $('#task');
    if (box) box.hidden = true;
  }

  // ---------- self-update ----------
  function updateErrText(code) {
    var key = 'update.err.' + String(code || 'unknown');
    var dict = S[state.lang] || S.en;
    return dict[key] !== undefined ? t(key) : t('update.err.unknown');
  }

  function renderUpdBadge() {
    var wrap = $('#upd');
    var badge = $('#upd-badge');
    if (!wrap || !badge) return;
    if (!state.upd.supported) { wrap.hidden = true; return; }
    wrap.hidden = false;
    if (state.upd.updateAvailable && !state.upd.running) {
      badge.className = 'upd-badge on';
      badge.textContent = t('update.available');
      badge.hidden = false;
    } else if (!state.upd.running) {
      badge.hidden = true;
    }
  }

  function refreshUpdateStatus() {
    fetch('/api/update/status')
      .then(function (r) { return r.json(); })
      .then(function (st) {
        state.upd = Object.assign({}, state.upd, st, { running: state.upd.running });
        renderUpdBadge();
      })
      .catch(function () { /* the button stays, it just reports on click */ });
  }

  function waitForServer(tries) {
    fetch('/', { cache: 'no-store' })
      .then(function (r) {
        if (r.ok) { location.reload(); return; }
        throw new Error('down');
      })
      .catch(function () {
        if (tries <= 0) {
          hideTask();
          state.upd.running = false;
          var btn = $('#upd-btn');
          if (btn) btn.disabled = false;
          flashError(updateErrText('restart'));
          refreshUpdateStatus();
          return;
        }
        setTimeout(function () { waitForServer(tries - 1); }, 1500);
      });
  }

  function runUpdate() {
    if (state.upd.running) return;
    state.upd.running = true;
    renderUpdBadge();
    var btn = $('#upd-btn');
    if (btn) btn.disabled = true;
    showTask(t('update.step.check'), 5);

    fetch('/api/update', { method: 'POST' })
      .then(function (res) {
        if (!res.ok) {
          return res.json().then(function (j) { throw new Error(j.error || 'unknown'); }, function () { throw new Error('unknown'); });
        }
        if (!res.body || !res.body.getReader) throw new Error('unknown');
        var reader = res.body.getReader();
        var decoder = new TextDecoder();
        var buffer = '';
        function handle(obj) {
          if (obj.type === 'step') {
            showTask(t('update.step.' + obj.step) || obj.step, typeof obj.pct === 'number' ? obj.pct : 10);
          } else if (obj.type === 'error') {
            throw new Error(obj.code || 'unknown');
          } else if (obj.type === 'done') {
            if (obj.updated) {
              showTask(t('update.restarting'), 100);
              waitForServer(40);
            } else {
              hideTask();
              state.upd.running = false;
              state.upd.updateAvailable = false;
              if (btn) btn.disabled = false;
              renderUpdBadge();
              var badge = $('#upd-badge');
              if (badge) {
                badge.className = 'upd-badge ok';
                badge.textContent = t('update.none');
                badge.hidden = false;
                setTimeout(function () { if (!state.upd.updateAvailable) badge.hidden = true; }, 6000);
              }
            }
          }
        }
        function pump() {
          return reader.read().then(function (r) {
            if (r.done) return;
            buffer += decoder.decode(r.value, { stream: true });
            var parts = buffer.split('\n');
            buffer = parts.pop();
            parts.forEach(function (line) {
              if (line.trim()) handle(JSON.parse(line));
            });
            return pump();
          });
        }
        return pump();
      })
      .catch(function (err) {
        hideTask();
        state.upd.running = false;
        if (btn) btn.disabled = false;
        renderUpdBadge();
        flashError(updateErrText(err && err.message));
      });
  }

  // ---------- report ----------
  function scoreWord(score) {
    if (score === null || score === undefined) return '—';
    return score >= 90 ? t('report.good') : score >= 50 ? t('report.needsWork') : t('report.poor');
  }

  function ring(score, size) {
    var r = size / 2 - Math.max(5, size / 14);
    var c = 2 * Math.PI * r;
    var v = score || 0;
    var color = score == null ? '#c7c7cc' : score >= 90 ? 'var(--ok)' : score >= 50 ? 'var(--warn)' : 'var(--bad)';
    return '<svg class="ring" width="' + size + '" height="' + size + '" viewBox="0 0 ' + size + ' ' + size + '" role="img">' +
      '<circle cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" fill="none" stroke="var(--soft)" stroke-width="' + Math.max(5, size / 14) + '"/>' +
      '<circle cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" fill="none" stroke="' + color + '" stroke-width="' + Math.max(5, size / 14) + '" stroke-linecap="round" stroke-dasharray="' + (c * v / 100) + ' ' + c + '" transform="rotate(-90 ' + size / 2 + ' ' + size / 2 + ')"/>' +
      '<text x="50%" y="50%" dy=".35em" text-anchor="middle" font-size="' + size * 0.3 + '" font-weight="700" fill="var(--ink)">' + (score == null ? '—' : score) + '</text></svg>';
  }


  // ---------- charts ----------
  // Drawn as inline SVG so the page stays one file with no libraries and no network.
  function barChart(items) {
    if (!items.length) return el('p', { class: 'muted', text: t('report.empty') });
    var max = 100, labelW = 118, width = 420, trackW = width - labelW - 34, rowH = 30;
    var wrap = el('div', { class: 'chart' });
    var rows = items.map(function (it, i) {
      var y = i * rowH + 4, score = it.score == null ? 0 : Math.max(2, Math.min(it.score, max) / max * trackW);
      var color = it.score == null ? 'var(--soft)' : it.score >= 90 ? 'var(--ok)' : it.score >= 50 ? 'var(--warn)' : 'var(--bad)';
      return '<g><text x="0" y="' + (y + 18) + '" font-size="12" fill="var(--muted)">' + esc(it.label) + '</text>' +
        '<rect x="' + labelW + '" y="' + (y + 7) + '" width="' + trackW + '" height="10" rx="5" fill="var(--soft)"/>' +
        '<rect x="' + labelW + '" y="' + (y + 7) + '" width="' + score + '" height="10" rx="5" fill="' + color + '"/>' +
        '<text x="' + (width - 4) + '" y="' + (y + 17) + '" font-size="12" font-weight="700" text-anchor="end" fill="var(--ink)">' + (it.score == null ? '—' : it.score) + '</text></g>';
    }).join('');
    wrap.innerHTML = '<svg viewBox="0 0 ' + width + ' ' + (items.length * rowH + 8) + '" width="100%" role="img">' + rows + '</svg>';
    return wrap;
  }

  function donutChart(pass, warn, fail) {
    var size = 190, sw = 26, r = size / 2 - sw / 2 - 2, c = 2 * Math.PI * r;
    var total = Math.max(1, pass + warn + fail);
    var parts = [[pass, 'var(--ok)'], [warn, 'var(--warn)'], [fail, 'var(--bad)']];
    var offset = 0;
    var arcs = parts.map(function (p) {
      var len = p[0] / total * c;
      var a = '<circle cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" fill="none" stroke="' + p[1] + '" stroke-width="' + sw +
        '" stroke-dasharray="' + len + ' ' + (c - len) + '" stroke-dashoffset="' + (-offset) + '" transform="rotate(-90 ' + size / 2 + ' ' + size / 2 + ')"/>';
      offset += len;
      return a;
    }).join('');
    var wrap = el('div', { class: 'chart donut-wrap' });
    wrap.innerHTML = '<svg viewBox="0 0 ' + size + ' ' + size + '" width="' + size + '" height="' + size + '" role="img">' +
      '<circle cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" fill="none" stroke="var(--soft)" stroke-width="' + sw + '"/>' + arcs +
      '<text x="50%" y="47%" text-anchor="middle" font-size="30" font-weight="700" fill="var(--ink)">' + (pass + warn + fail) + '</text>' +
      '<text x="50%" y="62%" text-anchor="middle" font-size="11" fill="var(--muted)">' + esc(t('report.details')) + '</text></svg>';
    return wrap;
  }

  function legendRow(pass, warn, fail) {
    var row = el('div', { class: 'legend' });
    [[t('charts.legendPass'), 'var(--ok)', pass], [t('charts.legendWarn'), 'var(--warn)', warn], [t('charts.legendFail'), 'var(--bad)', fail]].forEach(function (x) {
      var span = el('span');
      span.innerHTML = '<i style="background:' + x[1] + '"></i>' + esc(x[0]) + ' <b>' + x[2] + '</b>';
      row.appendChild(span);
    });
    return row;
  }

  function chartsBlock(cats, totals) {
    var sec = el('section', { class: 'charts-block' });
    sec.appendChild(el('h2', { class: 'h2', text: t('charts.title') }));
    var grid = el('div', { class: 'charts' });
    var card1 = el('div', { class: 'chart-card' }, [el('h3', { class: 'h3', text: t('charts.byArea') })]);
    var sorted = cats.slice().sort(function (a, b) { return (a.score == null ? -1 : a.score) - (b.score == null ? -1 : b.score); });
    card1.appendChild(barChart(sorted.map(function (c) { return { label: t('cat.' + c.key), score: c.score }; })));
    var card2 = el('div', { class: 'chart-card' }, [el('h3', { class: 'h3', text: t('charts.byStatus') })]);
    card2.appendChild(donutChart(totals.pass, totals.warn, totals.fail));
    card2.appendChild(legendRow(totals.pass, totals.warn, totals.fail));
    grid.appendChild(card1); grid.appendChild(card2);
    sec.appendChild(grid);
    return sec;
  }

  var ICON = { pass: '✓', warn: '!', fail: '✗', info: 'i' };

  function reportView() {
    var r = state.report;
    var wrap = el('section', { class: 'page report' });

    // header: score + actions
    var cats = Object.keys(r.categories || {}).map(function (k) { return r.categories[k]; }).filter(Boolean);
    cats.sort(function (a, b) { return a.key === 'rules' ? -1 : b.key === 'rules' ? 1 : 0; });
    var totals = cats.reduce(function (a, c) {
      a.pass += c.summary.pass; a.warn += c.summary.warn; a.fail += c.summary.fail; return a;
    }, { pass: 0, warn: 0, fail: 0 });

    var head = el('div', { class: 'report-head' });
    head.innerHTML = ring(r.score, 108) +
      '<div class="head-text"><h1 class="display small" dir="ltr">' + esc(r.finalUrl) + '</h1>' +
      '<p class="muted">' + esc(t('report.score')) + ': <b>' + (r.score == null ? '—' : r.score) + '/100</b> · ' + esc(scoreWord(r.score)) +
      ' · ' + esc(t('report.meta', { pass: totals.pass, warn: totals.warn, fail: totals.fail })) + '</p>' +
      (r.meta && r.meta.title ? '<p class="muted small" dir="auto">' + esc(r.meta.title) + '</p>' : '') + '</div>';
    wrap.appendChild(head);

    if (state.diff) wrap.appendChild(diffBlock(state.diff));

    if (r.configCheck) {
      var ok = r.configCheck.ok;
      wrap.appendChild(el('div', { class: 'verdict ' + (ok ? 'ok' : 'bad'), text: ok ? t('report.rulesPass') : t('report.rulesFail', { n: r.configCheck.fails }) }));
    }

    // actions: re-check (only when this report came from inputs we can repeat) + exports
    var actions = el('div', { class: 'row' });
    if (state.lastAudit) {
      actions.appendChild(el('button', { class: 'btn primary small recheck-btn', type: 'button', text: t('report.recheck'), onclick: recheck }));
    }
    actions.appendChild(el('button', { class: 'btn small', type: 'button', text: t('report.exportHtml'), onclick: function () { return download('/api/report.html', r, 'seo-report.html', 'text/html'); } }));
    actions.appendChild(el('button', { class: 'btn small', type: 'button', text: t('report.exportJson'), onclick: function () { return downloadJson(r); } }));
    actions.appendChild(el('button', { class: 'btn small', type: 'button', text: t('report.exportMd'), onclick: function () { return download('/api/report.md', r, 'seo-report.md', 'text/markdown'); } }));
    actions.appendChild(el('button', { class: 'btn small', type: 'button', text: t('btn.newAudit'), onclick: function () { state.view = 'home'; render(); } }));
    wrap.appendChild(actions);

    // charts: scores per area + status mix, drawn inline
    wrap.appendChild(chartsBlock(cats, totals));

    // category tiles
    var tiles = el('div', { class: 'tiles' });
    cats.forEach(function (c) {
      var tile = el('button', { class: 'tile', type: 'button', 'aria-pressed': String(state.filter === c.key) });
      tile.innerHTML = ring(c.score, 64) + '<span class="tile-name">' + esc(t('cat.' + c.key)) + '</span>' +
        '<span class="tile-sub">' + esc(t('report.meta', { pass: c.summary.pass, warn: c.summary.warn, fail: c.summary.fail })) + '</span>';
      tile.addEventListener('click', function () {
        state.filter = state.filter === c.key ? 'all' : c.key;
        render();
      });
      tiles.appendChild(tile);
    });
    wrap.appendChild(el('h2', { class: 'h2', text: t('report.categories') }));
    wrap.appendChild(tiles);

    // pages with problems (rules category only)
    var rules = r.categories && r.categories.rules;
    if (rules && r.ruleSummary && r.ruleSummary.length) {
      var table = el('table', { class: 'pages-table' });
      table.innerHTML = '<thead><tr><th>' + esc(t('report.pages')) + '</th><th></th></tr></thead>';
      var tb = el('tbody');
      r.ruleSummary.forEach(function (p) {
        var tr = el('tr');
        tr.appendChild(el('td', { dir: 'ltr', class: 'mono', text: p.target }));
        var badges = el('td', { class: 'badges' });
        if (p.fails) badges.appendChild(el('span', { class: 'badge bad', text: String(p.fails) }));
        if (p.warns) badges.appendChild(el('span', { class: 'badge warn', text: String(p.warns) }));
        tr.appendChild(badges);
        tb.appendChild(tr);
      });
      table.appendChild(tb);
      wrap.appendChild(table);
    }

    wrap.appendChild(aiPanel());

    // filter row + findings
    var filterRow = el('div', { class: 'chips' });
    [['all', 'report.filterAll'], ['issues', 'report.filterIssues'], ['pass', 'report.filterPassed']].forEach(function (f) {
      var on = (state.filter === f[0]) || (f[0] !== 'all' && f[0] !== 'issues' && f[0] !== 'pass' && state.filter === f[0]);
      var b = el('button', { class: 'chip' + (on ? ' on' : ''), type: 'button', text: t(f[1]), 'aria-pressed': String(on) });
      b.addEventListener('click', function () { state.filter = f[0]; render(); });
      filterRow.appendChild(b);
    });
    wrap.appendChild(el('div', { class: 'findings-head' }, [el('h2', { class: 'h2', text: t('report.details') }), filterRow]));

    cats.forEach(function (c) {
      var categoryOnly = state.filter !== 'all' && state.filter !== 'issues' && state.filter !== 'pass';
      if (categoryOnly && state.filter !== c.key) return;
      var checks = c.checks.filter(function (x) {
        if (categoryOnly) return true;
        if (state.filter === 'pass') return x.status === 'pass';
        if (state.filter === 'issues') return x.status === 'fail' || x.status === 'warn';
        return true;
      });
      if (!checks.length && state.filter !== 'all') return;
      wrap.appendChild(categoryBlock(c, checks));
    });
    return wrap;
  }

  function diffBlock(d) {
    var sec = el('section', { class: 'diff' });
    var head = el('div', { class: 'diff-head' });
    var score = '';
    if (d.scoreBefore != null && d.scoreAfter != null) {
      score = ' · ' + t('diff.score') + ': ' + d.scoreBefore + ' → ' + d.scoreAfter +
        (d.scoreDelta == null ? '' : ' (' + (d.scoreDelta > 0 ? '+' : '') + d.scoreDelta + ')');
    }
    head.innerHTML = '<h2 class="h2">' + esc(t('diff.title')) + '</h2>' +
      (score ? '<span class="muted small" dir="auto">' + esc(score) + '</span>' : '');
    sec.appendChild(head);

    var buckets = [
      ['worse', d.worse || [], 'bad'],
      ['fixed', d.fixed || [], 'good'],
      ['improved', d.improved || [], 'good'],
      ['still', d.still || [], 'bad'],
      ['gone', d.gone || [], 'mute'],
      ['added', d.added || [], 'mute'],
    ];
    var total = buckets.reduce(function (n, b) { return n + b[1].length; }, 0);

    if (total) {
      var chips = el('div', { class: 'diff-chips' });
      buckets.forEach(function (b) {
        if (!b[1].length) return;
        chips.appendChild(el('span', { class: 'diff-chip ' + b[2], text: t('diff.' + b[0]) + ' · ' + b[1].length }));
      });
      sec.appendChild(chips);
    } else {
      sec.appendChild(el('p', { class: 'diff-none', text: t('diff.none') }));
      return sec;
    }

    buckets.forEach(function (b) {
      var key = b[0], list = b[1], tone = b[2];
      if (!list.length) return;
      var det = el('details', { class: 'diff-bucket ' + tone, open: tone === 'bad' && key === 'worse' });
      det.appendChild(el('summary', { text: t('diff.' + key) + ' (' + list.length + ')' }));
      list.forEach(function (x) {
        var row = el('div', { class: 'diff-row' });
        var arrow = el('span', { class: 'delta ' + tone });
        arrow.innerHTML = '<span class="ico ' + x.before + '">' + (ICON[x.before] || '·') + '</span>' +
          '<span class="arrow" aria-hidden="true">→</span>' +
          '<span class="ico ' + x.after + '">' + (ICON[x.after] || '·') + '</span>';
        row.appendChild(arrow);
        var body = el('div', { class: 'diff-body' });
        var line = el('div', { class: 'diff-line' });
        line.appendChild(el('b', { text: x.title }));
        line.appendChild(el('span', { class: 'tag', text: t('cat.' + x.category) }));
        if (x.target) line.appendChild(el('span', { class: 'mono small', dir: 'ltr', text: x.target }));
        body.appendChild(line);
        body.appendChild(el('p', { class: 'diff-detail', dir: 'auto', text: x.detail }));
        if ((key === 'worse' || key === 'added' || key === 'still') && x.fix) {
          var fixP = el('p', { class: 'diff-detail fix' });
          fixP.appendChild(el('b', { text: t('report.fix') + ': ' }));
          fixP.appendChild(el('span', { dir: 'auto', text: x.fix }));
          body.appendChild(fixP);
        }
        row.appendChild(body);
        det.appendChild(row);
      });
      sec.appendChild(det);
    });
    return sec;
  }

  function categoryBlock(c, checks) {
    var det = el('details', { class: 'cat', open: c.key === 'rules' });
    var sum = el('summary', { class: 'cat-sum' });
    sum.innerHTML = '<span class="cat-name">' + esc(t('cat.' + c.key)) + '</span>' +
      '<span class="cat-score">' + (c.score == null ? '—' : c.score) + '</span>' +
      '<span class="cat-meta muted">' + esc(t('report.meta', { pass: c.summary.pass, warn: c.summary.warn, fail: c.summary.fail })) + '</span>';
    det.appendChild(sum);
    var list = el('div', { class: 'checks' });
    if (!checks.length) list.appendChild(el('p', { class: 'muted', text: t('report.empty') }));
    checks.slice().sort(function (a, b) {
      var rank = { fail: 0, warn: 1, pass: 2, info: 3 };
      return rank[a.status] - rank[b.status];
    }).forEach(function (ch) { list.appendChild(checkRow(ch)); });
    det.appendChild(list);
    return det;
  }

  function checkRow(ch) {
    var row = el('div', { class: 'check ' + ch.status });
    var head = el('div', { class: 'check-head' }, [
      el('span', { class: 'ico ' + ch.status, 'aria-hidden': 'true', text: ICON[ch.status] || '·' }),
      el('span', { class: 'sr', text: t('status.' + ch.status) }),
      el('span', { class: 'check-title', text: ch.title }),
    ]);
    row.appendChild(head);
    row.appendChild(el('p', { class: 'check-detail', dir: 'auto', text: ch.detail }));
    if (ch.status !== 'pass') {
      var hint = state.lang === 'fa' ? faHint(ch.id) : '';
      if (hint) row.appendChild(el('p', { class: 'check-hint', text: hint }));
      if (ch.current) row.appendChild(labelLine('report.current', ch.current));
      if (ch.why) row.appendChild(labelLine('report.why', ch.why));
      if (ch.fix) row.appendChild(labelLine('report.fix', ch.fix));
    }
    if (ch.items && ch.items.length) {
      var ul = el('ul', { class: 'items' });
      ch.items.slice(0, 12).forEach(function (i) { ul.appendChild(el('li', { dir: 'ltr', class: 'mono', text: i })); });
      if (ch.items.length > 12) ul.appendChild(el('li', { class: 'muted', text: '… +' + (ch.items.length - 12) }));
      row.appendChild(ul);
    }
    return row;
  }

  function labelLine(key, value) {
    var p = el('p', { class: 'check-line' });
    p.appendChild(el('b', { text: t(key) + ': ' }));
    p.appendChild(el('span', { dir: 'auto', text: value }));
    return p;
  }


  // ---------- AI panel ----------
  function aiPanel() {
    var sec = el('section', { class: 'ai-card' });
    var head = el('div', { class: 'ai-head' });
    head.appendChild(el('h2', { class: 'h2', text: t('ai.title') }));
    var badge = el('span', { class: 'ai-badge', text: state.ai.status ? t('ai.status', { p: state.ai.status.provider, m: state.ai.status.model }) : '…' });
    head.appendChild(badge);
    sec.appendChild(head);
    sec.appendChild(el('p', { class: 'muted', text: t('ai.lead') }));

    if (state.ai.loading || state.ai.asking) {
      sec.appendChild(el('div', { class: 'ai-progress' }, [
        el('div', { class: 'bar indet' }, [el('i')]),
        el('p', { class: 'step', text: state.ai.loading ? t('ai.analyzing') : t('ai.thinking') }),
      ]));
    }

    if (state.ai.status && state.ai.status.needsKey) {
      sec.appendChild(el('p', { class: 'ai-warn', text: t('ai.needsKey', { key: state.ai.status.needsKey }) }));
    } else if (state.ai.status) {
      sec.appendChild(el('p', { class: 'ai-note', text: t('ai.offline') }));
    }

    var runBtn = el('button', { class: 'btn primary small', type: 'button', text: state.ai.loading ? t('ai.running') : (state.ai.result ? t('ai.run') : t('ai.run')), disabled: state.ai.loading || null });
    runBtn.addEventListener('click', runAnalysis);
    sec.appendChild(el('div', { class: 'row' }, [runBtn]));

    if (state.ai.warning) sec.appendChild(el('p', { class: 'ai-warn', text: state.ai.warning }));
    if (state.ai.result) sec.appendChild(renderMarkdown(state.ai.result));

    // ---- follow-up chat ----
    sec.appendChild(el('h3', { class: 'h3', text: t('ai.ask') }));
    var log = el('div', { class: 'ai-log' });
    state.ai.chat.forEach(function (m) {
      var bubble = el('div', { class: 'bubble ' + (m.role === 'assistant' ? 'bot' : 'me') });
      if (m.role === 'assistant') bubble.appendChild(renderMarkdown(m.text));
      else bubble.appendChild(el('p', { text: m.text }));
      log.appendChild(bubble);
    });
    if (!state.ai.chat.length) {
      var sug = el('div', { class: 'chips' });
      ['ai.suggest1', 'ai.suggest2', 'ai.suggest3', 'ai.suggest4'].forEach(function (k) {
        var b = el('button', { class: 'chip', type: 'button', text: t(k) });
        b.addEventListener('click', function () { askAi(t(k)); });
        sug.appendChild(b);
      });
      log.appendChild(sug);
    }
    sec.appendChild(log);

    var input = el('input', { class: 'text', type: 'text', id: 'ai-q', placeholder: t('ai.askPlaceholder'), dir: 'auto' });
    var send = el('button', { class: 'btn small', type: 'button', text: state.ai.asking ? t('ai.sending') : t('ai.send'), disabled: state.ai.asking || null });
    send.addEventListener('click', function () { askAi(input.value); });
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter') askAi(input.value); });
    sec.appendChild(el('div', { class: 'row ai-input' }, [input, send]));
    return sec;
  }

  /** Turn **bold** and `code` into nodes; everything else stays text (no innerHTML). */
  function inline(parent, text) {
    var re = /\*\*([^*]+)\*\*|`([^`]+)`/g;
    var last = 0, m;
    while ((m = re.exec(text))) {
      if (m.index > last) parent.appendChild(document.createTextNode(text.slice(last, m.index)));
      if (m[1]) parent.appendChild(el('b', { text: m[1] }));
      else parent.appendChild(el('code', { dir: 'ltr', text: m[2] }));
      last = re.lastIndex;
    }
    if (last < text.length) parent.appendChild(document.createTextNode(text.slice(last)));
    return parent;
  }

  /** Just enough Markdown for model answers: headings, bullets, **bold** and `code`. */
  function renderMarkdown(md) {
    var box = el('div', { class: 'md', dir: 'auto' });
    String(md || '').split(/\n/).forEach(function (line) {
      var l = line.trim();
      if (!l) return;
      var m, p;
      if ((m = l.match(/^(#{1,4})\s+(.*)$/))) {
        box.appendChild(inline(el('h4', { class: 'h4' + (m[1].length === 1 ? ' big' : '') }), m[2]));
      } else if ((m = l.match(/^[-*•]\s+(.*)$/))) {
        p = el('p', { class: 'li' }); p.appendChild(document.createTextNode('• '));
        box.appendChild(inline(p, m[1]));
      } else if ((m = l.match(/^(\d+)[.)]\s+(.*)$/))) {
        p = el('p', { class: 'li' }); p.appendChild(document.createTextNode(m[1] + '. '));
        box.appendChild(inline(p, m[2]));
      } else {
        box.appendChild(inline(el('p'), l));
      }
    });
    return box;
  }

  function runAnalysis() {
    if (!state.report || state.ai.loading) return;
    state.ai.loading = true;
    state.ai.warning = '';
    render();
    postJson('/api/analyze', { report: state.report, lang: state.lang })
      .then(function (res) {
        state.ai.result = res.text;
        state.ai.warning = res.warning || '';
      })
      .catch(function (err) { state.ai.warning = err.message; })
      .then(function () { state.ai.loading = false; render(); });
  }

  function askAi(question) {
    var q = String(question || '').trim();
    if (!q || !state.report || state.ai.asking) return;
    state.ai.chat.push({ role: 'user', text: q });
    state.ai.asking = true;
    render();
    postJson('/api/ask', { report: state.report, question: q, lang: state.lang, conversation: 'gui' })
      .then(function (res) {
        state.ai.chat.push({ role: 'assistant', text: res.text });
        if (res.warning) state.ai.warning = res.warning;
      })
      .catch(function (err) { state.ai.chat.push({ role: 'assistant', text: err.message }); })
      .then(function () { state.ai.asking = false; render(); });
  }

  function postJson(url, body) {
    return fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (res) {
        return res.json().then(function (j) { if (!res.ok) throw new Error(j.error || ('HTTP ' + res.status)); return j; });
      });
  }

  // ---------- site connections ----------
  function loadConns() {
    try { return JSON.parse(localStorage.getItem('sl.conns') || '[]'); } catch (e) { return []; }
  }
  function saveConns(list) {
    try { localStorage.setItem('sl.conns', JSON.stringify(list)); } catch (e) { /* private mode */ }
  }
  /** "Authorization: Bearer x" lines → { Authorization: 'Bearer x' } (max 20, no newlines). */
  function parseHeaderLines(text) {
    var out = {};
    String(text || '').split('\n').forEach(function (line) {
      var i = line.indexOf(':');
      if (i > 0 && Object.keys(out).length < 20) {
        var k = line.slice(0, i).trim();
        var v = line.slice(i + 1).trim();
        if (k && v && k.length <= 128 && v.length <= 4096) out[k] = v;
      }
    });
    return out;
  }

  function testConn(c, btn, out) {
    var old = btn.textContent;
    btn.disabled = true;
    btn.textContent = t('connect.testing');
    out.hidden = false;
    out.className = 'conn-result muted';
    out.textContent = '…';
    postJson('/api/ping', { url: c.url, headers: parseHeaderLines(c.headersText) })
      .then(function (r) {
        btn.disabled = false;
        btn.textContent = old;
        if (r && r.ok) {
          out.className = 'conn-result ok';
          out.textContent = '✓ ' + t('connect.ok') + ' · ' + r.status + (r.title ? ' · ' + r.title : '') + ' · ' + r.timeMs + ' ms';
        } else {
          out.className = 'conn-result bad';
          out.textContent = '✗ ' + t('connect.fail') + (r && r.error ? ' — ' + r.error : '');
        }
      })
      .catch(function () {
        btn.disabled = false;
        btn.textContent = old;
        out.className = 'conn-result bad';
        out.textContent = '✗ ' + t('connect.fail');
      });
  }

  function connCard() {
    var wrap = el('section', { class: 'block conn' });
    wrap.appendChild(el('h2', { class: 'h2', text: t('connect.title') }));
    wrap.appendChild(el('p', { class: 'lead small', text: t('connect.lead') }));

    var list = loadConns();
    var listBox = el('div', { class: 'conn-list' });
    function renderList() {
      listBox.innerHTML = '';
      if (!list.length) {
        listBox.appendChild(el('p', { class: 'muted', text: t('connect.empty') }));
        return;
      }
      list.forEach(function (c, idx) {
        var result = el('span', { class: 'conn-result', hidden: true });
        var info = el('div', { class: 'conn-info' }, [
          el('b', { class: 'conn-name', text: c.name || c.url }),
          el('span', { class: 'conn-url mono', text: c.url }),
          result,
        ]);
        var testBtn = el('button', { class: 'btn small', type: 'button', text: t('connect.test') });
        testBtn.addEventListener('click', function () { testConn(c, testBtn, result); });
        var auditBtn = el('button', { class: 'btn small primary', type: 'button', text: t('connect.audit') });
        auditBtn.addEventListener('click', function () {
          state.auditHeaders = parseHeaderLines(c.headersText);
          var u = $('#url');
          if (u) { u.value = c.url; }
          try { localStorage.setItem('sl.url', c.url); } catch (e) { /* ignore */ }
          start(false);
        });
        var del = el('button', { class: 'btn small ghost', type: 'button', 'aria-label': t('connect.remove'), text: '×' });
        del.addEventListener('click', function () {
          list.splice(idx, 1);
          saveConns(list);
          renderList();
        });
        listBox.appendChild(el('div', { class: 'conn-row' }, [
          info,
          el('div', { class: 'row conn-actions' }, [testBtn, auditBtn, del]),
        ]));
      });
    }
    renderList();

    var nameI = el('input', { class: 'text', type: 'text', 'data-t-placeholder': 'connect.namePh' });
    var urlI = el('input', { class: 'text mono', type: 'text', dir: 'ltr', placeholder: 'https://…' });
    var accI = el('textarea', { class: 'text conn-acc', rows: '2', 'data-t-placeholder': 'connect.accessPh', dir: 'ltr', spellcheck: 'false' });
    var saveBtn = el('button', { class: 'btn primary', type: 'button', text: t('connect.save') });
    saveBtn.addEventListener('click', function () {
      var u = urlI.value.trim();
      if (!u) { flashError(t('connect.needUrl')); return; }
      list.push({ name: nameI.value.trim() || u, url: u, headersText: accI.value });
      saveConns(list);
      renderList();
      nameI.value = '';
      urlI.value = '';
      accI.value = '';
      flashOk(t('connect.saved'));
    });
    wrap.appendChild(listBox);
    wrap.appendChild(el('div', { class: 'conn-form' }, [
      el('div', { class: 'opts' }, [
        el('div', { class: 'opt' }, [el('label', { class: 'label', text: t('connect.name') }), nameI]),
        el('div', { class: 'opt' }, [el('label', { class: 'label', text: t('connect.url') }), urlI]),
      ]),
      el('label', { class: 'label', text: t('connect.access') }),
      accI,
      el('p', { class: 'muted conn-help', text: t('connect.accessHelp') }),
      el('div', { class: 'row' }, [saveBtn]),
    ]));
    return wrap;
  }

  // ---------- downloads ----------
  function download(endpoint, report, filename, type) {
    return fetch(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ report: report, lang: state.lang }) })
      .then(function (res) { if (!res.ok) throw new Error('HTTP ' + res.status); return res.text(); })
      .then(function (text) { save(filename, text, type); flashError(t('report.downloaded')); })
      .catch(function (err) { flashError(t('error.connection') + ' (' + err.message + ')'); });
  }

  function downloadJson(report) {
    try { save('seo-report.json', JSON.stringify(report, null, 2), 'application/json'); } catch (e) { flashError(t('error.connection')); }
  }

  function save(name, text, type) {
    var blob = new Blob([text], { type: type + ';charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  // ---------- boot ----------
  document.addEventListener('DOMContentLoaded', function () {
    $$('#lang button').forEach(function (b) {
      b.addEventListener('click', function () { applyLang(b.getAttribute('data-lang')); });
    });
    $$('#nav button').forEach(function (b) {
      b.addEventListener('click', function () {
        var v = b.getAttribute('data-view');
        if (v === 'rules' || v === 'about') {
          // rules and about live on the home page as cards
          state.view = 'home'; render();
          var target = v === 'rules' ? '.card' : '.hero';
          var el = $(target);
          if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        } else {
          state.view = 'home'; render();
        }
      });
    });
    var saved = 'en';
    try { saved = localStorage.getItem('sl.lang') || 'en'; } catch (e) { /* ignore */ }
    if (saved !== 'en' && saved !== 'fa') saved = 'en';
    fetch('/api/ai/status')
      .then(function (r) { return r.json(); })
      .then(function (s) { state.ai.status = s; })
      .catch(function () { /* the panel still works without the badge */ });

    var updBtn = $('#upd-btn');
    if (updBtn) updBtn.addEventListener('click', runUpdate);
    refreshUpdateStatus();

    applyLang(saved);
  });
})();
