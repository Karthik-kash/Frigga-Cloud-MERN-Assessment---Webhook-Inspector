(async function () {
  'use strict';
  var $ = NW.$, esc = NW.esc;
  await NW.start();

  var messages = [], tab = 'all', selectedId = null;
  var listEl = $('inbox-list');
  var TAB_ON = 'inbox-tab pb-xs border-b-2 font-body text-body border-light-accent dark:border-dark-accent font-medium text-light-text dark:text-dark-text';
  var TAB_OFF = 'inbox-tab pb-xs border-b-2 font-body text-body border-transparent text-light-text-muted dark:text-dark-text-muted';

  function current() { return messages.find(function (m) { return m.id === selectedId; }); }

  function renderDetail() {
    var m = current();
    var controls = ['toggle-read-btn', 'archive-btn', 'reply-text'];
    controls.forEach(function (id) { $(id).disabled = !m; });
    $('reply-form').querySelector('[type="submit"]').disabled = !m;
    if (!m) {
      $('msg-form-tag').textContent = '';
      $('msg-subject').textContent = 'No submission selected';
      $('msg-meta').textContent = '';
      $('msg-body').textContent = '';
      return;
    }
    $('msg-form-tag').textContent = m.form;
    $('msg-subject').textContent = m.subject;
    $('msg-meta').textContent = m.email + ' · ' + NW.ago(m.createdAt) + (m.locale ? ' · ' + m.locale : '') + ' · from ' + m.sender;
    $('toggle-read-btn').textContent = m.unread ? 'Mark read' : 'Mark unread';
    $('archive-btn').textContent = m.archived ? 'Restore' : 'Archive';

    // Submissions come from the public internet. Build the DOM with textContent so nothing is ever parsed as HTML.
    var host = $('msg-body');
    host.textContent = '';
    m.body.split(/\n\n+/).forEach(function (para) {
      var p = document.createElement('p');
      p.className = 'mb-md';
      p.textContent = para;
      host.appendChild(p);
    });
    (m.replies || []).forEach(function (r) {
      var box = document.createElement('div');
      box.className = 'mt-lg pl-md border-l-2 border-light-accent dark:border-dark-accent';
      var who = document.createElement('p');
      who.className = 'font-small text-small text-light-text-muted dark:text-dark-text-muted';
      who.textContent = 'Reply from ' + r.by + ' · ' + NW.ago(r.at);
      var txt = document.createElement('p');
      txt.textContent = r.text;
      box.appendChild(who);
      box.appendChild(txt);
      host.appendChild(box);
    });
  }

  function renderList() {
    if (!messages.length) {
      listEl.innerHTML = '<li class="p-xl text-center font-small text-small text-light-text-muted dark:text-dark-text-muted">No submissions match this filter.</li>';
      return;
    }
    listEl.innerHTML = messages.map(function (m) {
      var sel = m.id === selectedId ? 'bg-light-surface-raised dark:bg-dark-surface-raised border-l-2 border-light-accent dark:border-dark-accent' : 'hover:bg-light-surface-raised/60 dark:hover:bg-dark-surface-raised/60';
      var muted = 'text-light-text-muted dark:text-dark-text-muted';
      return '<li><button type="button" data-id="' + esc(m.id) + '" class="w-full p-lg text-left flex flex-col gap-xs ' + sel + '">' +
        '<div class="flex items-center justify-between gap-sm"><span class="font-body text-body font-medium">' + esc(m.sender) + '</span><span class="font-code text-code ' + muted + '">' + NW.ago(m.createdAt) + '</span></div>' +
        '<span class="font-small text-small text-light-text dark:text-dark-text truncate">' + esc(m.subject) + '</span>' +
        '<div class="flex items-center gap-sm"><span class="font-label text-label uppercase ' + muted + '">' + esc(m.form) + '</span>' +
        (m.unread ? '<span class="inline-flex px-sm py-xs rounded-sm font-small text-small bg-light-accent/15 dark:bg-dark-accent/15 text-light-accent dark:text-dark-accent-hover">Unread</span>' : '') +
        '</div></button></li>';
    }).join('');
  }

  async function load(keepId) {
    var res = await NW.api('/submissions', { params: { tab: tab, q: $('inbox-search').value.trim() } });
    messages = res.items;
    var want = keepId || selectedId;
    selectedId = messages.some(function (m) { return m.id === want; }) ? want : (messages[0] ? messages[0].id : null);
    renderList();
    renderDetail();
  }

  listEl.addEventListener('click', function (e) {
    var b = e.target.closest('button[data-id]');
    if (!b) return;
    selectedId = b.getAttribute('data-id');
    renderList();
    renderDetail();
  });

  var tabs = document.querySelectorAll('.inbox-tab, [data-tab]');
  tabs.forEach(function (t) {
    t.addEventListener('click', function () {
      tab = t.getAttribute('data-tab');
      tabs.forEach(function (x) { x.className = x === t ? TAB_ON : TAB_OFF; });
      selectedId = null;
      load().catch(NW.fail);
    });
  });

  $('inbox-search').addEventListener('input', NW.debounce(function () { load().catch(NW.fail); }, 250));

  var readBtn = $('toggle-read-btn');
  readBtn.addEventListener('click', NW.guard(readBtn, async function () {
    var m = current();
    if (!m) return;
    var res = await NW.api('/submissions/' + m.id, { method: 'PATCH', body: { unread: !m.unread } });
    await load(m.id);
    NW.toast(res.item.unread ? 'Marked as unread' : 'Marked as read');
  }));

  var archBtn = $('archive-btn');
  archBtn.addEventListener('click', NW.guard(archBtn, async function () {
    var m = current();
    if (!m) return;
    var res = await NW.api('/submissions/' + m.id, { method: 'PATCH', body: { archived: !m.archived } });
    selectedId = null;
    await load();
    NW.toast(res.item.archived ? 'Archived submission' : 'Restored to inbox');
  }));

  var replyForm = $('reply-form');
  replyForm.addEventListener('submit', NW.guard(replyForm.querySelector('[type="submit"]'), async function () {
    var m = current();
    if (!m) return;
    await NW.api('/submissions/' + m.id + '/reply', { method: 'POST', body: { text: $('reply-text').value } });
    $('reply-text').value = '';
    await load(m.id);
    NW.toast('Reply saved. Email delivery is not configured, so ' + m.email + ' was not emailed.');
  }));

  try { await load(); } catch (e) { NW.fail(e); }
})();
