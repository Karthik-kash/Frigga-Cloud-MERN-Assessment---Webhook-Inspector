// Creates a demo workspace with sample content. Never runs in production.
require('../src/config/mongoose');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const env = require('../src/config/env');
const Workspace = require('../src/models/Workspace');
const User = require('../src/models/User');
const Page = require('../src/models/Page');
const Media = require('../src/models/Media');
const Submission = require('../src/models/Submission');
const Redirect = require('../src/models/Redirect');
const Locale = require('../src/models/Locale');
const Agent = require('../src/models/Agent');
const AgentRun = require('../src/models/AgentRun');
const { seedWorkspaceDefaults } = require('../src/services/workspaceSetup');

(async () => {
  if (env.nodeEnv === 'production') throw new Error('Refusing to seed demo data in production');
  await mongoose.connect(env.mongoUri);

  if (await User.exists({ email: 'clara@northwind.studio' })) {
    console.log('Demo data already exists (clara@northwind.studio). Nothing to do.');
    return;
  }

  const password = process.env.SEED_PASSWORD || 'northwind-demo-2026';
  const passwordHash = await bcrypt.hash(password, 12);
  const ws = await Workspace.create({ name: 'Northwind Press', domain: 'northwind.press' });
  const workspace = ws._id;
  await seedWorkspaceDefaults(workspace);

  await User.insertMany([
    { workspace, name: 'Clara Lindholm', email: 'clara@northwind.studio', passwordHash, role: 'Admin', title: 'Editor-in-Chief' },
    { workspace, name: 'Soren Holm', email: 'soren@northwind.studio', passwordHash, role: 'Editor', title: 'Editor' },
    { workspace, name: 'Yuki Tanaka', email: 'yuki@northwind.studio', passwordHash, role: 'Developer', title: 'Developer' },
  ]);

  await Locale.insertMany([
    { workspace, code: 'de-DE', name: 'Deutsch (Deutschland)', fallback: 'en-US', active: true },
    { workspace, code: 'fr-FR', name: 'Français (France)', fallback: 'en-US', active: true },
    { workspace, code: 'ja-JP', name: '日本語 (日本)', fallback: 'en-US', active: true },
    { workspace, code: 'sv-SE', name: 'Svenska (Sverige)', fallback: 'en-US', active: false },
  ]);

  const now = Date.now();
  const page = (o) => ({ workspace, robots: 'index, follow', ...o, publishedAt: o.status === 'Published' ? new Date(now - (o.ageH || 5) * 3600e3) : undefined });
  await Page.insertMany([
    page({ title: 'Winter Dispatch 2026', locale: 'en-US', slug: '/journal/winter-dispatch', tag: 'JOURNAL', status: 'Published', seoTitle: 'Winter Dispatch 2026 — Northwind', seoDescription: 'Notes from our Stockholm and Kyoto studios on calm typography and multilingual workflows.', summary: 'Notes from our Stockholm and Kyoto studios on calm typography, multilingual workflows, and resilient web publishing.', body: 'Good editorial tooling should feel invisible.\n\nWhen writers and translators work across four languages simultaneously, every unnecessary modal or decorative flourish slows down the craft.\n\nThis quarter we rebuilt our publishing pipeline around deterministic slugs, strict contrast tokens, and instant side-by-side previews.' }),
    page({ title: 'Nordic Design Manifesto', locale: 'en-US', slug: '/essays/nordic-manifesto', tag: 'ESSAY', status: 'Draft', seoTitle: 'Nordic Design Manifesto — Northwind', summary: 'Why restraint, hairline borders, and tabular numerals outlast visual trends.', body: 'Clarity is not the absence of detail; it is the organization of density.\n\nBy reserving accent color strictly for interactive state and selection, editors can scan 48-pixel table rows for hours without visual fatigue.' }),
    page({ title: 'Studio Colophon', locale: 'en-US', slug: '/about/colophon', tag: 'COLOPHON', status: 'Published', ageH: 72, seoTitle: 'Studio Colophon — Northwind', seoDescription: 'Typefaces, grid proportions, and infrastructure behind Northwind Press.', summary: 'Typefaces, grid proportions, and infrastructure behind Northwind Press.', body: 'Set in Space Grotesk and IBM Plex Mono on a 4px baseline grid.\n\nAll content is delivered statically and routed through edge redirects in four languages.' }),
    page({ title: 'Press Kit & Brand Assets', locale: 'en-US', slug: '/press', tag: 'PRESS', status: 'Published', ageH: 48, seoDescription: 'Logos, typefaces and approved photography for press use.', summary: 'Logos, typefaces and approved photography for press use.', body: 'Download the full press kit from the Media library.' }),
    page({ title: 'Studio Colophon', locale: 'de-DE', slug: '/de-de/about/colophon', tag: 'COLOPHON', status: 'Published', ageH: 30, seoDescription: 'Schriften, Raster und Infrastruktur hinter Northwind Press.', summary: 'Schriften, Raster und Infrastruktur hinter Northwind Press.', body: 'Gesetzt in Space Grotesk und IBM Plex Mono auf einem 4px-Grundraster.' }),
    page({ title: 'Presse-Kit & Markenmaterial', locale: 'fr-FR', slug: '/fr-fr/press', tag: 'PRESS', status: 'Published', ageH: 20, seoDescription: 'Logos, typographies et photographies approuvées.', summary: 'Logos, typographies et photographies approuvées.', body: 'Téléchargez le kit presse complet depuis la médiathèque.' }),
    page({ title: 'Northwind v4 Architecture', locale: 'ja-JP', slug: '/ja-jp/docs/architecture', tag: 'DOCS', status: 'Draft', summary: 'Northwind v4 のアーキテクチャ概要。', body: 'ドラフト' }),
  ]);

  await Media.insertMany([
    { workspace, name: 'winter-dispatch-cover.webp', format: 'WEBP', dims: '1920 × 1080', size: '248 KB', alt: 'Minimalist wooden desk overlooking snow-covered pines' },
    { workspace, name: 'northwind-monogram.svg', format: 'SVG', dims: '128 × 128', size: '4 KB', alt: 'Northwind Studio geometric monogram' },
    { workspace, name: 'press-kit-2026.pdf', format: 'PDF', dims: '12 pages', size: '1.8 MB', alt: 'Northwind 2026 editorial press specification' },
    { workspace, name: 'kyoto-studio-interior.webp', format: 'WEBP', dims: '1600 × 1066', size: '312 KB', alt: '' },
  ]);

  await Submission.insertMany([
    { workspace, form: 'PRESS KIT', sender: 'Henrik Ekström', email: 'henrik@monocle-nordic.se', locale: 'sv-SE', subject: 'Interview request for Winter Dispatch', body: 'Hello Clara,\n\nWe are preparing our January print issue on Nordic digital typography and would love to feature Northwind Studio. Are you available for a 20-minute call next Tuesday?', createdAt: new Date(now - 14 * 60e3) },
    { workspace, form: 'ENTERPRISE', sender: 'Miriam Weber', email: 'm.weber@verlag-nord.de', locale: 'de-DE', subject: 'Multi-brand SSO provisioning', body: 'We manage four regional publications and need SAML SSO plus role-scoped locale permissions for 35 editors.', createdAt: new Date(now - 2 * 3600e3) },
    { workspace, form: 'CONTACT', sender: 'Kenji Sato', email: 'kenji@koto-design.jp', locale: 'ja-JP', subject: 'Translation glossary webhook', body: 'Could you share the JSON schema for your translation sync webhook? We want to connect our internal terminology checker.', unread: false, createdAt: new Date(now - 26 * 3600e3) },
  ]);

  await Redirect.insertMany([
    { workspace, from: '/blog/2025-wrap', to: '/journal/winter-dispatch', code: '301', hits: 1420 },
    { workspace, from: '/press-kit', to: '/press', code: '301', hits: 892 },
    { workspace, from: '/de/uber-uns', to: '/de-de/about/colophon', code: '302', hits: 314 },
    { workspace, from: '/v3/docs', to: '/ja-jp/docs/architecture', code: '301', hits: 64, active: false },
  ]);

  const agents = await Agent.find({ workspace });
  await AgentRun.insertMany(agents.slice(0, 3).map((a, i) => ({ workspace, agent: a._id, agentName: a.name, summary: 'Seeded example run', durationMs: 900 + i * 700, createdAt: new Date(now - (i + 1) * 3600e3) })));

  console.log(`Seeded demo workspace.\n  Sign in: clara@northwind.studio / ${password}  (Admin)\n  Also: soren@northwind.studio (Editor), yuki@northwind.studio (Developer), same password.`);
})()
  .catch((e) => { console.error(e.message); process.exitCode = 1; })
  .finally(() => mongoose.disconnect());
