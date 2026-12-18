(async function () {
  'use strict';
  var $ = NW.$, esc = NW.esc;
  await NW.start();

  var agents = [], runs = [];
  var muted = 'text-light-text-muted dark:text-dark-text-muted';

  function renderAgents() {
    $('agents-grid').innerHTML = agents.map(function (a) {
      return '<article class="bg-light-surface dark:bg-dark-surface border border-light-border dark:border-dark-border rounded-lg p-xl flex flex-col justify-between gap-lg">' +
        '<div class="flex flex-col gap-xs">' +
        '<div class="flex items-center justify-between gap-sm"><h2 class="font-h2 text-h2">' + esc(a.name) + '</h2>' + NW.pill(a.active, 'Active', 'Paused') + '</div>' +
        '<span class="font-code text-code ' + muted + '">Trigger: ' + esc(a.trigger) + '</span>' +
        '<p class="font-body text-body ' + muted + ' mt-xs">' + esc(a.description) + '</p></div>' +
        '<footer class="pt-md border-t border-light-border dark:border-dark-border flex items-center justify-between gap-sm">' +
        '<button type="button" data-tog="' + esc(a.id) + '" class="h-[36px] px-md rounded-md border border-light-border dark:border-dark-border font-small text-small hover:bg-light-surface-raised dark:hover:bg-dark-surface-raised">' + (a.active ? 'Pause' : 'Enable') + '</button>' +
        '<button type="button" data-run="' + esc(a.id) + '" class="h-[36px] px-lg rounded-md bg-light-accent dark:bg-dark-accent text-light-accent-contrast dark:text-dark-accent-contrast font-medium text-body hover:bg-light-accent-hover dark:hover:bg-dark-accent-hover">Run now</button>' +
        '</footer></article>';
    }).join('');
  }

  function renderRuns() {
    $('logs-tbody').innerHTML = runs.length ? runs.map(function (r) {
      var time = new Date(r.createdAt).toTimeString().slice(0, 8);
      return '<tr class="h-[48px] hover:bg-light-surface-raised dark:hover:bg-dark-surface-raised">' +
        '<td class="px-lg font-code text-code tabular-nums ' + muted + '" title="' + esc(new Date(r.createdAt).toLocaleDateString()) + '">' + time + '</td>' +
        '<td class="px-lg font-body text-body font-medium">' + esc(r.agentName) + '</td>' +
        '<td class="px-lg font-body text-body ' + muted + '">' + esc(r.summary) + '</td>' +
        '<td class="px-lg font-code text-code tabular-nums ' + muted + '">' + (r.durationMs / 1000).toFixed(1) + 's</td></tr>';
    }).join('') : '<tr><td colspan="4" class="px-lg py-xl text-center font-small text-small ' + muted + '">No runs yet. Press "Run now" on an agent.</td></tr>';
  }

  async function load() {
    var res = await NW.api('/agents');
    agents = res.agents;
    runs = res.runs;
    renderAgents();
    renderRuns();
  }

  $('agents-grid').addEventListener('click', async function (e) {
    var tog = e.target.closest('[data-tog]'), run = e.target.closest('[data-run]');
    var btn = tog || run;
    if (!btn) return;
    var agent = agents.find(function (a) { return a.id === btn.getAttribute(tog ? 'data-tog' : 'data-run'); });
    btn.disabled = true;
    try {
      if (tog) {
        var res = await NW.api('/agents/' + agent.id, { method: 'PATCH', body: { active: !agent.active } });
        NW.toast(agent.name + (res.agent.active ? ' enabled' : ' paused'));
      } else {
        var out = await NW.api('/agents/' + agent.id + '/run', { method: 'POST' });
        NW.toast(agent.name + ': ' + out.run.summary);
      }
      await load();
    } catch (err) { NW.fail(err); btn.disabled = false; }
  });

  try { await load(); } catch (e) { NW.fail(e); }
})();
