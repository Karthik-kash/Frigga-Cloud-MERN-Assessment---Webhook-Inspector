#!/usr/bin/env python3
"""
Turns the Stitch exports into the pages served by the app.
  python3 tools/prepare-frontend.py <folder with the Stitch .html files>
What it does (markup stays Stitch's, only the wiring changes):
  - removes the Tailwind CDN, the inline Tailwind config and every inline script (strict CSP, no inline JS)
  - links the built stylesheet and the shared/page scripts instead
  - rewrites ../folder/Page.html links to flat /page.html URLs
  - restores min-h-screen / pt-[12vh] that Stitch had pinned to pixel values
  - removes hard-coded demo data and false claims, and adds ids the scripts bind to
"""
import re, sys, pathlib

SRC = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else '.')
OUT = pathlib.Path(__file__).resolve().parent.parent / 'public'

PAGES = {  # stitch file -> (served name, script)
    'login.html': 'login', 'register.html': 'register', 'dashboard.html': 'dashboard',
    'pages_split_editor.html': 'pages', 'media.html': 'media', 'forms_inbox.html': 'forms-inbox',
    'redirects.html': 'redirects', 'seo.html': 'seo', 'languages.html': 'languages',
    'agents.html': 'agents', 'settings.html': 'settings',
}
LINKS = {
    '../login/Login.html': '/login.html', '../register/Register.html': '/register.html',
    '../dashboard/Dashboard.html': '/dashboard.html', '../pages/Pages.html': '/pages.html',
    '../media/Media.html': '/media.html', '../forms-inbox/FormsInbox.html': '/forms-inbox.html',
    '../redirects/Redirects.html': '/redirects.html', '../seo/SEO.html': '/seo.html',
    '../languages/Languages.html': '/languages.html', '../agents/Agents.html': '/agents.html',
    '../settings/Settings.html': '/settings.html',
}

def sub1(html, old, new, label):
    if old not in html:
        raise SystemExit(f'  ! expected text not found ({label}): {old[:60]!r}')
    return html.replace(old, new, 1)

def add_id(html, text, ident, tag='span'):
    """Gives the element whose entire text is `text` an id."""
    pat = re.compile(r'<(%s)(\s[^>]*)?>(\s*)%s(\s*)</\1>' % (tag, re.escape(text)))
    m = pat.search(html)
    if not m:
        raise SystemExit(f'  ! cannot add id {ident} (text {text!r} not found)')
    attrs = m.group(2) or ''
    new = f'<{m.group(1)} id="{ident}"{attrs}>{m.group(3)}{text}{m.group(4)}</{m.group(1)}>'
    return html[:m.start()] + new + html[m.end():]

def balanced_div_end(html, start):
    """Index just after the </div> that closes the <div> starting at `start`."""
    depth, i = 0, start
    for m in re.finditer(r'<div\b|</div>', html[start:]):
        depth += 1 if m.group(0).startswith('<div') else -1
        if depth == 0:
            return start + m.end()
    raise SystemExit('unbalanced div')

def process(src_name, slug):
    h = (SRC / src_name).read_text()

    # 1. scripts: drop CDN + every inline script, and the inline <style> (moved to tools/input.css)
    h = re.sub(r'<style[^>]*>.*?</style>\s*', '', h, flags=re.S)
    h = re.sub(r'<script src="https://cdn\.tailwindcss\.com[^"]*"></script>\s*', '', h)
    h = re.sub(r'<script(?![^>]*\ssrc=)[^>]*>.*?</script>\s*', '', h, flags=re.S)
    h = sub1(h, '</head>', '  <link rel="stylesheet" href="/css/app.css">\n  <script src="/js/theme-init.js"></script>\n</head>', 'head')
    page_js = f'/js/{slug}.js'
    h = sub1(h, '</body>', f'  <script src="/js/core.js"></script>\n  <script src="{page_js}"></script>\n</body>', 'body')

    # 2. links
    for old, new in LINKS.items():
        h = h.replace(f'href="{old}"', f'href="{new}"')

    # 3. restore the responsive values Stitch pinned to pixels
    def restore(m):
        tag = m.group(0)
        a, b = re.search(r'data-stitch-vh="([^"]+)===([^"]+)"', tag).groups()
        tag = re.sub(r'\s*data-stitch-vh="[^"]*"', '', tag)
        return tag.replace(a, b)
    h = re.sub(r'<[^>]*data-stitch-vh="[^"]*"[^>]*>', restore, h)

    # 4. shared sidebar bindings (every app page except login/register)
    if 'id="app-sidebar"' in h:
        h = add_id(h, 'CL', 'nw-user-initials')
        h = add_id(h, 'Clara Lindholm', 'nw-user-name')
        h = add_id(h, 'Editor-in-Chief', 'nw-user-title')
        h = re.sub(r'<a href="/login\.html" aria-label="Sign out"', '<a id="nw-logout" href="/login.html" aria-label="Sign out"', h)
        assert 'id="nw-logout"' in h, 'logout link'

    # 5. per-page edits
    if slug == 'login':
        h = re.sub(r'(id="login-email"[^>]*?)\svalue="[^"]*"', r'\1', h)
        h = re.sub(r'(id="login-password"[^>]*?)\svalue="[^"]*"', r'\1', h)
        h = h.replace('NORTHWIND STUDIO v4.2', 'NORTHWIND STUDIO').replace('TLS 1.3 · SSO READY', 'WORKSPACE ACCESS')
    if slug == 'register':
        h = re.sub(r'(id="reg-terms"[^>]*?)\schecked', r'\1', h)  # consent must be an explicit action
    if slug == 'dashboard':
        h = add_id(h, 'PRODUCTION WORKSPACE · NORTHWIND.PRESS', 'nw-ws-label')
        h = add_id(h, '142', 'm-published', 'p')
        h = add_id(h, '+6 published this week', 'm-published-sub', 'p')
        h = add_id(h, '4 locales', 'm-pending-badge')
        h = add_id(h, '18', 'm-pending', 'p')
        h = add_id(h, 'de-DE and ja-JP queued', 'm-pending-sub', 'p')
        h = add_id(h, '9', 'm-forms', 'p')
        h = add_id(h, '2 press inquiries today', 'm-forms-sub', 'p')
        h = add_id(h, '94/100', 'm-seo-badge')
        h = add_id(h, '64', 'm-redirects', 'p')
        # locale coverage + agent activity become containers filled from the API
        a = h.index('LOCALE COVERAGE'); s = h.index('<div class="flex flex-col gap-md">', a)
        e = balanced_div_end(h, s)
        h = h[:s] + '<div id="dash-locales" class="flex flex-col gap-md"></div>' + h[e:]
        a = h.index('AGENT ACTIVITY'); s = h.index('<ul', a); e = h.index('</ul>', s) + 5
        ul_open = re.match(r'<ul[^>]*>', h[s:]).group(0)
        h = h[:s] + ul_open.replace('<ul', '<ul id="dash-agents"') + '</ul>' + h[e:]
    if slug == 'pages':
        a = h.index('id="page-selector"'); s = h.index('>', a) + 1; e = h.index('</select>', s)
        h = h[:s] + h[e:]
        a = h.index('id="ed-locale"'); s = h.index('>', a) + 1; e = h.index('</select>', s)
        h = h[:s] + h[e:]
        h = add_id(h, 'REV 14 · AUTO-SYNC', 'ed-rev')
    if slug == 'seo':
        h = add_id(h, '1 Missing description', 'seo-issues')
        h = add_id(h, 'Sitemap valid', 'seo-sitemap')
    if slug == 'languages':
        a = h.index('id="loc-fallback"'); s = h.index('>', a) + 1; e = h.index('</select>', s)
        h = h[:s] + h[e:]
    if slug == 'settings':
        h = re.sub(r'(id="set-name"[^>]*?)\svalue="[^"]*"', r'\1', h)
        h = re.sub(r'(id="set-domain"[^>]*?)\svalue="[^"]*"', r'\1', h)
        h = h.replace('Changes propagate to edge nodes within 15 seconds.', 'Changes apply to this workspace immediately.')
        end = h.index('</form>', h.index('id="general-form"')) + 7
        block = ('\n<div class="pt-md border-t border-light-border dark:border-dark-border flex flex-col gap-xs">'
                 '<span class="font-label text-label uppercase text-light-text-muted dark:text-dark-text-muted">PUBLIC FORM ENDPOINT</span>'
                 '<code id="set-form-endpoint" class="font-code text-code break-all select-all"></code>'
                 '<span class="font-small text-small text-light-text-muted dark:text-dark-text-muted">POST JSON {sender, email, subject, body, form} from your website to submit into the Forms inbox.</span></div>')
        h = h[:end] + block + h[end:]

    (OUT / f'{slug}.html').write_text(h)
    print(f'  {src_name:26} -> public/{slug}.html')

OUT.mkdir(exist_ok=True)
for src, slug in PAGES.items():
    process(src, slug)
