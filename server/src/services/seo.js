const Page = require('../models/Page');

const MAX_TITLE = 60;
const MAX_DESC = 160;

function evaluate(page) {
  const title = page.seoTitle || page.title;
  const description = page.seoDescription || '';
  const problems = [];
  if (!description) problems.push('missing-description');
  else if (description.length > MAX_DESC) problems.push('description-too-long');
  if (title.length > MAX_TITLE) problems.push('title-too-long');
  return { title, description, problems, healthy: problems.length === 0 };
}

async function auditPages(workspace) {
  const pages = await Page.find({ workspace }).select('-body').sort({ updatedAt: -1 });
  const items = pages.map((p) => {
    const e = evaluate(p);
    return { id: p.id, slug: p.slug, locale: p.locale, status: p.status, robots: p.robots, ...e };
  });
  const count = (key) => items.filter((i) => i.problems.includes(key)).length;
  const healthy = items.filter((i) => i.healthy).length;
  return {
    total: items.length,
    healthy,
    score: items.length ? Math.round((healthy / items.length) * 100) : 100,
    issues: {
      missingDescription: count('missing-description'),
      descriptionTooLong: count('description-too-long'),
      titleTooLong: count('title-too-long'),
    },
    published: items.filter((i) => i.status === 'Published' && !i.robots.startsWith('noindex')).length,
    items,
  };
}

module.exports = { auditPages, MAX_TITLE, MAX_DESC };
