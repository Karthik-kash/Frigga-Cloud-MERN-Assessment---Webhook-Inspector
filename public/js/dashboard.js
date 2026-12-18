(async function () {
  'use strict';
  var $ = NW.$, esc = NW.esc;
  await NW.start();

  var filter = 'all';

  async function loadStats() {
    var d = await NW.api('/dashboard');
    $('m-published').textContent = d.publishedPages;
    $('m-published-sub').textContent = '+' + d.publishedThisWeek + ' published this week';
    $('m-pending').textContent = d.pendingTranslations;
    $('m-pending-badge').textContent = d.activeTargetLocales + (d.activeTargetLocales === 1 ? ' locale' : ' locales');
    $('m-pending-sub').textContent = d.pendingTranslations ? 'Pages missing in active locales' : 'All active locales are covered';
    $('m-forms').textContent = d.unreadForms;
    $('m-forms-sub').textContent = d.unreadToday + ' new today';
    $('m-seo-badge').textContent = d.seoScore + '/100';
    $('m-redirects').textContent = d.activeRedirects;

    $('dash-locales').innerHTML = d.locales.map(function (l) {
      var label = l.code + ' · ' + l.name + (l.primary ? ' (Primary)' : '');
      var bar = l.coverage === 100 ? 'bg-light-success dark:bg-dark-success' : 'bg-light-accent dark:bg-dark-accent';
      return '<div class="flex flex-col gap-xs"><div class="flex items-center justify-between font-small text-small">' +
        '<span class="font-code text-code">' + esc(label) + '</span>' +
        '<span class="tabular-nums text-light-text-muted dark:text-dark-text-muted">' + l.coverage + '%</span></div>' +
        '<div class="h-sm rounded-sm bg-light-surface-raised dark:bg-dark-surface-raised overflow-hidden">' +
        '<div class="h-full ' + bar + '" data-w="' + l.coverage + '"></div></div></div>';
    }).join('');
    $('dash-locales').querySelectorAll('[data-w]').forEach(function (el) { el.style.width = el.getAttribute('data-w') + '%'; });

    $('dash-agents').innerHTML = d.runs.length ? d.runs.map(function (r) {
      return '<li class="py-sm flex items-center justify-between gap-md"><div class="min-w-0">' +
        '<p class="font-body text-body font-medium truncate">' + esc(r.agentName) + '</p>' +
        '<p class="font-small text-small text-light-text-muted dark:text-dark-text-muted truncate">' + esc(r.summary) + '</p></div>' +
        '<span class="font-code text-code text-light-text-muted dark:text-dark-text-muted shrink-0">' + NW.ago(r.createdAt) + '</span></li>';
    }).join('') : '<li class="py-sm font-small text-small text-light-text-muted dark:text-dark-text-muted">No agent runs yet. Run one from the Agents screen.</li>';
  }

  async function loadPages() {
    var res = await NW.api('/pages', { params: { limit: 8, status: filter === 'all' ? '' : filter } });
    var body = $('recent-pages-body');
    if (!res.items.length) {
      body.innerHTML = '<tr><td colspan="5" class="px-lg py-xl text-center font-small text-small text-light-text-muted dark:text-dark-text-muted">No pages yet. <a class="text-light-accent dark:text-dark-accent hover:underline" href="/pages.html">Create your first page</a>.</td></tr>';
      return;
    }
    body.innerHTML = res.items.map(function (p) {
      return '<tr class="h-[48px] hover:bg-light-surface-raised dark:hover:bg-dark-surface-raised transition-colors duration-state-change">' +
        '<td class="px-lg font-body text-body font-medium"><a href="/pages.html?id=' + esc(p.id) + '" class="hover:text-light-accent dark:hover:text-dark-accent">' + esc(p.title) + '</a></td>' +
        '<td class="px-lg font-code text-code text-light-text-muted dark:text-dark-text-muted">' + esc(p.slug) + '</td>' +
        '<td class="px-lg font-code text-code text-light-text-muted dark:text-dark-text-muted">' + esc(p.locale) + '</td>' +
        '<td class="px-lg">' + NW.pill(p.status === 'Published', 'Published', 'Draft') + '</td>' +
        '<td class="px-lg text-right"><button type="button" data-id="' + esc(p.id) + '" data-status="' + esc(p.status) + '" data-title="' + esc(p.title) + '" class="toggle-status-btn h-[28px] px-sm rounded-sm border border-light-border dark:border-dark-border font-small text-small text-light-text dark:text-dark-text hover:bg-light-surface-raised dark:hover:bg-dark-surface-raised">' +
        (p.status === 'Published' ? 'Unpublish' : 'Publish') + '</button></td></tr>';
    }).join('');
  }

  // One delegated listener instead of one per row.
  $('recent-pages-body').addEventListener('click', async function (e) {
    var btn = e.target.closest('.toggle-status-btn');
    if (!btn) return;
    var next = btn.getAttribute('data-status') === 'Published' ? 'Draft' : 'Published';
    btn.disabled = true;
    try {
      await NW.api('/pages/' + btn.getAttribute('data-id'), { method: 'PATCH', body: { status: next } });
      NW.toast('Updated "' + btn.getAttribute('data-title') + '" to ' + next);
      await Promise.all([loadPages(), loadStats()]);
    } catch (err) { NW.fail(err); btn.disabled = false; }
  });

  var FILTER_ON = 'bg-light-surface-raised dark:bg-dark-surface-raised text-light-text dark:text-dark-text font-medium border border-light-border dark:border-dark-border';
  var FILTER_OFF = 'text-light-text-muted dark:text-dark-text-muted hover:text-light-text dark:hover:text-dark-text border border-transparent';
  var btns = document.querySelectorAll('.dash-filter, [data-filter]');
  btns.forEach(function (b) {
    b.addEventListener('click', function () {
      filter = b.getAttribute('data-filter');
      btns.forEach(function (x) { x.className = 'dash-filter h-[32px] px-md rounded-md font-small text-small ' + (x === b ? FILTER_ON : FILTER_OFF); });
      loadPages().catch(NW.fail);
    });
  });

  try { await Promise.all([loadStats(), loadPages()]); } catch (e) { NW.fail(e); }
})();
