(async function () {
  'use strict';
  var $ = NW.$;
  var me = await NW.start();

  var sel = $('page-selector'), statusPill = $('status-pill'), dirtyInd = $('dirty-indicator'), wordCount = $('word-count');
  var F = { title: $('ed-title'), locale: $('ed-locale'), slug: $('ed-slug'), tag: $('ed-tag'), summary: $('ed-summary'), body: $('ed-body') };
  var current = null; // the full page being edited
  var dirty = false;

  function setDirty(v) { dirty = v; dirtyInd.hidden = !v; }

  function updatePreview() {
    $('pv-title').textContent = F.title.value || 'Untitled Page';
    $('pv-locale').textContent = F.locale.value;
    $('pv-tag').textContent = (F.tag.value || 'PAGE').toUpperCase();
    $('pv-summary').textContent = F.summary.value;
    $('pv-url').textContent = 'https://' + (me.workspace.domain || 'example.com') + (F.slug.value || '/');
    // Build paragraphs as DOM nodes with textContent, so page content can never inject markup into the preview.
    var host = $('pv-body');
    host.textContent = '';
    (F.body.value || '').split(/\n\n+/).forEach(function (para) {
      var p = document.createElement('p');
      p.className = 'text-pretty';
      p.textContent = para;
      host.appendChild(p);
    });
    wordCount.textContent = ((F.body.value || '').trim().split(/\s+/).filter(Boolean).length) + ' words';
  }

  function fill(page) {
    current = page;
    F.title.value = page.title;
    F.locale.value = page.locale;
    F.slug.value = page.slug;
    F.tag.value = page.tag || '';
    F.summary.value = page.summary || '';
    F.body.value = page.body || '';
    statusPill.textContent = page.status;
    statusPill.className = NW.pillClass(page.status === 'Published');
    $('ed-rev').textContent = 'UPDATED ' + NW.ago(page.updatedAt).toUpperCase();
    setDirty(false);
    updatePreview();
  }

  function clearEditor() {
    current = null;
    Object.keys(F).forEach(function (k) { F[k].value = ''; });
    statusPill.textContent = 'No page';
    statusPill.className = NW.pillClass(false);
    $('ed-rev').textContent = '';
    setDirty(false);
    updatePreview();
  }

  function option(p) {
    var o = document.createElement('option');
    o.value = p.id;
    o.textContent = p.slug + '  ·  ' + p.locale;
    return o;
  }

  async function refreshList(selectId) {
    var res = await NW.api('/pages', { params: { limit: 100 } });
    sel.textContent = '';
    res.items.forEach(function (p) { sel.appendChild(option(p)); });
    if (!res.items.length) { clearEditor(); return; }
    var id = res.items.some(function (p) { return p.id === selectId; }) ? selectId : res.items[0].id;
    sel.value = id;
    fill((await NW.api('/pages/' + id)).page);
  }

  function confirmDiscard() { return !dirty || window.confirm('You have unsaved changes. Discard them?'); }

  function values() {
    var slug = F.slug.value.trim();
    if (slug && slug.charAt(0) !== '/') slug = '/' + slug;
    return { title: F.title.value.trim(), locale: F.locale.value, slug: slug, tag: F.tag.value.trim(), summary: F.summary.value, body: F.body.value };
  }

  async function save(status, message) {
    if (!current) return NW.toast('Create a page first');
    var res = await NW.api('/pages/' + current.id, { method: 'PATCH', body: Object.assign(values(), { status: status }) });
    fill(res.page);
    var opt = sel.querySelector('option[value="' + res.page.id + '"]');
    if (opt) opt.textContent = res.page.slug + '  ·  ' + res.page.locale;
    NW.toast(message(res.page));
  }

  // ---- load locales, then pages ----
  try {
    var locales = (await NW.api('/locales')).items;
    F.locale.innerHTML = locales.map(function (l) { return '<option value="' + NW.esc(l.code) + '">' + NW.esc(l.code) + '</option>'; }).join('');
    var wanted = new URLSearchParams(window.location.search).get('id');
    await refreshList(wanted);
  } catch (e) { NW.fail(e); }

  sel.addEventListener('change', async function () {
    var next = sel.value;
    if (!confirmDiscard()) { sel.value = current ? current.id : ''; return; }
    try { fill((await NW.api('/pages/' + next)).page); } catch (e) { NW.fail(e); }
  });

  Object.keys(F).forEach(function (k) {
    F[k].addEventListener('input', function () { setDirty(true); updatePreview(); });
    F[k].addEventListener('change', function () { setDirty(true); updatePreview(); });
  });
  window.addEventListener('beforeunload', function (e) { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

  var saveBtn = $('save-draft-btn'), pubBtn = $('publish-btn');
  saveBtn.addEventListener('click', NW.guard(saveBtn, async function () {
    if (current && current.status === 'Published' && !window.confirm('This page is published. Saving as a draft will unpublish it. Continue?')) return;
    await save('Draft', function (p) { return 'Saved "' + p.title + '" as Draft'; });
  }));
  pubBtn.addEventListener('click', NW.guard(pubBtn, async function () {
    await save('Published', function (p) { return 'Published "' + p.title + '" to ' + p.locale; });
  }));

  var newBtn = $('new-page-btn');
  newBtn.addEventListener('click', NW.guard(newBtn, async function () {
    if (!confirmDiscard()) return;
    var locale = F.locale.options.length ? F.locale.options[0].value : 'en-US';
    var suffix = Math.random().toString(36).slice(2, 6);
    var res = await NW.api('/pages', { method: 'POST', body: { title: 'Untitled Entry', locale: locale, slug: '/journal/untitled-' + suffix, tag: 'JOURNAL', body: 'Start writing your editorial piece...' } });
    await refreshList(res.page.id);
    NW.toast('Created new draft page');
  }));

  var delBtn = $('delete-page-btn');
  delBtn.addEventListener('click', NW.guard(delBtn, async function () {
    if (!current) return;
    if (!window.confirm('Delete "' + current.title + '" permanently? This cannot be undone.')) return;
    await NW.api('/pages/' + current.id, { method: 'DELETE' });
    var title = current.title;
    setDirty(false);
    await refreshList();
    NW.toast('Deleted "' + title + '"');
  }));

  // ---- preview width toggle ----
  var frame = $('pv-frame'), desk = $('pv-desktop-btn'), mob = $('pv-mobile-btn');
  var ON = 'h-[28px] px-sm rounded-sm bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border font-small text-small text-light-text dark:text-dark-text';
  var OFF = 'h-[28px] px-sm rounded-sm font-small text-small text-light-text-muted dark:text-dark-text-muted';
  desk.addEventListener('click', function () { frame.classList.remove('max-w-[360px]'); desk.className = ON; mob.className = OFF; });
  mob.addEventListener('click', function () { frame.classList.add('max-w-[360px]'); mob.className = ON; desk.className = OFF; });
})();
