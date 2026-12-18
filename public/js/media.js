(async function () {
  'use strict';
  var $ = NW.$, esc = NW.esc;
  await NW.start();

  var assets = [], selectedId = null;
  var searchEl = $('media-search'), typeEl = $('media-type-filter'), tbody = $('media-tbody');
  var ICONS = { PDF: 'description', SVG: 'draw', WEBP: 'image' };

  function current() { return assets.find(function (a) { return a.id === selectedId; }); }

  function renderInspector() {
    var a = current();
    $('insp-format').textContent = a ? a.format : '—';
    $('insp-dims').textContent = a ? (a.dims || '—') : '—';
    $('insp-icon').textContent = a ? ICONS[a.format] || 'image' : 'image';
    $('insp-name').value = a ? a.name : '';
    $('insp-alt').value = a ? a.alt : '';
    ['insp-name', 'insp-alt', 'copy-url-btn', 'delete-asset-btn'].forEach(function (id) { $(id).disabled = !a; });
  }

  function renderTable() {
    if (!assets.length) {
      tbody.innerHTML = '<tr><td colspan="4" class="px-lg py-xl text-center font-small text-small text-light-text-muted dark:text-dark-text-muted">No assets found. Use "Upload asset" to add one.</td></tr>';
      return;
    }
    tbody.innerHTML = assets.map(function (a) {
      var sel = a.id === selectedId ? 'bg-light-surface-raised/60 dark:bg-dark-surface-raised/60 border-l-2 border-light-accent dark:border-dark-accent' : 'hover:bg-light-surface-raised dark:hover:bg-dark-surface-raised';
      var muted = 'text-light-text-muted dark:text-dark-text-muted';
      return '<tr data-id="' + esc(a.id) + '" class="h-[48px] cursor-pointer ' + sel + '">' +
        '<td class="px-lg font-code text-code font-medium">' + esc(a.name) + '</td>' +
        '<td class="px-lg font-code text-code ' + muted + '">' + esc(a.format) + '</td>' +
        '<td class="px-lg font-code text-code tabular-nums ' + muted + '">' + esc(a.dims || '—') + '</td>' +
        '<td class="px-lg font-code text-code tabular-nums ' + muted + '">' + esc(a.size || '—') + '</td></tr>';
    }).join('');
  }

  async function load(keepId) {
    var res = await NW.api('/media', { params: { q: searchEl.value.trim(), format: typeEl.value === 'all' ? '' : typeEl.value } });
    assets = res.items;
    selectedId = assets.some(function (a) { return a.id === (keepId || selectedId); }) ? (keepId || selectedId) : (assets[0] ? assets[0].id : null);
    renderTable();
    renderInspector();
  }

  tbody.addEventListener('click', function (e) {
    var tr = e.target.closest('tr[data-id]');
    if (!tr) return;
    selectedId = tr.getAttribute('data-id');
    renderTable();
    renderInspector();
  });

  var reload = NW.debounce(function () { load().catch(NW.fail); }, 250);
  searchEl.addEventListener('input', reload);
  typeEl.addEventListener('change', reload);

  var saveBtn = $('insp-form').querySelector('[type="submit"]');
  $('insp-form').addEventListener('submit', NW.guard(saveBtn, async function () {
    var a = current();
    if (!a) return;
    var res = await NW.api('/media/' + a.id, { method: 'PATCH', body: { name: $('insp-name').value, alt: $('insp-alt').value } });
    await load(res.item.id);
    NW.toast('Updated metadata for ' + res.item.name);
  }));

  $('copy-url-btn').addEventListener('click', async function () {
    var a = current();
    if (!a) return;
    await NW.copy('/media/' + a.name);
    NW.toast('Copied path /media/' + a.name);
  });

  var delBtn = $('delete-asset-btn');
  delBtn.addEventListener('click', NW.guard(delBtn, async function () {
    var a = current();
    if (!a || !window.confirm('Delete "' + a.name + '"? This cannot be undone.')) return;
    await NW.api('/media/' + a.id, { method: 'DELETE' });
    selectedId = null;
    await load();
    NW.toast('Deleted ' + a.name);
  }));

  // ---- upload dialog (registers the asset's metadata) ----
  var modal = $('upload-modal'), upForm = $('upload-form');
  function closeModal() { modal.hidden = true; upForm.reset(); }
  $('open-upload-btn').addEventListener('click', function () { modal.hidden = false; $('up-name').focus(); });
  $('close-upload-btn').addEventListener('click', closeModal);
  $('cancel-upload-btn').addEventListener('click', closeModal);
  modal.addEventListener('click', function (e) { if (e.target === modal) closeModal(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !modal.hidden) closeModal(); });

  upForm.addEventListener('submit', NW.guard(upForm.querySelector('[type="submit"]'), async function () {
    var res = await NW.api('/media', { method: 'POST', body: { name: $('up-name').value, format: $('up-format').value, dims: $('up-dims').value, alt: $('up-alt').value } });
    closeModal();
    searchEl.value = '';
    typeEl.value = 'all';
    await load(res.item.id);
    NW.toast('Added ' + res.item.name);
  }));

  try { await load(); } catch (e) { NW.fail(e); }
})();
