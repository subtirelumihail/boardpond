#!/usr/bin/env node
/**
 * Records the demo videos for the website from the real app.
 *
 *   pnpm dev                                  # in another terminal (http://localhost:1420)
 *   node site/tools/record-demos.mjs [scene]  # all scenes, or one: plan | find | agents | sketch
 *   node site/tools/record-demos.mjs screenshot   # docs/screenshot.png for the README
 *   node site/tools/record-demos.mjs og           # site/assets/og.png, the social card
 *   node site/tools/record-demos.mjs gifs         # docs/*.gif for the README, from the recorded videos
 *
 * Needs Google Chrome and ffmpeg. Each scene starts from a fresh browser profile, so the
 * app opens on its sample "Website" project. Videos go to site/assets/demo/<scene>.mp4,
 * with a poster image <scene>.jpg.
 */
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'demo');
const APP = process.env.APP_URL ?? 'http://localhost:1420';
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const W = 1280;
const H = 800;
const PORT = 9341;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ------------------------------- browser ------------------------------- */

async function openBrowser() {
  const profile = mkdtempSync(join(tmpdir(), 'boardpond-demo-'));
  const proc = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
  let pages;
  for (let i = 0; i < 50 && !pages?.length; i++) {
    await sleep(200);
    pages = await fetch(`http://127.0.0.1:${PORT}/json/list`).then((r) => r.json()).catch(() => null);
  }
  const ws = new WebSocket(pages.find((p) => p.type === 'page').webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0;
  const pending = new Map();
  const listeners = new Map();
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) {
      pending.get(m.id)(m.result ?? m);
      pending.delete(m.id);
    } else if (m.method) listeners.get(m.method)?.(m.params);
  };
  const send = (method, params = {}) =>
    new Promise((r) => {
      const i = ++id;
      pending.set(i, r);
      ws.send(JSON.stringify({ id: i, method, params }));
    });
  const close = async () => {
    ws.close();
    const exited = new Promise((r) => proc.once('exit', r));
    proc.kill();
    await exited;
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  };
  return { send, on: (m, f) => listeners.set(m, f), close };
}

/* A visible cursor: headless Chrome draws none. */
const CURSOR = `
addEventListener('DOMContentLoaded', () => {
  const c = document.createElement('div');
  c.id = '__cursor';
  c.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24"><path d="M5 3l14 8-6.2 1.6L9.5 19z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
  Object.assign(c.style, { position: 'fixed', left: '-40px', top: '-40px', zIndex: 2147483647, pointerEvents: 'none', transition: 'transform .12s', transformOrigin: '5px 3px' });
  document.documentElement.appendChild(c);
  addEventListener('mousemove', (e) => { c.style.left = e.clientX - 5 + 'px'; c.style.top = e.clientY - 3 + 'px'; }, true);
  addEventListener('mousedown', () => (c.style.transform = 'scale(.82)'), true);
  addEventListener('mouseup', () => (c.style.transform = ''), true);
});`;

/* -------------------------------- actor -------------------------------- */

function actor(b) {
  let pos = [W / 2, H / 2];
  let buttons = 0;
  const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
  const evaluate = async (expr) => (await b.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })).result?.value;

  /** Center of the first element matching `sel` (and containing `text`, if given). */
  const point = async (sel, text, at = [0.5, 0.5]) => {
    const p = await evaluate(`(() => {
      const els = [...document.querySelectorAll(${JSON.stringify(sel)})];
      const el = ${text ? `els.find((e) => e.innerText.includes(${JSON.stringify(text)}))` : 'els[0]'};
      if (!el) return null;
      el.scrollIntoView({ block: 'nearest' });
      const r = el.getBoundingClientRect();
      return [r.left + r.width * ${at[0]}, r.top + r.height * ${at[1]}];
    })()`);
    if (!p) throw new Error(`Not found: ${sel} ${text ?? ''}`);
    return p;
  };
  const mouse = (type, [x, y], extra = {}) => b.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons, ...extra });

  const a = {
    sleep,
    evaluate,
    point,
    async waitFor(expr, ms = 15000) {
      for (let t = 0; t < ms; t += 100) {
        if (await evaluate(expr)) return;
        await sleep(100);
      }
      throw new Error(`Timed out: ${expr}`);
    },
    async move(to, ms = 650) {
      const from = pos;
      const steps = Math.max(8, Math.round(ms / 16));
      for (let i = 1; i <= steps; i++) {
        const t = ease(i / steps);
        await mouse('mouseMoved', [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t]);
        await sleep(ms / steps);
      }
      pos = to;
    },
    async click(sel, text, ms) {
      await a.clickAt(await point(sel, text), ms);
    },
    async clickAt(p, ms) {
      await a.move(p, ms);
      await sleep(120);
      buttons = 1;
      await mouse('mousePressed', pos, { clickCount: 1 });
      await sleep(90);
      buttons = 0;
      await mouse('mouseReleased', pos, { clickCount: 1 });
      await sleep(250);
    },
    /** Press at `from`, glide through `path` (points), release at the end. */
    async drag(from, path, ms = 900) {
      await a.move(from);
      buttons = 1;
      await mouse('mousePressed', pos, { clickCount: 1 });
      await sleep(150);
      for (const p of path) await a.move(p, ms / path.length);
      await sleep(150);
      buttons = 0;
      await mouse('mouseReleased', pos, { clickCount: 1 });
      await sleep(300);
    },
    async type(text, delay = 55) {
      for (const ch of text) {
        await b.send('Input.dispatchKeyEvent', { type: 'keyDown', key: ch, text: ch, unmodifiedText: ch });
        await b.send('Input.dispatchKeyEvent', { type: 'keyUp', key: ch });
        await sleep(delay + Math.random() * 40);
      }
    },
    async key(key, { meta = false } = {}) {
      const codes = { Enter: 13, Escape: 27, End: 35, ArrowDown: 40 };
      const base = { key, code: key.length === 1 ? `Key${key.toUpperCase()}` : key, windowsVirtualKeyCode: codes[key] ?? key.toUpperCase().charCodeAt(0), modifiers: meta ? 4 : 0 };
      await b.send('Input.dispatchKeyEvent', { type: 'keyDown', ...base, ...(key === 'Enter' ? { text: '\r' } : {}) });
      await b.send('Input.dispatchKeyEvent', { type: 'keyUp', ...base });
      await sleep(200);
    },
  };
  return a;
}

/* -------------------------------- scenes ------------------------------- */

const scenes = {
  /** Create a story from ⌘K by typing its title, then move cards across the board. */
  async plan(a) {
    await a.sleep(900);
    await a.click('.sidebar-search');
    await a.sleep(300);
    await a.type('Write the launch announcement');
    await a.sleep(500);
    await a.key('Enter');
    await a.sleep(1800);
    await a.key('Escape');
    await a.sleep(500);
    const card = await a.point('.card', 'Build pricing page layout');
    const cols = await a.evaluate(`[...document.querySelectorAll('.column-body')].map((e) => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + Math.min(r.height - 30, 240)]; })`);
    await a.drag(card, [[card[0] + 60, card[1] + 10], [cols[1][0], cols[1][1]]], 1100);
    await a.sleep(700);
    const next = await a.point('.card', 'Set up newsletter API endpoint');
    const done = await a.point('.column-body', undefined, [0.5, 0.3]).then(async () =>
      (await a.evaluate(`[...document.querySelectorAll('.column-body')].map((e) => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + 60]; })`))[2]);
    await a.drag(next, [[next[0] + 40, next[1] + 8], [next[0] + 200, next[1] + 20], done], 1300);
    await a.sleep(1600);
  },

  /** ⌘K: jump to a story by its ID, then to an epic by name. */
  async find(a) {
    await a.sleep(900);
    await a.key('k', { meta: true });
    await a.sleep(400);
    await a.type('WEB-4', 110);
    await a.sleep(900);
    await a.key('Enter');
    await a.sleep(2200);
    await a.key('Escape');
    await a.sleep(500);
    await a.key('k', { meta: true });
    await a.sleep(400);
    await a.type('launch', 90);
    await a.sleep(900);
    await a.key('Enter');
    await a.sleep(2600);
  },

  /** An AI agent works a story: moves it, comments, adds sub tasks, finishes it. Then its history. */
  async agents(a) {
    // Changes are made the way the CLI / MCP server makes them: through the store, as the agent.
    const agent = (js) =>
      a.evaluate(`(() => {
        const s = window.__pb.getState();
        const d = s.data;
        const p = d.projects.find((x) => x.id === d.settings.activeProjectId);
        const st = d.stories.find((x) => x.projectId === p.id && x.title === 'Contact form does not validate email');
        const col = (k) => p.columns.find((c) => c.kind === k).id;
        s.setActor({ kind: 'agent', name: 'Claude Code' });
        ${js}
        s.setActor({ kind: 'user' });
      })()`);
    await a.sleep(1200);
    await agent(`s.moveStory(st.id, col('doing'), 1e9); s.addComment(st.id, "Picking this up. Plan: check the email in the form and in \\\`POST /api/contact\\\`, then tests.");`);
    await a.sleep(1500);
    await a.click('.card', 'Contact form does not validate email');
    await a.sleep(900);
    await a.evaluate(`document.querySelector('.activity').scrollIntoView({ block: 'end', behavior: 'smooth' })`);
    await a.sleep(1400);
    await agent(`['Check the email in the form', 'Check it on the server', 'Write tests'].forEach((t) => s.createStory(p.id, { title: t, parentId: st.id, columnId: col('todo') }));`);
    await a.sleep(1300);
    await agent(`d.stories.filter((x) => x.parentId === st.id).forEach((x) => s.moveStory(x.id, col('done'), 1e9));`);
    await a.sleep(900);
    await agent(`s.addComment(st.id, "**Done.** The form and \\\`POST /api/contact\\\` now reject bad emails.\\n- [x] 9 tests pass\\n- [x] Checked in Safari and Chrome"); s.moveStory(st.id, col('done'), 1e9);`);
    await a.evaluate(`document.querySelector('.activity').scrollIntoView({ block: 'end', behavior: 'smooth' })`);
    await a.sleep(2200);
    await a.click('.activity .segmented button', 'History');
    await a.sleep(400);
    await a.evaluate(`(() => { const el = document.querySelector('.story-panel .panel-scroll'); el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' }); })()`);
    await a.sleep(3500);
  },

  /** A note with a quick drawing. */
  async sketch(a) {
    await a.key('3', { meta: true });
    await a.waitFor(`!!document.querySelector('.bn-editor')`);
    await a.sleep(900);
    await a.click('.bn-editor [data-content-type=paragraph] .bn-inline-content');
    await a.key('End');
    await a.key('Enter');
    await a.type('/drawing', 90);
    await a.sleep(700);
    await a.key('Enter');
    await a.waitFor(`!!document.querySelector('.drawing-svg')`);
    await a.evaluate(`document.querySelector('.drawing').scrollIntoView({ block: 'center' })`);
    await a.sleep(700);
    const box = await a.evaluate(`(() => { const r = document.querySelector('.drawing-svg').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; })()`);
    const at = (fx, fy) => [box[0] + fx * box[2], box[1] + fy * box[3]];
    // Two screens and an arrow between them, then a label.
    await a.click('.drawing-btn[aria-label=Rectangle]');
    await a.drag(at(0.08, 0.2), [at(0.2, 0.5), at(0.34, 0.8)], 700);
    await a.drag(at(0.58, 0.2), [at(0.7, 0.5), at(0.86, 0.8)], 700);
    await a.click('.drawing-btn[aria-label=Arrow]');
    await a.click(".drawing-color[aria-label='#e5484d']");
    await a.drag(at(0.37, 0.5), [at(0.46, 0.5), at(0.55, 0.5)], 500);
    await a.click('.drawing-btn[aria-label=Pen]');
    await a.click(".drawing-color[aria-label='#2f80ed']");
    const wave = Array.from({ length: 24 }, (_, i) => at(0.12 + i * 0.008, 0.62 + Math.sin(i / 2.2) * 0.05));
    await a.drag(wave[0], wave.slice(1), 900);
    await a.click('.drawing-btn[aria-label=Text]');
    await a.click('.drawing-color[aria-label="Default color"]');
    await a.clickAt(at(0.11, 0.27));
    await a.type('Sign in', 80);
    await a.key('Enter');
    await a.clickAt(at(0.61, 0.27));
    await a.type('Board', 80);
    await a.key('Enter');
    await a.move(at(0.5, 0.95), 500);
    await a.sleep(1800);
  },
};

/* ------------------------------- recording ------------------------------ */

async function record(name) {
  const b = await openBrowser();
  const frames = mkdtempSync(join(tmpdir(), `boardpond-${name}-`));
  try {
    await b.send('Page.enable');
    await b.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 2, mobile: false });
    await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });
    await b.send('Page.addScriptToEvaluateOnNewDocument', { source: CURSOR });
    await b.send('Page.navigate', { url: APP });
    const a = actor(b);
    await a.waitFor(`document.body.innerText.includes('Build pricing page layout')`);
    await a.sleep(600);

    const shots = [];
    b.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
      const file = join(frames, `${String(shots.length).padStart(5, '0')}.jpg`);
      writeFileSync(file, Buffer.from(data, 'base64'));
      shots.push({ file, t: metadata.timestamp });
      void b.send('Page.screencastFrameAck', { sessionId });
    });
    await b.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: W * 2, maxHeight: H * 2, everyNthFrame: 1 });
    await scenes[name](a);
    await b.send('Page.stopScreencast');
    if (shots.length < 2) throw new Error('No frames recorded');

    // Frames arrive only when something changes: keep each one on screen until the next.
    const list = shots
      .map((s, i) => `file '${s.file}'\nduration ${((shots[i + 1]?.t ?? s.t + 1) - s.t).toFixed(4)}`)
      .join('\n');
    writeFileSync(join(frames, 'list.txt'), `${list}\nfile '${shots[shots.length - 1].file}'\n`);
    mkdirSync(OUT, { recursive: true });
    const mp4 = join(OUT, `${name}.mp4`);
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', join(frames, 'list.txt'),
      '-vf', 'fps=30,scale=1600:-2:flags=lanczos,format=yuv420p', '-c:v', 'libx264', '-preset', 'slow', '-crf', '27', '-movflags', '+faststart', '-an', mp4]);
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', shots[0].file, '-vf', 'scale=1600:-2', '-q:v', '4', join(OUT, `${name}.jpg`)]);
    console.log(`${name}: ${shots.length} frames → ${mp4}`);
  } finally {
    await b.close();
    rmSync(frames, { recursive: true, force: true });
  }
}

/** The README screenshot: the sample board, still. */
async function screenshot() {
  const b = await openBrowser();
  try {
    await b.send('Page.enable');
    await b.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 860, deviceScaleFactor: 2, mobile: false });
    await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });
    await b.send('Page.navigate', { url: APP });
    await actor(b).waitFor(`document.body.innerText.includes('Build pricing page layout')`);
    await sleep(1200);
    const { data } = await b.send('Page.captureScreenshot', { format: 'png' });
    const file = join(OUT, '..', '..', '..', 'docs', 'screenshot.png');
    writeFileSync(file, Buffer.from(data, 'base64'));
    console.log(`screenshot → ${file}`);
  } finally {
    await b.close();
  }
}

/** The social card (site/assets/og.png), from site/tools/og.html. */
async function ogImage() {
  const b = await openBrowser();
  try {
    await b.send('Page.enable');
    await b.send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 630, deviceScaleFactor: 1, mobile: false });
    await b.send('Page.navigate', { url: 'file://' + join(dirname(fileURLToPath(import.meta.url)), 'og.html') });
    await sleep(1500);
    const { data } = await b.send('Page.captureScreenshot', { format: 'png' });
    const file = join(OUT, '..', 'og.png');
    writeFileSync(file, Buffer.from(data, 'base64'));
    console.log(`og image → ${file}`);
  } finally {
    await b.close();
  }
}

/** README GIFs, made from the recorded videos (12 fps, 860 px wide, one shared palette per GIF). */
function gifs() {
  const DOCS = join(OUT, '..', '..', '..', 'docs');
  for (const [scene, name] of [['find', 'command-palette'], ['agents', 'agents']]) {
    const out = join(DOCS, `${name}.gif`);
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', join(OUT, `${scene}.mp4`), '-vf',
      'fps=12,scale=860:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle', out]);
    console.log(`gif → ${out}`);
  }
}

const only = process.argv[2];
if (only === 'og') await ogImage();
else if (only === 'gifs') gifs();
else if (only === 'screenshot') await screenshot();
else for (const name of only ? [only] : Object.keys(scenes)) await record(name);
