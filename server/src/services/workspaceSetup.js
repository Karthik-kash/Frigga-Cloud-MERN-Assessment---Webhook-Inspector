const Locale = require('../models/Locale');
const Agent = require('../models/Agent');

const DEFAULT_AGENTS = [
  { kind: 'translation', name: 'Translation Sync Agent', trigger: 'On demand', description: 'Counts published pages that have no counterpart in each active locale.' },
  { kind: 'seo', name: 'SEO & Link Auditor', trigger: 'On demand', description: 'Checks meta titles and descriptions across all pages.' },
  { kind: 'alt-text', name: 'Alt-Text Accessibility Agent', trigger: 'On demand', description: 'Finds media assets that have no alt text.' },
  { kind: 'form-triage', name: 'Form Triage Classifier', trigger: 'On demand', description: 'Summarises unread form submissions and press inquiries.', active: false },
];

async function seedWorkspaceDefaults(workspace) {
  await Locale.create({ workspace, code: 'en-US', name: 'English (United States)', active: true, primary: true });
  await Agent.insertMany(DEFAULT_AGENTS.map((a) => ({ ...a, workspace })));
}

module.exports = { seedWorkspaceDefaults };
