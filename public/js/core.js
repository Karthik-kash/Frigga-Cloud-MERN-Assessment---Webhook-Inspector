/* Shared client for every page: API access, session, escaping, toast, theme, sidebar and command palette. */
(function () {
  'use strict';

  var TOKEN_KEY = 'nw_token';
  var NW = (window.NW = {});

  // ---------- helpers ----------
  NW.$ = function (id) { return document.getElementById(id); };

  // Every piece of stored data goes through esc() before it is placed in innerHTML.
  // Without this, a form submission or page title containing <script> would run in an editor's browser.
  NW.esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };

  NW.ago = function (iso) {
    var s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
    if (s < 60) return 'just now';
    if (s < 3600) return Math.floor(s / 60) + 'm ago';
    if (s < 86400) return Math.floor(s / 3600) + 'h ago';
    if (s < 172800) return 'Yesterday';
    return Math.floor(s / 86400) + 'd ago';
  };

  var PILL = 'inline-flex px-sm py-xs rounded-sm font-small text-small ';
  var OK = 'bg-light-success/15 dark:bg-dark-success/15 text-light-success dark:text-dark-success';
  var WARN = 'bg-light-warning/15 dark:bg-dark-warning/15 text-light-warning dark:text-dark-warning';
  NW.pill = function (ok, onText, offText) {
    return '<span class="' + PILL + (ok ? OK : WARN) + '">' + NW.esc(ok ? onText : offText) + '</span>';
  };
  NW.pillClass = function (ok) { return PILL + (ok ? OK : WARN); };

  NW.debounce = function (fn, ms) {
    var t;
    return function () {
      var args = arguments, self = this;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(self, args); }, ms || 250);
    };
  };

  // ---------- session ----------
  NW.token = function () { return localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY); };
  NW.setToken = function (token, remember) {
    localStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(TOKEN_KEY);
    (remember ? localStorage : sessionStorage).setItem(TOKEN_KEY, token);
  };
  NW.logout = function () {
    localStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(TOKEN_KEY);
    window.location.href = '/login.html';
  };

  // ---------- API ----------
  function ApiError(message, status, details) {
    var e = new Error(message);
    e.status = status;
    e.details = details;
    return e;
  }

  NW.api = async function (path, opts) {
    opts = opts || {};
    var url = new URL('/api' + path, window.location.origin);
    Object.keys(opts.params || {}).forEach(function (k) {
      var v = opts.params[k];
      if (v !== '' && v != null) url.searchParams.set(k, v);
    });
    var headers = {};
    var token = NW.token();
    if (token) headers.Authorization = 'Bearer ' + token;
    if (opts.body !== undefined) headers['Content-Type'] = 'application/json';

    var res;
    try {
      res = await fetch(url, { method: opts.method || 'GET', headers: headers, body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined });
    } catch (e) {
      throw ApiError('Cannot reach the server. Check that it is running.', 0);
    }
    if (res.status === 204) return null;
    var data = null;
    try { data = await res.json(); } catch (e) { /* non-JSON body */ }
    if (!res.ok) {
      // An expired session on a data call sends the user back to sign in. Login/register errors stay on the form.
      if (res.status === 401 && !/^\/auth\/(login|register|forgot)/.test(path)) NW.logout();
      throw ApiError((data && data.error && data.error.message) || 'Request failed', res.status, data && data.error && data.error.details);
    }
    return data;
  };

  // ---------- toast ----------
  var toastTimer;
  NW.toast = function (msg) {
    var el = NW.$('toast'), text = NW.$('toast-msg');
    if (!el || !text) return;
    text.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 4500);
  };
  NW.fail = function (err) { NW.toast((err && err.message) || 'Something went wrong'); };

  // Runs a click/submit handler, shows API errors as a toast, and disables the control meanwhile.
  NW.guard = function (btn, fn) {
    return async function (e) {
      if (e && e.preventDefault) e.preventDefault();
      if (btn) btn.disabled = true;
      try { await fn(e); } catch (err) { NW.fail(err); } finally { if (btn) btn.disabled = false; }
    };
  };

  NW.copy = async function (text) {
    try { await navigator.clipboard.writeText(text); return true; } catch (e) { window.prompt('Copy this value:', text); return false; }
  };

  // ---------- theme ----------
  function initTheme() {
    var html = document.documentElement, toggle = NW.$('theme-toggle');
    if (!toggle) return;
    var icon = NW.$('theme-icon'), label = NW.$('theme-label');
    function sync() {
      var dark = html.classList.contains('dark');
      if (icon) icon.textContent = dark ? 'light_mode' : 'dark_mode';
      if (label) label.textContent = dark ? 'Light' : 'Dark';
    }
    sync();
    toggle.addEventListener('click', function () {
      html.classList.toggle('dark');
      try { localStorage.setItem('nw_theme', html.classList.contains('dark') ? 'dark' : 'light'); } catch (e) { /* private mode */ }
      sync();
    });
  }

  // ---------- sidebar ----------
  function initSidebar() {
    var sidebar = NW.$('app-sidebar'), backdrop = NW.$('sidebar-backdrop');
    if (!sidebar) return;
    var mobile = NW.$('mobile-menu-btn'), collapse = NW.$('sidebar-collapse-btn');
    if (mobile) mobile.addEventListener('click', function () { sidebar.classList.remove('-translate-x-full'); backdrop.hidden = false; });
    if (backdrop) backdrop.addEventListener('click', function () { sidebar.classList.add('-translate-x-full'); backdrop.hidden = true; });
    if (collapse) collapse.addEventListener('click', function () {
      var collapsed = sidebar.classList.toggle('w-[64px]');
      sidebar.classList.toggle('w-[240px]', !collapsed);
      sidebar.querySelectorAll('.sidebar-label').forEach(function (l) { l.classList.toggle('hidden', collapsed); });
    });
  }

  // ---------- command palette ----------
  var NAV = [
    { label: 'Go to Dashboard', href: '/dashboard.html', key: 'G D' },
    { label: 'Go to Pages: Split Editor', href: '/pages.html', key: 'G P' },
    { label: 'Go to Media Library', href: '/media.html', key: 'G M' },
    { label: 'Go to Forms Inbox', href: '/forms-inbox.html', key: 'G F' },
    { label: 'Go to Redirects', href: '/redirects.html', key: 'G R' },
    { label: 'Go to SEO', href: '/seo.html', key: 'G S' },
    { label: 'Go to Languages', href: '/languages.html', key: 'G L' },
    { label: 'Go to Agents', href: '/agents.html', key: 'G A' },
    { label: 'Go to Settings', href: '/settings.html', key: 'G ,' },
    { label: 'Toggle Dark / Light Theme', action: 'theme', key: 'T' },
    { label: 'Sign out', action: 'logout', key: '' },
  ];

  function initPalette() {
    var modal = NW.$('cmd-modal'), input = NW.$('cmd-input'), list = NW.$('cmd-list'), trigger = NW.$('cmd-trigger');
    if (!modal || !input || !list) return;
    var results = [], active = 0, seq = 0;

    function run(item) {
      modal.hidden = true;
      if (item.action === 'theme') NW.$('theme-toggle').click();
      else if (item.action === 'logout') NW.logout();
      else if (item.href) window.location.href = item.href;
    }

    function render() {
      list.innerHTML = results.map(function (item, i) {
        var on = i === active ? ' bg-light-surface-raised dark:bg-dark-surface-raised' : '';
        return '<li><button type="button" data-i="' + i + '" class="w-full px-md py-sm rounded-sm flex items-center justify-between text-left hover:bg-light-surface-raised dark:hover:bg-dark-surface-raised' + on + '">' +
          '<span class="font-body text-body text-light-text dark:text-dark-text">' + NW.esc(item.label) + '</span>' +
          '<kbd class="font-code text-code text-light-text-muted dark:text-dark-text-muted">' + NW.esc(item.key || '') + '</kbd></button></li>';
      }).join('') || '<li class="px-md py-sm font-small text-small text-light-text-muted dark:text-dark-text-muted">No matches</li>';
      list.querySelectorAll('button').forEach(function (b) {
        b.addEventListener('click', function () { run(results[Number(b.getAttribute('data-i'))]); });
      });
    }

    async function update(q) {
      var mine = ++seq;
      var needle = q.toLowerCase();
      results = NAV.filter(function (n) { return n.label.toLowerCase().indexOf(needle) !== -1; });
      active = 0;
      render();
      if (q.length >= 2) {
        try {
          var res = await NW.api('/pages', { params: { q: q, limit: 5 } });
          if (mine !== seq) return; // a newer keystroke superseded this lookup
          var pages = res.items.map(function (p) { return { label: 'Page: ' + p.title + ' (' + p.slug + ')', href: '/pages.html?id=' + p.id, key: p.locale }; });
          results = pages.concat(results);
          render();
        } catch (e) { /* palette keeps working with navigation only */ }
      }
    }
    var debounced = NW.debounce(update, 200);

    function open() { modal.hidden = false; input.value = ''; update(''); input.focus(); }
    if (trigger) trigger.addEventListener('click', open);
    input.addEventListener('input', function () { debounced(input.value); });
    modal.addEventListener('click', function (e) { if (e.target === modal) modal.hidden = true; });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); active = Math.min(active + 1, results.length - 1); render(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); active = Math.max(active - 1, 0); render(); }
      else if (e.key === 'Enter' && results[active]) { e.preventDefault(); run(results[active]); }
    });
    document.addEventListener('keydown', function (e) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); if (modal.hidden) open(); else modal.hidden = true; }
      else if (e.key === 'Escape' && !modal.hidden) modal.hidden = true;
    });
  }

  // ---------- page start ----------
  function showFatal(message) {
    var bar = document.createElement('div');
    bar.setAttribute('role', 'alert');
    bar.className = 'fixed top-0 inset-x-0 z-50 px-lg py-md bg-light-danger dark:bg-dark-danger text-white dark:text-dark-accent-contrast font-small text-small text-center';
    bar.textContent = message;
    document.body.appendChild(bar);
  }

  var NEVER = new Promise(function () {}); // used when the page is navigating away

  // NW.start()                 -> signed-in app page, resolves with { user, workspace }
  // NW.start({ public: true }) -> login/register, only wires the theme toggle
  NW.start = async function (opts) {
    opts = opts || {};
    initTheme();
    if (opts.public) return null;

    if (!NW.token()) { window.location.href = '/login.html'; return NEVER; }
    var me;
    try {
      me = await NW.api('/auth/me');
    } catch (e) {
      if (e.status !== 401) showFatal(e.message);
      return NEVER; // a 401 already redirected to the login page
    }
    NW.me = me;

    var set = function (id, text) { var el = NW.$(id); if (el) el.textContent = text; };
    set('nw-user-initials', me.user.initials);
    set('nw-user-name', me.user.name);
    set('nw-user-title', me.user.title || me.user.role);
    set('nw-ws-label', 'WORKSPACE · ' + (me.workspace.domain || me.workspace.name).toUpperCase());
    var out = NW.$('nw-logout');
    if (out) out.addEventListener('click', function (e) { e.preventDefault(); NW.logout(); });

    initSidebar();
    initPalette();
    return me;
  };
})();
