const request = require('supertest');
const app = require('../src/app');
const db = require('./db');

beforeAll(db.connect);
afterEach(db.clear);
afterAll(db.close);

const PASSWORD = 'correct-horse-battery';
let n = 0;

async function signup(overrides = {}) {
  n += 1;
  const body = { name: 'Test User', org: `Org ${n}`, email: `user${n}@example.com`, password: PASSWORD, ...overrides };
  const res = await request(app).post('/api/auth/register').send(body);
  expect(res.status).toBe(201);
  const token = res.body.token;
  const as = (method, url) => request(app)[method](url).set('Authorization', `Bearer ${token}`);
  return { token, email: body.email, as, user: res.body.user };
}

describe('auth', () => {
  test('register creates a workspace with a primary locale and agents; /me returns it', async () => {
    const a = await signup({ name: 'Clara Lindholm' });
    const me = await a.as('get', '/api/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.user.initials).toBe('CL');
    expect(me.body.user.role).toBe('Admin');
    expect(me.body.user.passwordHash).toBeUndefined();
    expect((await a.as('get', '/api/locales')).body.items[0]).toMatchObject({ code: 'en-US', primary: true, coverage: 100 });
    expect((await a.as('get', '/api/agents')).body.agents).toHaveLength(4);
  });

  test('rejects weak passwords, duplicate emails and bad logins with clear messages', async () => {
    expect((await request(app).post('/api/auth/register').send({ name: 'A', org: 'O', email: 'a@example.com', password: 'short' })).body.error.message).toMatch(/at least 10/);
    const a = await signup();
    const dup = await request(app).post('/api/auth/register').send({ name: 'A', org: 'O', email: a.email, password: PASSWORD });
    expect(dup.status).toBe(409);
    const wrong = await request(app).post('/api/auth/login').send({ email: a.email, password: 'nope-nope-nope' });
    const unknown = await request(app).post('/api/auth/login').send({ email: 'ghost@example.com', password: 'nope-nope-nope' });
    expect(wrong.status).toBe(401);
    expect(wrong.body).toEqual(unknown.body);
  });

  test('login works and protected routes require a token', async () => {
    const a = await signup();
    const login = await request(app).post('/api/auth/login').send({ email: a.email, password: PASSWORD, remember: true });
    expect(login.status).toBe(200);
    expect((await request(app).get('/api/pages')).status).toBe(401);
    expect((await request(app).get('/api/pages').set('Authorization', 'Bearer junk')).status).toBe(401);
  });

  test('forgot password never reveals whether an account exists', async () => {
    const a = await signup();
    const known = await request(app).post('/api/auth/forgot').send({ email: a.email });
    const unknown = await request(app).post('/api/auth/forgot').send({ email: 'ghost@example.com' });
    expect(known.body).toEqual(unknown.body);
  });
});

describe('pages', () => {
  test('create, edit, publish, list and delete', async () => {
    const a = await signup();
    const created = await a.as('post', '/api/pages').send({ title: 'Hello', locale: 'en-US', slug: '/hello', body: 'Body text' });
    expect(created.status).toBe(201);
    const id = created.body.page.id;
    expect(created.body.page.status).toBe('Draft');

    const published = await a.as('patch', `/api/pages/${id}`).send({ status: 'Published', title: 'Hello world' });
    expect(published.body.page.status).toBe('Published');
    expect(published.body.page.publishedAt).toBeDefined();

    const list = await a.as('get', '/api/pages?status=Published&q=world');
    expect(list.body.total).toBe(1);
    expect(list.body.items[0].body).toBeUndefined(); // list stays light
    expect((await a.as('get', `/api/pages/${id}`)).body.page.body).toBe('Body text');

    expect((await a.as('delete', `/api/pages/${id}`)).status).toBe(204);
    expect((await a.as('get', `/api/pages/${id}`)).status).toBe(404);
  });

  test('validates slug, locale and uniqueness', async () => {
    const a = await signup();
    const base = { title: 'T', locale: 'en-US' };
    expect((await a.as('post', '/api/pages').send({ ...base, slug: 'no-slash' })).status).toBe(400);
    expect((await a.as('post', '/api/pages').send({ ...base, slug: '/api/evil' })).body.error.message).toMatch(/reserved/);
    expect((await a.as('post', '/api/pages').send({ ...base, slug: '/studio' })).status).toBe(400);
    expect((await a.as('post', '/api/pages').send({ ...base, slug: '/a//b' })).status).toBe(400);
    expect((await a.as('post', '/api/pages').send({ ...base, locale: 'xx-XX', slug: '/ok' })).status).toBe(400);
    expect((await a.as('post', '/api/pages').send({ ...base, slug: '/dup' })).status).toBe(201);
    const dup = await a.as('post', '/api/pages').send({ ...base, slug: '/dup' });
    expect(dup.status).toBe(409);
  });

  test('stores hostile content as plain data and returns it unchanged', async () => {
    const a = await signup();
    const evil = '<img src=x onerror=alert(1)>';
    const res = await a.as('post', '/api/pages').send({ title: evil, locale: 'en-US', slug: '/xss', body: evil });
    expect(res.body.page.title).toBe(evil); // escaping happens at render time in the browser code
  });

  test('NoSQL operator injection in query params is rejected', async () => {
    const a = await signup();
    expect((await a.as('get', '/api/pages?q[$ne]=x')).status).toBe(400);
  });
});

describe('workspace isolation (IDOR)', () => {
  test('another workspace gets 404 on every resource and never sees the data', async () => {
    const owner = await signup();
    const other = await signup();

    const page = (await owner.as('post', '/api/pages').send({ title: 'Private', locale: 'en-US', slug: '/private' })).body.page;
    const media = (await owner.as('post', '/api/media').send({ name: 'a.svg', format: 'SVG' })).body.item;
    const redirect = (await owner.as('post', '/api/redirects').send({ from: '/a', to: '/b' })).body.item;
    const agent = (await owner.as('get', '/api/agents')).body.agents[0];
    const locale = (await owner.as('get', '/api/locales')).body.items[0];

    const attempts = [
      other.as('get', `/api/pages/${page.id}`),
      other.as('patch', `/api/pages/${page.id}`).send({ title: 'pwn' }),
      other.as('delete', `/api/pages/${page.id}`),
      other.as('patch', `/api/media/${media.id}`).send({ alt: 'pwn' }),
      other.as('delete', `/api/media/${media.id}`),
      other.as('patch', `/api/redirects/${redirect.id}`).send({ active: false }),
      other.as('delete', `/api/redirects/${redirect.id}`),
      other.as('post', `/api/agents/${agent.id}/run`),
      other.as('patch', `/api/agents/${agent.id}`).send({ active: false }),
      other.as('patch', `/api/locales/${locale.id}`).send({ active: false }),
    ];
    for (const res of await Promise.all(attempts)) expect([403, 404]).toContain(res.status);

    expect((await other.as('get', '/api/pages')).body.total).toBe(0);
    expect((await other.as('get', '/api/media')).body.items).toHaveLength(0);
    expect((await other.as('get', '/api/redirects')).body.items).toHaveLength(0);
    expect((await owner.as('get', `/api/pages/${page.id}`)).body.page.title).toBe('Private');
  });
});

describe('media and redirects', () => {
  test('media CRUD and filters', async () => {
    const a = await signup();
    await a.as('post', '/api/media').send({ name: 'cover.webp', format: 'WEBP', alt: 'A cover' });
    await a.as('post', '/api/media').send({ name: 'logo.svg', format: 'SVG' });
    expect((await a.as('post', '/api/media').send({ name: 'x.exe', format: 'EXE' })).status).toBe(400);
    expect((await a.as('get', '/api/media?format=SVG')).body.items).toHaveLength(1);
    expect((await a.as('get', '/api/media?q=cover')).body.items).toHaveLength(1);
    const id = (await a.as('get', '/api/media?q=logo')).body.items[0].id;
    expect((await a.as('patch', `/api/media/${id}`).send({ alt: 'Logo' })).body.item.alt).toBe('Logo');
  });

  test('redirect rules: internal only, no reserved paths, no loops, no duplicates', async () => {
    const a = await signup();
    const post = (b) => a.as('post', '/api/redirects').send(b);
    expect((await post({ from: '/a', to: 'https://evil.example' })).status).toBe(400);
    expect((await post({ from: '/a', to: '//evil.example' })).status).toBe(400);
    expect((await post({ from: '/api/x', to: '/b' })).status).toBe(400);
    expect((await post({ from: '/a', to: '/studio' })).status).toBe(400);
    expect((await post({ from: '/a', to: '/a' })).status).toBe(400);
    expect((await post({ from: '/a', to: '/b' })).status).toBe(201);
    expect((await post({ from: '/b', to: '/c' })).status).toBe(201);
    expect((await post({ from: '/c', to: '/a' })).body.error.message).toMatch(/loop/);
    expect((await post({ from: '/a', to: '/z' })).status).toBe(409);
  });

  test('public redirect lookup counts hits', async () => {
    const a = await signup();
    await a.as('post', '/api/redirects').send({ from: '/old', to: '/new', code: '308' });
    const ws = (await a.as('get', '/api/auth/me')).body.workspace.id;
    const hit = await request(app).get(`/api/public/redirect/${ws}`).query({ path: '/old' });
    expect(hit.body).toEqual({ to: '/new', code: 308 });
    expect((await request(app).get(`/api/public/redirect/${ws}`).query({ path: '/nope' })).status).toBe(404);
    expect((await a.as('get', '/api/redirects')).body.items[0].hits).toBe(1);
  });
});

describe('forms inbox', () => {
  test('public submission lands in the inbox; honeypot is ignored; replies and archive work', async () => {
    const a = await signup();
    const ws = (await a.as('get', '/api/auth/me')).body.workspace.id;
    const sub = { sender: 'Ada', email: 'ada@example.com', subject: 'Hi', body: 'Hello there' };

    expect((await request(app).post(`/api/public/forms/${ws}`).send(sub)).status).toBe(201);
    expect((await request(app).post(`/api/public/forms/${ws}`).send({ ...sub, website: 'http://spam' })).status).toBe(202);
    expect((await request(app).post(`/api/public/forms/${ws}`).send({ ...sub, email: 'bad' })).status).toBe(400);
    expect((await request(app).post('/api/public/forms/000000000000000000000000').send(sub)).status).toBe(404);

    const list = await a.as('get', '/api/submissions?tab=unread');
    expect(list.body.items).toHaveLength(1);
    const id = list.body.items[0].id;

    const reply = await a.as('post', `/api/submissions/${id}/reply`).send({ text: 'Thanks!' });
    expect(reply.body.item.unread).toBe(false);
    expect(reply.body.item.replies[0].text).toBe('Thanks!');
    expect((await a.as('post', `/api/submissions/${id}/reply`).send({ text: '  ' })).status).toBe(400);

    await a.as('patch', `/api/submissions/${id}`).send({ archived: true });
    expect((await a.as('get', '/api/submissions?tab=all')).body.items).toHaveLength(0);
    expect((await a.as('get', '/api/submissions?tab=archived')).body.items).toHaveLength(1);
  });
});

describe('languages, seo, agents, dashboard', () => {
  test('locale lifecycle and coverage', async () => {
    const a = await signup();
    const add = await a.as('post', '/api/locales').send({ code: 'de-DE', name: 'Deutsch', fallback: 'en-US' });
    expect(add.status).toBe(201);
    expect((await a.as('post', '/api/locales').send({ code: 'de-DE', name: 'Dup' })).status).toBe(409);
    expect((await a.as('post', '/api/locales').send({ code: 'bad code', name: 'x' })).status).toBe(400);
    expect((await a.as('post', '/api/locales').send({ code: 'fr-FR', name: 'x', fallback: 'zz-ZZ' })).status).toBe(400);

    await a.as('post', '/api/pages').send({ title: 'A', locale: 'en-US', slug: '/a' });
    await a.as('post', '/api/pages').send({ title: 'B', locale: 'en-US', slug: '/b' });
    await a.as('post', '/api/pages').send({ title: 'A de', locale: 'de-DE', slug: '/de/a' });
    await a.as('patch', `/api/locales/${add.body.item.id}`).send({ active: true });

    const items = (await a.as('get', '/api/locales')).body.items;
    expect(items.find((l) => l.code === 'de-DE')).toMatchObject({ coverage: 50, missing: 1, active: true });
    const primary = items.find((l) => l.primary);
    expect((await a.as('patch', `/api/locales/${primary.id}`).send({ active: false })).status).toBe(400);
    expect((await a.as('delete', `/api/locales/${add.body.item.id}`)).status).toBe(409); // still has pages
  });

  test('seo audit scores pages and agents log real results', async () => {
    const a = await signup();
    await a.as('post', '/api/pages').send({ title: 'No desc', locale: 'en-US', slug: '/one' });
    const two = (await a.as('post', '/api/pages').send({ title: 'Has desc', locale: 'en-US', slug: '/two' })).body.page;
    await a.as('patch', `/api/pages/${two.id}`).send({ seoDescription: 'A proper description.' });

    const seo = (await a.as('get', '/api/seo')).body;
    expect(seo).toMatchObject({ total: 2, healthy: 1, score: 50 });
    expect(seo.issues.missingDescription).toBe(1);

    const agents = (await a.as('get', '/api/agents')).body.agents;
    const seoAgent = agents.find((x) => x.kind === 'seo');
    const run = await a.as('post', `/api/agents/${seoAgent.id}/run`);
    expect(run.body.run.summary).toMatch(/Audited 2 pages: 1 missing description/);
    expect((await a.as('post', '/api/seo/audit')).body.score).toBe(50);
    expect((await a.as('get', '/api/agents')).body.runs.length).toBe(2);
    expect((await a.as('patch', `/api/agents/${seoAgent.id}`).send({ active: false })).body.agent.active).toBe(false);
  });

  test('dashboard aggregates real numbers', async () => {
    const a = await signup();
    const p = (await a.as('post', '/api/pages').send({ title: 'A', locale: 'en-US', slug: '/a', status: 'Published' })).body.page;
    await a.as('post', '/api/redirects').send({ from: '/x', to: '/a' });
    const ws = (await a.as('get', '/api/auth/me')).body.workspace.id;
    await request(app).post(`/api/public/forms/${ws}`).send({ sender: 'Z', email: 'z@example.com', subject: 'S', body: 'B' });
    const d = (await a.as('get', '/api/dashboard')).body;
    expect(d).toMatchObject({ publishedPages: 1, publishedThisWeek: 1, unreadForms: 1, unreadToday: 1, activeRedirects: 1, seoScore: 0 });
    expect(p.id).toBeDefined();
  });
});

describe('settings, roles, invites and API tokens', () => {
  test('admin updates workspace; invite flow adds an Editor who cannot manage settings', async () => {
    const admin = await signup();
    expect((await admin.as('patch', '/api/settings/workspace').send({ name: 'Northwind Press', domain: 'northwind.press' })).body.workspace.name).toBe('Northwind Press');
    expect((await admin.as('patch', '/api/settings/workspace').send({ domain: 'not a domain!' })).status).toBe(400);

    const inv = await admin.as('post', '/api/settings/team/invites').send({ email: 'Editor@Example.com', role: 'Editor' });
    expect(inv.status).toBe(201);
    const token = new URL(inv.body.link, 'http://x').searchParams.get('invite');

    const wrongEmail = await request(app).post('/api/auth/register').send({ name: 'E', email: 'someone-else@example.com', password: PASSWORD, invite: token });
    expect(wrongEmail.status).toBe(400);
    const join = await request(app).post('/api/auth/register').send({ name: 'Ed Itor', email: 'editor@example.com', password: PASSWORD, invite: token });
    expect(join.status).toBe(201);
    expect(join.body.user.role).toBe('Editor');
    expect((await request(app).post('/api/auth/register').send({ name: 'E', email: 'e2@example.com', password: PASSWORD, invite: token })).status).toBe(400); // single use

    const team = (await admin.as('get', '/api/settings/team')).body;
    expect(team.members.map((m) => m.email)).toContain('editor@example.com');

    const editor = (m, u) => request(app)[m](u).set('Authorization', `Bearer ${join.body.token}`);
    expect((await editor('post', '/api/settings/keys').send({ name: 'x' })).status).toBe(403);
    expect((await editor('patch', '/api/settings/workspace').send({ name: 'x' })).status).toBe(403);
    expect((await editor('post', '/api/locales').send({ code: 'fr-FR', name: 'x' })).status).toBe(403);
    expect((await editor('post', '/api/pages').send({ title: 'T', locale: 'en-US', slug: '/t' })).status).toBe(201); // editors can write content
  });

  test('API token is shown once, stored hashed, revocable, and unlocks the public content API', async () => {
    const a = await signup();
    await a.as('post', '/api/pages').send({ title: 'Live', locale: 'en-US', slug: '/live', status: 'Published' });
    await a.as('post', '/api/pages').send({ title: 'Hidden', locale: 'en-US', slug: '/hidden' });

    const key = await a.as('post', '/api/settings/keys').send({ name: 'Prod' });
    expect(key.body.secret).toMatch(/^nw_live_[0-9a-f]{48}$/);
    const listed = (await a.as('get', '/api/settings/keys')).body.items[0];
    expect(JSON.stringify(listed)).not.toContain(key.body.secret);

    const content = await request(app).get('/api/public/pages').set('Authorization', `Bearer ${key.body.secret}`);
    expect(content.body.items.map((p) => p.title)).toEqual(['Live']); // drafts never leak
    expect((await request(app).get('/api/public/pages')).status).toBe(401);
    expect((await request(app).get('/api/public/pages').set('Authorization', 'Bearer nw_live_bogus')).status).toBe(401);

    expect((await a.as('delete', `/api/settings/keys/${listed.id}`)).status).toBe(204);
    expect((await request(app).get('/api/public/pages').set('Authorization', `Bearer ${key.body.secret}`)).status).toBe(401);
  });
});
