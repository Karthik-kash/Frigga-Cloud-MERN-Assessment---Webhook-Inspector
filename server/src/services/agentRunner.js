const Media = require('../models/Media');
const Submission = require('../models/Submission');
const AgentRun = require('../models/AgentRun');
const { auditPages } = require('./seo');
const { localeCoverage } = require('./locales');

// Agents here run real checks against workspace data and log the result.
// They are report-only: they never modify content, and they do not call an LLM.
async function runAgent(agent) {
  const started = Date.now();
  const ws = agent.workspace;
  let summary;

  if (agent.kind === 'seo') {
    const a = await auditPages(ws);
    const length = a.issues.titleTooLong + a.issues.descriptionTooLong;
    summary = `Audited ${a.total} pages: ${a.issues.missingDescription} missing description, ${length} over length`;
  } else if (agent.kind === 'translation') {
    const targets = (await localeCoverage(ws)).filter((l) => !l.primary && l.active);
    const pending = targets.reduce((n, l) => n + l.missing, 0);
    summary = `${pending} translations pending across ${targets.length} active locales`;
  } else if (agent.kind === 'alt-text') {
    const n = await Media.countDocuments({ workspace: ws, alt: '' });
    summary = `${n} assets are missing alt text`;
  } else {
    const open = { workspace: ws, unread: true, archived: false };
    const [unread, press] = await Promise.all([Submission.countDocuments(open), Submission.countDocuments({ ...open, form: 'PRESS KIT' })]);
    summary = `${unread} unread submissions, ${press} press inquiries`;
  }

  return AgentRun.create({ workspace: ws, agent: agent._id, agentName: agent.name, summary, durationMs: Date.now() - started });
}

module.exports = { runAgent };
