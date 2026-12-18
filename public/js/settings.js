(async function () {
  'use strict';
  var $ = NW.$, esc = NW.esc;
  var me = await NW.start();
  var isAdmin = me.user.role === 'Admin';
  var muted = 'text-light-text-muted dark:text-dark-text-muted';

  // ---- workspace ----
  var generalForm = $('general-form');
  $('set-name').value = me.workspace.name;
  $('set-domain').value = me.workspace.domain || '';
  $('set-form-endpoint').textContent = window.location.origin + '/api/public/forms/' + me.workspace.id;

  generalForm.addEventListener('submit', NW.guard(generalForm.querySelector('[type="submit"]'), async function () {
    var res = await NW.api('/settings/workspace', { method: 'PATCH', body: { name: $('set-name').value, domain: $('set-domain').value } });
    me.workspace = res.workspace;
    NW.toast('Saved workspace "' + res.workspace.name + '"');
  }));

  // ---- team ----
  async function loadTeam() {
    var t = await NW.api('/settings/team');
    $('team-list').innerHTML = t.members.map(function (m) {
      return '<li class="py-sm flex items-center justify-between gap-sm"><span class="font-body text-body">' + esc(m.email) + '</span><span class="font-code text-code ' + muted + '">' + esc(m.role) + '</span></li>';
    }).concat(t.invites.map(function (i) {
      return '<li class="py-sm flex items-center justify-between gap-sm"><span class="font-body text-body ' + muted + '">' + esc(i.email) + '</span><span class="font-code text-code ' + muted + '">' + esc(i.role) + ' · pending</span></li>';
    })).join('');
  }

  var inviteForm = $('invite-form');
  inviteForm.addEventListener('submit', NW.guard(inviteForm.querySelector('[type="submit"]'), async function () {
    var email = $('invite-email').value.trim();
    var res = await NW.api('/settings/team/invites', { method: 'POST', body: { email: email, role: 'Editor' } });
    $('invite-email').value = '';
    await NW.copy(window.location.origin + res.link);
    await loadTeam();
    NW.toast('Invite link for ' + email + ' copied. Send it to them; it works once and expires in 7 days.');
  }));

  // ---- API tokens ----
  async function loadKeys() {
    var res = await NW.api('/settings/keys');
    $('keys-list').innerHTML = res.items.length ? res.items.map(function (k) {
      return '<li class="py-sm flex items-center justify-between gap-sm"><div><p class="font-body text-body font-medium">' + esc(k.name) + '</p><span class="font-code text-code ' + muted + '">' + esc(k.token) + '</span></div>' +
        '<button type="button" data-rev="' + esc(k.id) + '"' + (isAdmin ? '' : ' disabled') + ' class="h-[28px] px-sm rounded-sm border border-light-danger dark:border-dark-danger text-light-danger dark:text-dark-danger font-small text-small">Revoke</button></li>';
    }).join('') : '<li class="py-sm font-small text-small ' + muted + '">No API tokens yet.</li>';
  }

  $('keys-list').addEventListener('click', async function (e) {
    var btn = e.target.closest('[data-rev]');
    if (!btn || !window.confirm('Revoke this token? Anything using it will stop working.')) return;
    btn.disabled = true;
    try {
      await NW.api('/settings/keys/' + btn.getAttribute('data-rev'), { method: 'DELETE' });
      await loadKeys();
      NW.toast('API token revoked');
    } catch (err) { NW.fail(err); btn.disabled = false; }
  });

  var genBtn = $('gen-key-btn');
  genBtn.addEventListener('click', NW.guard(genBtn, async function () {
    var name = window.prompt('Name for this token', 'Editorial CLI Token');
    if (!name || !name.trim()) return;
    var res = await NW.api('/settings/keys', { method: 'POST', body: { name: name.trim() } });
    await loadKeys();
    await NW.copy(res.secret); // shown once: the server only keeps a hash
    NW.toast('Token created and copied. It cannot be shown again. Use it as: Authorization: Bearer <token>');
  }));

  // ---- cache ----
  var purgeBtn = $('purge-btn');
  purgeBtn.addEventListener('click', NW.guard(purgeBtn, async function () {
    var res = await NW.api('/settings/purge-cache', { method: 'POST' });
    NW.toast('Purge requested at ' + new Date(res.requestedAt).toLocaleTimeString() + '. No CDN is connected to this workspace yet, so nothing was cleared.');
  }));

  // ---- permissions: only Admins change workspace-level settings ----
  if (!isAdmin) {
    [generalForm, inviteForm].forEach(function (f) { f.querySelectorAll('input, button').forEach(function (el) { el.disabled = true; }); });
    genBtn.disabled = true;
    purgeBtn.disabled = true;
    NW.toast('Your role (' + me.user.role + ') can view settings. Ask an Admin to change them.');
  }

  try { await Promise.all([loadTeam(), loadKeys()]); } catch (e) { NW.fail(e); }
})();
