(async function () {
  'use strict';
  var $ = NW.$, esc = NW.esc;
  var me = await NW.start();

  var audit = null, selectedId = null;
  var tbody = $('seo-tbody'), edTitle = $('seo-title'), edDesc = $('seo-desc'), edRobots = $('seo-robots');
  var form = $('seo-form'), saveBtn = form.querySelector('[type="submit"]');

  function current() { return audit && audit.items.find(function (i) { return i.id === selectedId; }); }

  function renderSummary() {
    $('seo-score').firstChild.nodeValue = String(audit.score); // the "/100" span after it stays untouched
    var missing = audit.issues.missingDescription;
    var other = audit.issues.titleTooLong + audit.issues.descriptionTooLong;
    var parts = [];
    if (missing) parts.push(missing + ' missing description' + (missing > 1 ? 's' : ''));
    if (other) parts.push(other + ' over length');
    $('seo-issues').textContent = parts.length ? parts.join(' · ') : 'No issues found';
    $('seo-sitemap').textContent = audit.published + ' indexable published pages';
  }

  function renderTable() {
    if (!audit.items.length) {
      tbody.innerHTML = '<tr><td colspan="3" class="px-lg py-xl text-center font-small text-small text-light-text-muted dark:text-dark-text-muted">No pages yet. Create one in Pages first.</td></tr>';
      return;
    }
    tbody.innerHTML = audit.items.map(function (it) {
      var sel = it.id === selectedId ? 'bg-light-surface-raised/60 dark:bg-dark-surface-raised/60 border-l-2 border-light-accent dark:border-dark-accent' : 'hover:bg-light-surface-raised dark:hover:bg-dark-surface-raised';
      return '<tr data-id="' + esc(it.id) + '" class="h-[48px] cursor-pointer ' + sel + '">' +
        '<td class="px-lg font-code text-code">' + esc(it.slug) + '</td>' +
        '<td class="px-lg font-code text-code text-light-text-muted dark:text-dark-text-muted">' + esc(it.robots) + '</td>' +
        '<td class="px-lg">' + NW.pill(it.healthy, 'Healthy', it.problems[0] === 'missing-description' ? 'Missing meta' : 'Needs attention') + '</td></tr>';
    }).join('');
  }

  function updateSerp() {
    var cur = current();
    $('seo-title-len').textContent = edTitle.value.length + '/60';
    $('seo-desc-len').textContent = edDesc.value.length + '/160';
    $('serp-url').textContent = 'https://' + (me.workspace.domain || 'example.com') + (cur ? cur.slug : '');
    $('serp-title').textContent = edTitle.value || 'Untitled Page';
    $('serp-desc').textContent = edDesc.value || 'No meta description set.';
  }

  function selectItem(id) {
    selectedId = id;
    var cur = current();
    [edTitle, edDesc, edRobots, saveBtn].forEach(function (el) { el.disabled = !cur; });
    edTitle.value = cur ? cur.title : '';
    edDesc.value = cur ? cur.description : '';
    edRobots.value = cur ? cur.robots : 'index, follow';
    renderTable();
    updateSerp();
  }

  async function load(url, method) {
    audit = await NW.api(url, { method: method || 'GET' });
    renderSummary();
    selectItem(audit.items.some(function (i) { return i.id === selectedId; }) ? selectedId : (audit.items[0] ? audit.items[0].id : null));
  }

  tbody.addEventListener('click', function (e) {
    var tr = e.target.closest('tr[data-id]');
    if (tr) selectItem(tr.getAttribute('data-id'));
  });
  edTitle.addEventListener('input', updateSerp);
  edDesc.addEventListener('input', updateSerp);

  form.addEventListener('submit', NW.guard(saveBtn, async function () {
    var cur = current();
    if (!cur) return;
    await NW.api('/pages/' + cur.id, { method: 'PATCH', body: { seoTitle: edTitle.value, seoDescription: edDesc.value, robots: edRobots.value } });
    await load('/seo');
    NW.toast('Saved SEO metadata for ' + cur.slug);
  }));

  var auditBtn = $('run-audit-btn');
  auditBtn.addEventListener('click', NW.guard(auditBtn, async function () {
    await load('/seo/audit', 'POST');
    NW.toast('SEO audit completed across ' + audit.total + ' pages. Score ' + audit.score + '/100');
  }));

  try { await load('/seo'); } catch (e) { NW.fail(e); }
})();
