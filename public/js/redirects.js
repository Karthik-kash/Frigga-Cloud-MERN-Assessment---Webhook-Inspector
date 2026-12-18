(async function () {
  'use strict';
  var $ = NW.$, esc = NW.esc;
  await NW.start();

  var rules = [];
  var tbody = $('rd-tbody');
  var BTN = 'h-[28px] px-sm rounded-sm border border-light-border dark:border-dark-border font-small text-small';
  var DEL = 'h-[28px] px-sm rounded-sm border border-light-danger dark:border-dark-danger text-light-danger dark:text-dark-danger font-small text-small';
  var muted = 'text-light-text-muted dark:text-dark-text-muted';

  function render() {
    if (!rules.length) {
      tbody.innerHTML = '<tr><td colspan="6" class="px-lg py-xl text-center font-small text-small ' + muted + '">No redirect rules yet. Add one above.</td></tr>';
      return;
    }
    tbody.innerHTML = rules.map(function (r) {
      return '<tr class="h-[48px] hover:bg-light-surface-raised dark:hover:bg-dark-surface-raised">' +
        '<td class="px-lg font-code text-code">' + esc(r.from) + '</td>' +
        '<td class="px-lg font-code text-code ' + muted + '">' + esc(r.to) + '</td>' +
        '<td class="px-lg font-code text-code">' + esc(r.code) + '</td>' +
        '<td class="px-lg font-code text-code tabular-nums ' + muted + '">' + r.hits.toLocaleString() + '</td>' +
        '<td class="px-lg">' + NW.pill(r.active, 'Active', 'Paused') + '</td>' +
        '<td class="px-lg text-right"><div class="inline-flex items-center gap-xs">' +
        '<button type="button" data-tog="' + esc(r.id) + '" class="' + BTN + '">' + (r.active ? 'Pause' : 'Enable') + '</button>' +
        '<button type="button" data-del="' + esc(r.id) + '" class="' + DEL + '">Delete</button></div></td></tr>';
    }).join('');
  }

  async function load() {
    rules = (await NW.api('/redirects', { params: { q: $('rd-search').value.trim() } })).items;
    render();
  }

  tbody.addEventListener('click', async function (e) {
    var tog = e.target.closest('[data-tog]'), del = e.target.closest('[data-del]');
    var btn = tog || del;
    if (!btn) return;
    var rule = rules.find(function (r) { return r.id === btn.getAttribute(tog ? 'data-tog' : 'data-del'); });
    if (!rule) return;
    btn.disabled = true;
    try {
      if (tog) {
        var res = await NW.api('/redirects/' + rule.id, { method: 'PATCH', body: { active: !rule.active } });
        NW.toast('Redirect ' + rule.from + (res.item.active ? ' enabled' : ' paused'));
      } else {
        if (!window.confirm('Delete the redirect from ' + rule.from + '?')) { btn.disabled = false; return; }
        await NW.api('/redirects/' + rule.id, { method: 'DELETE' });
        NW.toast('Redirect rule removed');
      }
      await load();
    } catch (err) { NW.fail(err); btn.disabled = false; }
  });

  $('rd-search').addEventListener('input', NW.debounce(function () { load().catch(NW.fail); }, 250));

  var form = $('redirect-form');
  form.addEventListener('submit', NW.guard(form.querySelector('[type="submit"]'), async function () {
    var body = { from: $('rd-from').value.trim(), to: $('rd-to').value.trim(), code: $('rd-code').value };
    await NW.api('/redirects', { method: 'POST', body: body });
    $('rd-from').value = '';
    $('rd-to').value = '';
    $('rd-search').value = '';
    await load();
    NW.toast('Added ' + body.code + ' redirect ' + body.from + ' → ' + body.to);
  }));

  try { await load(); } catch (e) { NW.fail(e); }
})();
