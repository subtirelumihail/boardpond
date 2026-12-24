#!/usr/bin/env node
/**
 * Builds boardpond.com into site/dist: plain HTML, one stylesheet, one small script.
 *
 *   node site/build.mjs            # then open site/dist/index.html, or:
 *   npx serve site/dist
 *
 * The version shown on the site comes from apps/web/package.json, so a release
 * only needs the site to be rebuilt (the Pages workflow does that on each release).
 */
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const DIST = join(HERE, 'dist');
const ORIGIN = 'https://boardpond.com';
const REPO = 'https://github.com/subtirelumihail/boardpond';
const VERSION = JSON.parse(readFileSync(join(ROOT, 'apps/web/package.json'), 'utf8')).version;
const TODAY = new Date().toISOString().slice(0, 10);
/** Cache-busting: the URL changes whenever the file does. */
const hash = (file) => createHash('sha256').update(readFileSync(join(HERE, 'assets', file))).digest('hex').slice(0, 10);
const CSS_V = hash('site.css');
const JS_V = hash('site.js');
const dl = (file) => `${REPO}/releases/latest/download/${file}`;
const DOWNLOADS = {
  mac: { label: 'Download for Mac', file: 'Boardpond-macOS.dmg', note: 'Apple silicon and Intel · signed and notarized' },
  windows: { label: 'Download for Windows', file: 'Boardpond-Windows-setup.exe', note: 'Windows 10 and 11 · 64-bit', alt: [['.msi installer', 'Boardpond-Windows.msi']] },
  linux: { label: 'Download for Linux', file: 'Boardpond-Linux.AppImage', note: 'x86_64 · AppImage', alt: [['.deb', 'Boardpond-Linux.deb'], ['.rpm', 'Boardpond-Linux.rpm']] },
};

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/* --------------------------------- icons -------------------------------- */

const icon = (path, size = 20) =>
  `<svg class="i" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
const I = {
  arrow: icon('<path d="M5 12h14M13 6l6 6-6 6"/>', 18),
  check: icon('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 18),
  x: icon('<path d="M6 6l12 12M18 6L6 18"/>', 18),
  apple: `<svg class="i" width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M16.37 12.6c-.02-2.2 1.8-3.26 1.88-3.31-1.02-1.5-2.62-1.7-3.19-1.72-1.36-.14-2.65.8-3.34.8-.69 0-1.75-.78-2.88-.76-1.48.02-2.85.86-3.61 2.19-1.54 2.67-.39 6.62 1.11 8.79.73 1.06 1.6 2.25 2.74 2.2 1.1-.04 1.52-.71 2.85-.71 1.33 0 1.7.71 2.87.69 1.18-.02 1.93-1.08 2.66-2.14.84-1.23 1.18-2.42 1.2-2.48-.03-.01-2.3-.88-2.32-3.5zM14.18 6.13c.6-.73 1.01-1.75.9-2.76-.87.03-1.92.58-2.54 1.31-.56.65-1.05 1.68-.92 2.67.97.08 1.96-.49 2.56-1.22z"/></svg>`,
  windows: `<svg class="i" width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3 5.1l7.4-1v7.1H3zm0 13.8l7.4 1v-7H3zm8.3 1.1L21 21.5V12.9h-9.7zm0-15.9v7.2H21V2.5z"/></svg>`,
  linux: icon('<path d="M12 3c-2 0-3 1.7-3 4v2.5c0 1-1.6 2.6-2.5 4.4-.9 1.9-.8 3.6.3 4.4M12 3c2 0 3 1.7 3 4v2.5c0 1 1.6 2.6 2.5 4.4.9 1.9.8 3.6-.3 4.4M8 21c1-.6 2.3-1 4-1s3 .4 4 1"/><circle cx="10.6" cy="7.4" r=".5"/><circle cx="13.4" cy="7.4" r=".5"/>', 18),
  lock: icon('<rect x="4.5" y="10.5" width="15" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 018 0v2.5"/>'),
  bolt: icon('<path d="M13 3L5 13.5h6L10 21l8-10.5h-6z"/>'),
  gift: icon('<rect x="3.5" y="8" width="17" height="4" rx="1"/><path d="M5 12v8h14v-8M12 8v12M12 8S10.5 3.5 8 4.5 9 8 12 8zm0 0s1.5-4.5 4-3.5S15 8 12 8z"/>'),
  board: icon('<rect x="3.5" y="4" width="5" height="16" rx="1.5"/><rect x="9.5" y="4" width="5" height="11" rx="1.5"/><rect x="15.5" y="4" width="5" height="7" rx="1.5"/>'),
  note: icon('<path d="M6 3.5h8.5L19 8v12.5H6z"/><path d="M14 3.5V8h5M9 12.5h7M9 16h5"/>'),
  pen: icon('<path d="M4 20l4-1 11-11-3-3L5 16z"/><path d="M14 7l3 3"/>'),
  search: icon('<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>'),
  layers: icon('<path d="M12 3.5L3 8l9 4.5L21 8z"/><path d="M3 12.5l9 4.5 9-4.5M3 16.5l9 4.5 9-4.5"/>'),
  bot: icon('<rect x="4" y="8" width="16" height="11" rx="3"/><path d="M12 4v4M9 13h.01M15 13h.01M9.5 16h5"/>'),
  plug: icon('<path d="M9 3v5M15 3v5M6.5 8h11v3.5a5.5 5.5 0 01-11 0zM12 17v4"/>'),
  github: `<svg class="i" width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.5a9.5 9.5 0 00-3 18.52c.48.09.65-.2.65-.46v-1.6c-2.64.57-3.2-1.27-3.2-1.27-.43-1.1-1.06-1.4-1.06-1.4-.86-.59.07-.58.07-.58.95.07 1.45.98 1.45.98.85 1.45 2.22 1.03 2.76.79.09-.62.33-1.03.6-1.27-2.1-.24-4.32-1.06-4.32-4.7 0-1.04.37-1.89.98-2.55-.1-.24-.42-1.21.09-2.52 0 0 .8-.26 2.62.97a9.1 9.1 0 014.77 0c1.82-1.23 2.62-.97 2.62-.97.51 1.31.19 2.28.09 2.52.61.66.98 1.51.98 2.55 0 3.65-2.22 4.46-4.34 4.69.34.3.65.88.65 1.78v2.64c0 .26.17.56.66.46A9.5 9.5 0 0012 2.5z"/></svg>`,
  drive: icon('<path d="M8.5 4h7l5.5 9.5-3.5 6H6.5L3 13.5z"/><path d="M8.5 4L14 13.5H3M15.5 4L10 13.5M21 13.5H10l-3.5 6"/>'),
  code: icon('<path d="M8.5 8L4.5 12l4 4M15.5 8l4 4-4 4M13.5 5l-3 14"/>'),
  paper: icon('<path d="M7 3.5h10v17H7z"/><path d="M10 8h4M10 11.5h4M10 15h2"/>'),
};

/* -------------------------------- layout -------------------------------- */

const NAV = [
  ['/#features', 'Features'],
  ['/#why', 'Why Boardpond'],
  ['/#plugins', 'Plugins'],
  ['/compare/', 'Compare'],
  [`${REPO}/releases`, "What's new"],
];

function page({ path, title, description, body, jsonLd = [], ogType = 'website' }) {
  const url = ORIGIN + path;
  const ld = jsonLd.map((d) => `<script type="application/ld+json">${JSON.stringify(d)}</script>`).join('\n');
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${url}">
<meta name="theme-color" content="#4f46e5">
<link rel="icon" href="/assets/logo.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/assets/apple-touch-icon.png">
<meta property="og:type" content="${ogType}">
<meta property="og:site_name" content="Boardpond">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${ORIGIN}/assets/og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${ORIGIN}/assets/og.png">
<link rel="preload" href="/assets/fonts/inter-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/assets/site.css?v=${CSS_V}">
${ld}
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="top">
  <div class="wrap top-in">
    <a class="brand" href="/" aria-label="Boardpond home"><img src="/assets/logo.svg" alt="" width="30" height="30"><span>Boardpond</span></a>
    <nav class="nav" aria-label="Main">${NAV.map(([h, t]) => `<a href="${h}">${t}</a>`).join('')}</nav>
    <div class="top-actions">
      <a class="gh-link" href="${REPO}" aria-label="Boardpond on GitHub">${I.github}<span>GitHub</span></a>
      <a class="btn btn-primary btn-sm" href="/download/">Download</a>
    </div>
  </div>
</header>
<main id="main">
${body}
</main>
<footer class="foot">
  <div class="wrap foot-in">
    <div class="foot-brand">
      <a class="brand" href="/"><img src="/assets/logo.svg" alt="" width="26" height="26"><span>Boardpond</span></a>
      <p>A free, local-first project board with notes, for Mac, Windows and Linux.</p>
      <p class="muted small">Version ${VERSION} · Made by <a href="https://github.com/subtirelumihail">Subtirelu Mihail</a></p>
    </div>
    <div>
      <h2>Product</h2>
      <a href="/download/">Download</a>
      <a href="/#features">Features</a>
      <a href="/#plugins">Plugins</a>
      <a href="${REPO}/releases">Releases and changes</a>
      <a href="${REPO}">Source on GitHub</a>
    </div>
    <div>
      <h2>Compare</h2>
      ${COMPARISONS.map((c) => `<a href="/compare/${c.slug}/">Boardpond vs ${c.name}</a>`).join('\n      ')}
      <a href="/compare/">All comparisons</a>
    </div>
    <div>
      <h2>Legal</h2>
      <a href="/privacy/">Privacy policy</a>
      <a href="/terms/">Terms and conditions</a>
      <button type="button" class="linklike" data-cookie-settings>Cookie settings</button>
      <a href="${REPO}/issues">Contact and support</a>
    </div>
  </div>
  <div class="wrap foot-bottom muted small">© ${new Date().getFullYear()} Subtirelu Mihail. Boardpond is free to use. Other product names belong to their owners and are used here only to compare.</div>
</footer>
<div class="cookie" id="cookie" role="dialog" aria-modal="false" aria-labelledby="cookie-title" hidden>
  <div class="cookie-in">
    <div class="cookie-text">
      <h2 id="cookie-title">Your choice, like your data</h2>
      <p>This site only stores your cookie choice. Optional analytics stay off unless you turn them on. More in the <a href="/privacy/">privacy policy</a>.</p>
      <div class="cookie-prefs" id="cookie-prefs" hidden>
        <label class="pref"><input type="checkbox" checked disabled> <span><b>Necessary</b><br><span class="muted">Remembers this choice. Always on.</span></span></label>
        <label class="pref"><input type="checkbox" id="cookie-analytics"> <span><b>Analytics</b><br><span class="muted">Anonymous visit counts that help improve the site. Nothing is loaded unless you allow it.</span></span></label>
      </div>
    </div>
    <div class="cookie-actions">
      <button type="button" class="btn btn-ghost" data-cookie="reject">Reject optional</button>
      <button type="button" class="btn btn-ghost" data-cookie="customize" id="cookie-customize">Customize</button>
      <button type="button" class="btn btn-ghost" data-cookie="save" id="cookie-save" hidden>Save choices</button>
      <button type="button" class="btn btn-primary" data-cookie="accept">Accept all</button>
    </div>
  </div>
</div>
<script src="/assets/site.js?v=${JS_V}" defer></script>
</body>
</html>
`;
}

const breadcrumbs = (items) => ({
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: items.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: ORIGIN + path })),
});

const SOFTWARE = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'Boardpond',
  applicationCategory: 'BusinessApplication',
  applicationSubCategory: 'Project management',
  operatingSystem: 'macOS, Windows, Linux',
  softwareVersion: VERSION,
  description: 'A free, local-first project board with notes. Kanban board, backlog, epics, notes with drawings, plugins, and a CLI and MCP server for AI agents.',
  url: ORIGIN,
  downloadUrl: `${ORIGIN}/download/`,
  releaseNotes: `${REPO}/releases`,
  image: `${ORIGIN}/assets/og.png`,
  screenshot: `${ORIGIN}/assets/demo/plan.jpg`,
  offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
  author: { '@type': 'Person', name: 'Subtirelu Mihail', url: 'https://github.com/subtirelumihail' },
};

/* -------------------------------- shared --------------------------------- */

const downloadButtons = (size = '') => `
<div class="dl" data-download>
  <a class="btn btn-primary ${size}" href="${dl(DOWNLOADS.mac.file)}" data-os-primary>${I.apple}<span>Download for Mac</span></a>
  <a class="btn btn-ghost ${size}" href="/download/">Windows and Linux</a>
</div>`;

const demoBlock = `
<div class="demo" data-demo>
  <div class="demo-tabs" role="tablist" aria-label="Demos">
    <button role="tab" aria-selected="true" data-src="/assets/demo/plan.mp4" data-poster="/assets/demo/plan.jpg" data-label="Creating a story with ⌘K and dragging cards across the board">${I.board}<span>Plan on the board</span></button>
    <button role="tab" aria-selected="false" data-src="/assets/demo/find.mp4" data-poster="/assets/demo/find.jpg" data-label="Opening a story by its ID and an epic by name from the command palette">${I.search}<span>Find with ⌘K</span></button>
    <button role="tab" aria-selected="false" data-src="/assets/demo/agents.mp4" data-poster="/assets/demo/agents.jpg" data-label="An AI agent moves a story to In Progress, comments, adds sub tasks and finishes it, then its history shows every step">${I.bot}<span>Track your AI agent</span></button>
    <button role="tab" aria-selected="false" data-src="/assets/demo/sketch.mp4" data-poster="/assets/demo/sketch.jpg" data-label="Sketching a quick flow inside a note">${I.pen}<span>Sketch in notes</span></button>
  </div>
  <div class="demo-screen">
    <video data-demo-video muted playsinline autoplay preload="metadata" poster="/assets/demo/plan.jpg" width="1600" height="1000" aria-label="Boardpond demo: creating a story with ⌘K and dragging cards across the board">
      <source src="/assets/demo/plan.mp4" type="video/mp4">
    </video>
    <button class="demo-pause" type="button" data-demo-pause aria-label="Pause">Pause</button>
  </div>
</div>`;

const ctaBand = (title = 'Get organized in a minute.') => `
<section class="band">
  <div class="wrap band-in">
    <h2>${title}</h2>
    <p>Free for everyone. No account, no trial, no credit card.</p>
    ${downloadButtons('btn-lg')}
  </div>
</section>`;

/* --------------------------------- home --------------------------------- */

const FEATURES = [
  [I.board, 'Board, backlog and list', 'Drag cards between columns, rank what comes next in the backlog, or scan everything as a list.'],
  [I.layers, 'Epics with progress', 'Group stories into epics with a deadline and see how far along each one is.'],
  [I.note, 'Notes next to the work', 'A block editor for specs and meeting notes. Link any story with @, export to Markdown or PDF.'],
  [I.pen, 'Draw in your notes', 'Type /drawing to sketch a screen, a flow or a diagram, right where you write.'],
  [I.search, 'Find anything with ⌘K', 'Jump to WEB-12, an epic or a note, run a command, or create a story just by typing its title.'],
  [I.bot, 'See what your AI agent did', 'A built-in CLI and MCP server. Agents move cards, comment on what they did, and every change shows in the story’s history under their name.'],
];

const FAQ = [
  ['Is Boardpond really free?', 'Yes. Every feature is free, there is no paid plan, and you don’t need an account.'],
  ['Where is my data stored?', 'In one file on your computer. Nothing is sent to a server. You can export everything to JSON at any time.'],
  ['Can I use it with a team?', 'Yes, with the free GitHub Sync plugin. Your project lives in a private GitHub repo, and stories become issues your teammates can work on.'],
  ['Which computers does it run on?', 'macOS (Apple silicon and Intel), Windows and Linux. The Mac app is signed and notarized by Apple.'],
  ['How do I get updates?', `Open About in the app and click Check for updates, or watch the <a href="${REPO}/releases">releases page</a>. Every release lists what changed.`],
];

const home = () =>
  page({
    path: '/',
    title: 'Boardpond: free, local-first project board for Mac, Windows and Linux',
    description: 'Plan, track and ship with a free kanban board, backlog, epics and notes that live on your computer. No account. Simpler than Jira. Plugins for GitHub and Google Drive.',
    jsonLd: [
      SOFTWARE,
      { '@context': 'https://schema.org', '@type': 'WebSite', name: 'Boardpond', url: ORIGIN },
      {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: FAQ.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a.replace(/<[^>]+>/g, '') } })),
      },
    ],
    body: `
<section class="hero">
  <div class="wrap hero-copy">
    <h1>Plan it. Track it. Ship it.</h1>
    <p class="lead">Tasks, notes and sketches in one place. On your computer, not someone’s cloud.</p>
    ${downloadButtons('btn-lg')}
  </div>
  <div class="wrap hero-demo">
    ${demoBlock}
  </div>
</section>

<section class="strip" aria-label="Highlights">
  <div class="wrap strip-in">
    <div>${I.lock}<span><b>Your data stays yours</b> One file on your disk. No cloud, no tracking.</span></div>
    <div>${I.bolt}<span><b>Fast</b> Opens instantly and works offline, everywhere.</span></div>
    <div>${I.gift}<span><b>Free</b> Every feature, no seats, no trial.</span></div>
  </div>
</section>

<section class="section" id="why">
  <div class="wrap">
    <div class="section-head">
      <h2>All of the board.<br>None of the Jira.</h2>
      <p class="lead">Most project tools are built for companies of hundreds. Boardpond is built for the people doing the work.</p>
    </div>
    <div class="versus">
      <div class="versus-col them">
        <h3>A typical enterprise tracker</h3>
        <ul>
          <li>${I.x} Sign up, invite, configure, then start</li>
          <li>${I.x} Workflows, schemes and screens to set up</li>
          <li>${I.x} Pay per seat as the team grows</li>
          <li>${I.x} Your work lives on someone else’s server</li>
          <li>${I.x} Slow pages and a dozen fields per ticket</li>
        </ul>
      </div>
      <div class="versus-col us">
        <h3>Boardpond</h3>
        <ul>
          <li>${I.check} Download, open, type your first story</li>
          <li>${I.check} Four column types. Rename them, that’s it</li>
          <li>${I.check} Free for everyone, always</li>
          <li>${I.check} One file on your computer, yours to keep</li>
          <li>${I.check} Instant, offline, and only the fields you use</li>
        </ul>
      </div>
    </div>
    <p class="center"><a class="link-arrow" href="/compare/jira/">See Boardpond vs Jira ${I.arrow}</a></p>
  </div>
</section>

<section class="section alt" id="features">
  <div class="wrap">
    <div class="section-head">
      <h2>Simple on the surface.<br>Powerful when you need it.</h2>
    </div>
    <div class="features">
      ${FEATURES.map(([ic, t, d]) => `<article class="feature">${ic}<h3>${t}</h3><p>${d}</p></article>`).join('\n      ')}
    </div>
    <ul class="more">
      <li>Sub tasks</li><li>Labels and priorities</li><li>Due dates</li><li>Attachments and pasted screenshots</li><li>Filters</li><li>Bulk edit</li><li>Archive and restore</li><li>Light and dark themes</li><li>JSON backup and import</li><li>Keyboard shortcuts</li>
    </ul>
  </div>
</section>

<section class="section" id="plugins">
  <div class="wrap">
    <div class="section-head">
      <h2>Make it do anything.<br>In minutes.</h2>
      <p class="lead">Boardpond is small on purpose. When you need more, a plugin adds it without slowing down everything else.</p>
    </div>
    <div class="split plugins-split">
      <ul class="plugin-points">
        <li>${I.board}<span><b>Add your own pages</b> Reports, dashboards, imports or anything else, right in the sidebar.</span></li>
        <li>${I.bolt}<span><b>Act on stories</b> Put your own actions in a story’s menu and run them on one story or many.</span></li>
        <li>${I.plug}<span><b>Connect any service</b> Sync with the tools you already use, from issue trackers to cloud storage.</span></li>
        <li>${I.code}<span><b>Plain JavaScript</b> One file and a small manifest. Install from a folder or a GitHub repo, no store and no review queue.</span></li>
      </ul>
      <div class="plugin-code">
        <pre class="term" aria-label="A complete Boardpond plugin"><code><span class="muted">// main.ts: a complete plugin</span>
export function activate(ctx) {
  ctx.ui.registerStoryMenuItem({
    id: 'urgent',
    label: 'Mark as urgent',
    run(ids) {
      const { updateStory } = ctx.app.store.getState();
      ids.forEach((id) =&gt; updateStory(id, { priority: 'urgent' }));
      ctx.ui.toast(\`\${ids.length} stories marked urgent\`);
    },
  });
}</code></pre>
        <div class="plugin-links">
          <a class="btn btn-primary" href="https://github.com/subtirelumihail/boardpond-plugin-template">Start from the template ${I.arrow}</a>
          <a class="link-arrow" href="https://github.com/topics/boardpond-plugin">Browse plugins ${I.arrow}</a>
        </div>
      </div>
    </div>
  </div>
</section>

<section class="section alt" id="agents">
  <div class="wrap split">
    <div>
      <h2>Watch your agent work.<br>See what it did.</h2>
      <p class="lead">Boardpond comes with a command line tool and an MCP server. Ask Claude, Cursor or any agent to pick a task, and follow along on the board.</p>
      <ul class="plugin-points">
        <li>${I.board}<span><b>Live on your board</b> The agent moves the card to In Progress, splits it into sub tasks and moves it to Done. You see each step within a second.</span></li>
        <li>${I.note}<span><b>It says what it did</b> Every move comes with a comment: why it moved the card, what changed and how it was checked. Comments are Markdown.</span></li>
        <li>${I.layers}<span><b>A history for every story</b> When it changed, what changed, and who: you, Claude Code, Cursor or another agent.</span></li>
      </ul>
    </div>
    <pre class="term" aria-label="Terminal example"><code><span class="muted">$</span> claude mcp add boardpond -- boardpond mcp
<span class="muted">$</span> boardpond story move WEB-4 done \\
    --comment "Fixed: the form rejects bad emails"
<span class="ok">✓</span> Moved WEB-4 to Done
<span class="muted">$</span> boardpond story history WEB-4
<span class="muted">10:12</span>  Claude Code  status: In Progress → Done
<span class="muted">10:04</span>  Claude Code  status: To Do → In Progress
<span class="muted">09:58</span>  You          created</code></pre>
  </div>
</section>

<section class="section" id="faq">
  <div class="wrap narrow">
    <div class="section-head"><h2>Good to know</h2></div>
    ${FAQ.map(([q, a]) => `<details class="faq"><summary>${q}</summary><p>${a}</p></details>`).join('\n    ')}
  </div>
</section>
${ctaBand()}`,
  });

/* ------------------------------- download -------------------------------- */

const download = () =>
  page({
    path: '/download/',
    title: 'Download Boardpond for Mac, Windows and Linux (free)',
    description: `Download Boardpond ${VERSION}, the free local-first project board. Signed and notarized for macOS (Apple silicon and Intel), plus Windows and Linux installers.`,
    jsonLd: [SOFTWARE, breadcrumbs([['Home', '/'], ['Download', '/download/']])],
    body: `
<section class="section page-head">
  <div class="wrap narrow center">
    <h1>Download Boardpond</h1>
    <p class="lead">Pick your computer. No account needed. Open the app and create your first project.</p>
  </div>
</section>
<section class="section tight">
  <div class="wrap grid3 downloads">
    ${Object.entries(DOWNLOADS)
      .map(
        ([os, d]) => `<article class="card dl-card" data-os="${os}">
      <div class="card-icon">${I[os === "mac" ? "apple" : os]}</div>
      <h2>${{ mac: 'macOS', windows: 'Windows', linux: 'Linux' }[os]}</h2>
      <p class="muted">${d.note}</p>
      <a class="btn btn-primary" href="${dl(d.file)}">${d.label}</a>
      ${d.alt ? `<p class="small">Also: ${d.alt.map(([t, f]) => `<a href="${dl(f)}">${t}</a>`).join(' · ')}</p>` : '<p class="small">&nbsp;</p>'}
    </article>`,
      )
      .join('\n    ')}
  </div>
  <div class="wrap narrow">
    <p class="center muted">Looking for an older version or the full list of changes? See <a href="${REPO}/releases">all releases on GitHub</a>.</p>
    <div class="steps">
      <h2>After you download</h2>
      <ol>
        <li><b>Mac:</b> open the .dmg and drag Boardpond to Applications.</li>
        <li><b>Windows:</b> run the installer. If SmartScreen asks, choose “More info” then “Run anyway”.</li>
        <li><b>Linux:</b> make the AppImage executable (<code>chmod +x</code>) and run it, or install the .deb or .rpm.</li>
      </ol>
    </div>
  </div>
</section>`,
  });

/* ------------------------------ comparisons ------------------------------ */

/** Comparison facts: keep them fair and check them against each product's own site before changing. */
const COMPARISONS = [
  {
    slug: 'jira',
    name: 'Jira',
    title: 'Boardpond vs Jira: a free, simpler Jira alternative',
    description: 'Jira is built for large organizations. Boardpond is a free, local-first kanban board with notes and epics, without the setup, seats or cloud account. See how they compare.',
    intro: 'Jira is the standard for large software organizations, with deep workflow customization, permissions and reporting. If you don’t need all of that, it can feel like a lot of process for moving a card. Boardpond keeps the parts most people use every day and drops the rest.',
    rows: [
      ['Price', 'Free, every feature', 'Free plan for small teams, then paid per user'],
      ['Account', 'None', 'Atlassian account required'],
      ['Where your data lives', 'One file on your computer', 'Atlassian’s cloud (or your own servers on Data Center)'],
      ['Works offline', 'Yes', 'No (cloud)'],
      ['Setup', 'Open the app and add a story', 'Projects, workflows, schemes and permissions'],
      ['Board, backlog, epics', 'Yes', 'Yes'],
      ['Notes and docs', 'Built in, with drawings', 'Separate product (Confluence)'],
      ['Team collaboration', 'Through the GitHub Sync plugin', 'Built in, with roles and permissions'],
      ['Reporting', 'Epic progress', 'Burndown, velocity, dashboards and more'],
      ['AI agents', 'CLI and MCP server built in', 'Through Atlassian’s own AI and integrations'],
    ],
    pickUs: ['You work alone or in a small team', 'You want to start in a minute, not a week', 'You want your data on your own computer', 'You want notes and stories in one place'],
    pickThem: ['You need detailed permissions across many teams', 'You rely on advanced reports like velocity and burndown', 'Your company already standardized on Atlassian'],
  },
  {
    slug: 'openboard',
    name: 'OpenBoard',
    title: 'Boardpond vs OpenBoard: local-first project boards compared',
    description: 'Boardpond and OpenBoard are both free, local-first project managers with a CLI and MCP server for AI agents. Compare platforms, notes, plugins and team options.',
    intro: 'OpenBoard and Boardpond share the same idea: a fast, free project board that keeps your data on your computer and lets AI agents help. They differ in where they run, how they handle notes, and whether you can extend them or share a project with a team.',
    rows: [
      ['Price', 'Free', 'Free (MIT licensed)'],
      ['Account', 'None', 'None'],
      ['Mac', 'Apple silicon and Intel, signed and notarized', 'Apple silicon, macOS 15 or later, not notarized yet'],
      ['Windows and Linux', 'Yes', 'Yes'],
      ['Storage', 'One JSON file, with JSON export and import', 'SQLite with daily backups, JSON export and import'],
      ['Board and list', 'Board, backlog and list', 'Kanban and list'],
      ['Epics', 'Epics with deadlines and progress', 'Modules with progress'],
      ['Notes', 'Block editor with drawings, export to Markdown and PDF', 'Markdown notes with code highlighting'],
      ['Sub tasks and attachments', 'Yes', 'Not mentioned'],
      ['Plugins', 'Yes, with GitHub and Google Drive sync', 'No (change the source instead)'],
      ['Team collaboration', 'Through the GitHub Sync plugin', 'No, single user by design'],
      ['CLI and MCP for AI agents', 'Yes', 'Yes'],
    ],
    pickUs: ['You use an Intel Mac or an older macOS', 'You want drawings, attachments and sub tasks', 'You want to share a project through GitHub', 'You want to extend the app with plugins'],
    pickThem: ['You want an MIT licensed codebase to fork', 'You like per-project color themes and pins', 'You only need a single-user board'],
    note: 'OpenBoard facts are from its website at igorsyrbu.github.io/openboard in December 2026.',
  },
  {
    slug: 'trello',
    name: 'Trello',
    title: 'Boardpond vs Trello: a free, offline Trello alternative',
    description: 'Like Trello, but free, offline and on your computer, with a backlog, epics, story IDs and notes built in. Compare Boardpond and Trello.',
    intro: 'Trello made kanban boards popular, and it’s great for simple lists of cards. Boardpond keeps that drag-and-drop simplicity but adds what software and product work needs: story IDs, a backlog, epics, sub tasks and notes, all stored on your own computer.',
    rows: [
      ['Price', 'Free, every feature', 'Free plan with limits, paid plans for more'],
      ['Account', 'None', 'Atlassian account required'],
      ['Where your data lives', 'One file on your computer', 'Trello’s cloud'],
      ['Works offline', 'Yes', 'Limited'],
      ['Story IDs like WEB-12', 'Yes', 'No'],
      ['Backlog and epics', 'Yes', 'Not built in'],
      ['Notes', 'Built in, with drawings', 'Card descriptions only'],
      ['Team collaboration', 'Through the GitHub Sync plugin', 'Built in'],
      ['CLI and MCP for AI agents', 'Built in', 'Through the Trello API'],
    ],
    pickUs: ['You want IDs, a backlog and epics', 'You want to work offline', 'You don’t want another cloud account'],
    pickThem: ['You share boards with non-technical people every day', 'You rely on Power-Ups and automations', 'You need a mobile app'],
  },
  {
    slug: 'linear',
    name: 'Linear',
    title: 'Boardpond vs Linear: a free, local-first Linear alternative',
    description: 'Love Linear’s speed but don’t need a team workspace? Boardpond is a free, fast project board with a ⌘K command palette that runs on your computer. Compare them.',
    intro: 'Linear set the bar for fast, keyboard-first issue tracking for product teams. Boardpond borrows that spirit, with a ⌘K command palette, short IDs and keyboard shortcuts, for people who want it free, offline and on their own computer.',
    rows: [
      ['Price', 'Free, every feature', 'Free plan with limits, then paid per user'],
      ['Account', 'None', 'Workspace account required'],
      ['Where your data lives', 'One file on your computer', 'Linear’s cloud'],
      ['Works offline', 'Yes', 'Partly, syncs when online'],
      ['Command palette and shortcuts', 'Yes', 'Yes'],
      ['Epics / projects', 'Epics with progress', 'Projects, cycles and roadmaps'],
      ['Notes', 'Built in, with drawings', 'Project documents'],
      ['Team collaboration', 'Through the GitHub Sync plugin', 'Built in'],
      ['Integrations', 'Plugins, CLI and MCP server', 'Many built-in integrations and an API'],
    ],
    pickUs: ['You work solo or in a small team', 'You want your data local and free', 'You want notes and drawings next to your stories'],
    pickThem: ['Your team plans in cycles and roadmaps', 'You need deep integrations like Slack and Figma', 'You want a hosted workspace for many people'],
  },
];

const comparison = (c) =>
  page({
    path: `/compare/${c.slug}/`,
    title: c.title,
    description: c.description,
    ogType: 'article',
    jsonLd: [
      breadcrumbs([['Home', '/'], ['Compare', '/compare/'], [`Boardpond vs ${c.name}`, `/compare/${c.slug}/`]]),
      { '@context': 'https://schema.org', '@type': 'Article', headline: c.title, description: c.description, dateModified: TODAY, author: SOFTWARE.author, publisher: SOFTWARE.author },
    ],
    body: `
<section class="section page-head">
  <div class="wrap narrow">
    <h1>Boardpond vs ${c.name}</h1>
    <p class="lead">${c.intro}</p>
    ${downloadButtons()}
  </div>
</section>
<section class="section tight">
  <div class="wrap narrow">
    <h2>At a glance</h2>
    <div class="table-wrap">
      <table class="compare">
        <thead><tr><th scope="col"></th><th scope="col">Boardpond</th><th scope="col">${c.name}</th></tr></thead>
        <tbody>
          ${c.rows.map(([k, a, b]) => `<tr><th scope="row">${k}</th><td>${a}</td><td>${b}</td></tr>`).join('\n          ')}
        </tbody>
      </table>
    </div>
    ${c.note ? `<p class="muted small">${c.note}</p>` : '<p class="muted small">Based on each product’s public website in December 2026. Plans and features change, so check before you decide.</p>'}
    <div class="pick">
      <div class="card"><h3>Choose Boardpond if</h3><ul>${c.pickUs.map((x) => `<li>${I.check} ${x}</li>`).join('')}</ul></div>
      <div class="card"><h3>Choose ${c.name} if</h3><ul>${c.pickThem.map((x) => `<li>${I.check} ${x}</li>`).join('')}</ul></div>
    </div>
    <h2>Other comparisons</h2>
    <ul class="links">${COMPARISONS.filter((o) => o !== c)
      .map((o) => `<li><a href="/compare/${o.slug}/">Boardpond vs ${o.name}</a></li>`)
      .join('')}</ul>
  </div>
</section>
${ctaBand(`Try Boardpond. It’s free.`)}`,
  });

const compareIndex = () =>
  page({
    path: '/compare/',
    title: 'Boardpond compared: Jira, Trello, Linear and OpenBoard alternatives',
    description: 'How Boardpond, a free local-first project board, compares with Jira, Trello, Linear and OpenBoard. Honest tables and when to pick each one.',
    jsonLd: [breadcrumbs([['Home', '/'], ['Compare', '/compare/']])],
    body: `
<section class="section page-head">
  <div class="wrap narrow center">
    <h1>Boardpond compared</h1>
    <p class="lead">Every tool is good at something. Here’s an honest look at where Boardpond fits.</p>
  </div>
</section>
<section class="section tight">
  <div class="wrap grid2">
    ${COMPARISONS.map((c) => `<a class="card card-link" href="/compare/${c.slug}/"><h2>Boardpond vs ${c.name}</h2><p>${c.description}</p><span class="link-arrow">Read the comparison ${I.arrow}</span></a>`).join('\n    ')}
  </div>
</section>
${ctaBand()}`,
  });

/* --------------------------------- legal --------------------------------- */

const legal = ({ path, title, description, h1, html }) =>
  page({
    path,
    title,
    description,
    jsonLd: [breadcrumbs([['Home', '/'], [h1, path]])],
    body: `
<section class="section page-head">
  <div class="wrap narrow">
    <h1>${h1}</h1>
    <p class="muted">Last updated ${LEGAL_DATE}</p>
  </div>
</section>
<section class="section tight">
  <div class="wrap narrow prose">${html}</div>
</section>`,
  });

const LEGAL_DATE = 'December 22, 2026';

const privacy = () =>
  legal({
    path: '/privacy/',
    title: 'Privacy policy · Boardpond',
    description: 'Boardpond keeps your data on your computer. Read what the app and this website collect (almost nothing) and the choices you have.',
    h1: 'Privacy policy',
    html: `
<p>Short version: <b>Boardpond doesn’t collect your data.</b> Your projects, stories and notes stay on your computer, and this website doesn’t track you unless you say it can.</p>

<h2>Who we are</h2>
<p>Boardpond is made by Subtirelu Mihail (“we”, “us”). For any question about privacy, <a href="${REPO}/issues">open an issue on GitHub</a>.</p>

<h2>The Boardpond app</h2>
<ul>
  <li><b>Your content stays local.</b> Projects, stories, notes and attachments are saved in a file on your computer. We never receive them.</li>
  <li><b>No account and no telemetry.</b> The app doesn’t send analytics, crash reports or usage data.</li>
  <li><b>Checking for updates.</b> Only when you click <i>Check for updates</i> on the About page, the app asks GitHub for the newest version. GitHub sees a normal web request, including your IP address, under <a href="https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement">GitHub’s privacy statement</a>.</li>
  <li><b>Plugins you install.</b> Plugins can connect to other services. For example, GitHub Sync talks to GitHub, Google Drive Sync talks to Google and S3 Sync talks to the storage bucket you choose, using credentials you provide and that stay on your computer. Those services handle your data under their own policies.</li>
  <li><b>AI agents.</b> If you connect an AI agent through the CLI or MCP server, that agent can read and change your boards. What it sends to its provider is governed by that provider’s policy.</li>
</ul>

<h2>This website</h2>
<ul>
  <li><b>Hosting.</b> boardpond.com is hosted on GitHub Pages. GitHub may log technical data such as your IP address to run and secure the service. See <a href="https://docs.github.com/pages/getting-started-with-github-pages/about-github-pages#data-collection">GitHub Pages data collection</a>.</li>
  <li><b>Downloads</b> are served from GitHub Releases.</li>
  <li><b>No third-party fonts, ads or social trackers.</b> Videos and images are served from this site.</li>
</ul>

<h2>Cookies and local storage</h2>
<table class="plain">
  <thead><tr><th>Name</th><th>Type</th><th>Purpose</th><th>Kept for</th></tr></thead>
  <tbody>
    <tr><td><code>bp-consent</code></td><td>Necessary (local storage)</td><td>Remembers your cookie choice</td><td>12 months</td></tr>
    <tr><td>Analytics</td><td>Optional</td><td>Anonymous visit counts. Only loaded if you allow it. None is active right now.</td><td>As stated when enabled</td></tr>
  </tbody>
</table>
<p>You can change your choice at any time with <button type="button" class="linklike" data-cookie-settings>cookie settings</button>.</p>

<h2>Your rights</h2>
<p>If you’re in the EU, UK or a place with similar laws, you have the right to access, correct or delete personal data about you, and to object to its use. Since we don’t hold personal data from the app, most requests are answered by the fact that there is nothing stored. You can also complain to your local data protection authority.</p>

<h2>Children</h2>
<p>Boardpond isn’t directed at children under 13, and we don’t knowingly collect their data.</p>

<h2>Changes</h2>
<p>If this policy changes, we’ll update this page and the date at the top. Changes are also visible in the <a href="${REPO}/commits/main/site">site’s history on GitHub</a>.</p>`,
  });

const terms = () =>
  legal({
    path: '/terms/',
    title: 'Terms and conditions · Boardpond',
    description: 'The terms for using the free Boardpond app and the boardpond.com website.',
    h1: 'Terms and conditions',
    html: `
<p>These terms cover the Boardpond desktop app, its command line tool and MCP server (together, “Boardpond”), and the boardpond.com website. By downloading or using Boardpond you agree to them.</p>

<h2>1. Free to use</h2>
<p>Boardpond is free. You may install it on as many computers as you like and use it for personal or commercial work. There are no paid plans, and we won’t start charging for features you already have.</p>

<h2>2. Your content</h2>
<p>Everything you create in Boardpond belongs to you and is stored on your computer. We don’t have access to it. You are responsible for backing it up. The app can export all your data to a JSON file at any time.</p>

<h2>3. Acceptable use</h2>
<p>Don’t use Boardpond or this website to break the law, to infringe other people’s rights, or to distribute malware. Don’t present modified copies of Boardpond as the official app, or use the Boardpond name and logo in a way that suggests we endorse you.</p>

<h2>4. Plugins and other services</h2>
<p>Plugins, including the official ones, may connect to services such as GitHub or Google. Your use of those services is governed by their terms. Third-party plugins are made by their authors, not by us. Only install plugins you trust, because they run with access to your boards.</p>

<h2>5. Updates</h2>
<p>We may release new versions, change features, or stop developing Boardpond at any time. The app keeps working with your data on your computer either way.</p>

<h2>6. No warranty</h2>
<p>Boardpond is provided “as is”, without any warranty, express or implied, including fitness for a particular purpose and non-infringement. We don’t promise it will be error-free or that it will never lose data, so keep backups of anything important.</p>

<h2>7. Limitation of liability</h2>
<p>To the fullest extent the law allows, we aren’t liable for any indirect, incidental or consequential damages, or for any loss of data, profits or business, arising from your use of Boardpond or this website. Some places don’t allow these limits, so they may not fully apply to you.</p>

<h2>8. Changes to these terms</h2>
<p>We may update these terms. The date at the top shows the latest version, and the history is public on GitHub. If you keep using Boardpond after a change, the new terms apply.</p>

<h2>9. Contact</h2>
<p>Questions? <a href="${REPO}/issues">Open an issue on GitHub</a>.</p>`,
  });

const notFound = () =>
  page({
    path: '/404.html',
    title: 'Page not found · Boardpond',
    description: 'This page doesn’t exist.',
    body: `
<section class="section page-head">
  <div class="wrap narrow center">
    <h1>Nothing on this card.</h1>
    <p class="lead">The page you’re looking for has moved or never existed.</p>
    <p><a class="btn btn-primary" href="/">Back to the home page</a></p>
  </div>
</section>`,
  });

/* --------------------------------- build --------------------------------- */

const pages = {
  'index.html': home(),
  'download/index.html': download(),
  'compare/index.html': compareIndex(),
  ...Object.fromEntries(COMPARISONS.map((c) => [`compare/${c.slug}/index.html`, comparison(c)])),
  'privacy/index.html': privacy(),
  'terms/index.html': terms(),
  '404.html': notFound(),
};

rmSync(DIST, { recursive: true, force: true });
mkdirSync(DIST, { recursive: true });
cpSync(join(HERE, 'assets'), join(DIST, 'assets'), { recursive: true });
for (const [file, html] of Object.entries(pages)) {
  mkdirSync(dirname(join(DIST, file)), { recursive: true });
  writeFileSync(join(DIST, file), html);
}

const urls = Object.keys(pages)
  .filter((f) => f !== '404.html')
  .map((f) => '/' + f.replace(/index\.html$/, ''));
writeFileSync(
  join(DIST, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${ORIGIN}${u}</loc><lastmod>${TODAY}</lastmod><priority>${u === '/' ? '1.0' : u.startsWith('/compare') || u === '/download/' ? '0.8' : '0.3'}</priority></url>`).join('\n')}
</urlset>
`,
);
writeFileSync(join(DIST, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${ORIGIN}/sitemap.xml\n`);
writeFileSync(join(DIST, 'CNAME'), 'boardpond.com\n');
writeFileSync(join(DIST, '.nojekyll'), '');
console.log(`Built ${Object.keys(pages).length} pages for version ${VERSION} → ${DIST}`);
