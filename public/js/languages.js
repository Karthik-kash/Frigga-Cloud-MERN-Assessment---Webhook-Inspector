(async function () {
  'use strict';
  var $ = NW.$, esc = NW.esc;
  var me = await NW.start();

  var locales = [];
  var isAdmin = me.user.role === 'Admin';
  var tbody = $('loc-tbody'), form = $('locale-form'), submit = form.querySelector('[type="submit"]');
  var muted = 'text-light-text-muted dark:text-dark-text-muted';
  var BTN = 'h-[28px] px-sm rounded-sm border border-light-border dark:border-dark-border font-small text-small';

  function render() {
    tbody.innerHTML = locales.map(function (l) {
      var action = l.primary
        ? '<span class="font-small text-small ' + muted + '">Default</span>'
        : (isAdmin ? '<button type="button" data-tog="' + esc(l.id) + '" class="' + BTN + '">' + (l.active ? 'Disable' : 'Publish') + '</button>' : '<span class="font-small text-small ' + muted + '">Admin only</span>');
      return '<tr class="h-[48px] hover:bg-light-surface-raised dark:hover:bg-dark-surface-raised">' +
        '<td class="px-lg font-code text-code font-medium">' + esc(l.code) + (l.primary ? ' <span class="text-light-accent dark:text-dark-accent">(Primary)</span>' : '') + '</td>' +
        '<td class="px-lg font-body text-body">' + esc(l.name) + '</td>' +
        '<td class="px-lg font-code text-code tabular-nums ' + muted + '">' + l.coverage + '%</td>' +
        '<td class="px-lg">' + NW.pill(l.active, 'Published', 'Draft') + '</td>' +
        '<td class="px-lg text-right">' + action + '</td></tr>';
    }).join('');
    $('loc-fallback').innerHTML = locales.map(function (l) { return '<option value="' + esc(l.code) + '">' + esc(l.code) + '</option>'; }).join('');
  }

  async function load() {
    locales = (await NW.api('/locales')).items;
    render();
  }

  if (!isAdmin) {
    form.querySelectorAll('input, select, button').forEach(function (el) { el.disabled = true; });
    $('loc-code').placeholder = 'Admins only';
  }

  tbody.addEventListener('click', async function (e) {
    var btn = e.target.closest('[data-tog]');
    if (!btn) return;
    var l = locales.find(function (x) { return x.id === btn.getAttribute('data-tog'); });
    btn.disabled = true;
    try {
      var res = await NW.api('/locales/' + l.id, { method: 'PATCH', body: { active: !l.active } });
      await load();
      NW.toast(l.code + (res.item.active ? ' published' : ' set to Draft'));
    } catch (err) { NW.fail(err); btn.disabled = false; }
  });

  form.addEventListener('submit', NW.guard(submit, async function () {
    var body = { code: $('loc-code').value.trim(), name: $('loc-name').value.trim(), fallback: $('loc-fallback').value };
    await NW.api('/locales', { method: 'POST', body: body });
    $('loc-code').value = '';
    $('loc-name').value = '';
    await load();
    NW.toast('Added locale ' + body.code + ' as a draft');
  }));

  try { await load(); } catch (e) { NW.fail(e); }
})();
