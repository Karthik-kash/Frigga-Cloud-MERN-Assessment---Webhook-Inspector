# Northwind Studio

A multilingual content studio. The screens come from Google Stitch exports; this project connects them to a real backend (Node, Express, MongoDB) so every button saves to a database.

## What is connected

| Screen | What it does against the API |
|---|---|
| Login / Register | JWT sessions, bcrypt, "keep me signed in", invite links |
| Dashboard | Live counts, recent pages with publish toggle, locale coverage, agent activity |
| Pages (split editor) | Create, edit, save draft, publish, delete, live preview, unsaved changes guard |
| Media | List, search, filter, edit alt text, add and delete asset records |
| Forms inbox | Public form endpoint, unread/archived tabs, search, replies |
| Redirects | Rules with validation (internal only, no loops, no reserved paths), public lookup that counts hits |
| SEO | Real audit of titles and descriptions, per-page metadata, health score |
| Languages | Add locales, publish/disable, coverage computed from pages |
| Agents | Run real checks and keep a run log, pause/enable |
| Settings | Workspace name and domain, team invites, API tokens, role permissions |

The command palette (Ctrl or Cmd + K) navigates and searches pages through the API.

## Run it

Requirements: Node 18+, MongoDB running locally or an Atlas URI.

```bash
npm install                      # builds tooling for the stylesheet
npm --prefix server install
cp server/.env.example server/.env   # set MONGODB_URI and JWT_SECRET (32+ chars)

npm run build:css                # compiles Tailwind into public/css/app.css (already included)
npm run seed                     # optional demo data
npm run dev                      # http://localhost:3000
```

Demo sign-in after seeding: `clara@northwind.studio` / `northwind-demo-2026` (Admin). Also `soren@northwind.studio` (Editor) and `yuki@northwind.studio` (Developer), same password. The seed refuses to run when `NODE_ENV=production`.

Or register a new workspace on `/register.html`. A new workspace starts empty with an `en-US` primary locale and four agents.

## Tests

```bash
npm test      # 18 API integration tests (Jest + Supertest)
```

The tests use `mongodb-memory-server`. To use an existing MongoDB instead, set `TEST_MONGO_URI`.

## How it fits together

```
public/            Stitch markup (served as is), css/app.css (built), js/ (one script per page)
server/src/
  config/          env validation (fails fast), mongoose serialization
  models/          Workspace, User, Invite, Page, Media, Submission, Redirect, Locale, Agent, AgentRun, ApiKey
  middleware/      auth (JWT), requireRole, validate (zod), limiters, errorHandler
  routes/          one file per resource
  services/        seo audit, locale coverage, agent runner, workspace defaults
  scripts/seed.js
tools/prepare-frontend.py   regenerates public/*.html from new Stitch exports
tailwind.config.js          extracted from the Stitch export
```

Every data model has a `workspace` field and every query filters by `req.user.workspace`. That is what keeps one customer's data invisible to another (tested in "workspace isolation").

## Security decisions

- **Strict CSP, no inline scripts.** The Stitch pages shipped inline scripts and the Tailwind CDN. Both were removed, so `script-src` is `'self'` only.
- **Output escaping.** Page titles, form submissions and filenames are untrusted. Templates pass values through `NW.esc()`, and the inbox and preview build DOM nodes with `textContent`. The browser test submits `<img onerror>` payloads through the public form and the editor and checks nothing executes.
- **Tenant isolation** on every route, with 404 (not 403) for other workspaces' ids.
- **Roles.** Admins manage settings, locales, tokens and invites. Editors and Developers can work with content.
- **Passwords** are hashed with bcrypt (cost 12). Login takes the same time and gives the same message for unknown emails and wrong passwords.
- **JWT** is pinned to HS256 and verified against the database user on every request.
- **API tokens** are shown once and stored as SHA-256 hashes.
- **Input validation** with zod on every body and query. Objects where strings are expected are rejected, which blocks NoSQL operator injection.
- **Public endpoints** (form submit, redirect lookup, content API) are rate limited. The form endpoint has a honeypot field.

## Public endpoints

| Endpoint | Purpose |
|---|---|
| `POST /api/public/forms/:workspaceId` | Website contact forms. JSON: `sender, email, subject, body, form?, locale?` (the exact URL is shown in Settings) |
| `GET /api/public/redirect/:workspaceId?path=/old` | Returns `{to, code}` for an active rule and counts a hit |
| `GET /api/public/pages` | Published pages. Header: `Authorization: Bearer <API token>` |

## Known limitations

- **Media is a metadata registry.** You can add, edit and delete records, but files are not uploaded or stored. Adding file storage (disk or S3) is the next step.
- **No email.** Replies are saved on the submission, invite links are copied for you to send, and password recovery responds generically but sends nothing. Plug in an email provider to finish these.
- **No CDN.** "Purge edge cache" tells you so and clears nothing.
- **Agents are report-only.** They run real checks (SEO audit, translation gaps, missing alt text, unread forms) and log the result. They never edit content and do not call an LLM.
- **Locale coverage is an approximation:** pages in a locale compared with pages in the primary locale. Pages are not linked as translations of each other.
- **Session token lives in browser storage** (`localStorage` when "keep me signed in" is on, `sessionStorage` otherwise). That is why the CSP and escaping above matter.
- Fonts and icons load from Google Fonts. Offline, icons show as text.
- Rate limiting uses in-memory counters, so limits are per server process.

## Updating the design

When you export new screens from Stitch, run `python3 tools/prepare-frontend.py <folder>` to rebuild `public/*.html`, then `npm run build:css`. The page scripts in `public/js/` bind to element ids, so keep those ids when you restyle.
