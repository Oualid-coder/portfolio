// Captures par section (bureau + mobile, FR + EN) et contrôles d'interaction,
// en pilotant Chrome par le protocole DevTools. Sans dépendance (Node >= 22).
//   npm run build && npx astro preview --port 4321 &
//   node scripts/capture.mjs <dossier-de-sortie> [url-de-base]
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const OUT = process.argv[2];
const BASE = process.argv[3] ?? 'http://127.0.0.1:4321/portfolio/';
if (!OUT) throw new Error('usage: node scripts/capture.mjs <dossier> [url]');
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = 9333;
const VIEWPORTS = { desktop: { width: 1440, height: 900, mobile: false }, mobile: { width: 390, height: 844, mobile: true } };
const SECTIONS = ['.hero', '#a-propos', '#etude-de-cas', '#projets', '#competences', '#parcours', '#contact'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

mkdirSync(OUT, { recursive: true });
const profile = mkdtempSync(join(tmpdir(), 'capture-'));
const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });

async function connect() {
  for (let i = 0; i < 50; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' });
      return new WebSocket((await res.json()).webSocketDebuggerUrl);
    } catch {
      await sleep(200);
    }
  }
  throw new Error('Chrome injoignable');
}

const ws = await connect();
await new Promise((r) => (ws.onopen = r));
let seq = 0;
const pending = new Map();
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) {
    const { resolve, reject } = pending.get(m.id);
    pending.delete(m.id);
    m.error ? reject(new Error(m.error.message)) : resolve(m.result);
  }
};
const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
const evaluate = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result.value;
const key = async (k, code, vk) => {
  for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key: k, code, windowsVirtualKeyCode: vk, ...(k === 'Enter' && type === 'keyDown' ? { text: '\r' } : {}) });
};

async function open(url, vp, reducedMotion = false) {
  await send('Emulation.setDeviceMetricsOverride', { width: vp.width, height: vp.height, deviceScaleFactor: 1, mobile: vp.mobile });
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: reducedMotion ? 'reduce' : 'no-preference' }] });
  await send('Page.navigate', { url });
  await sleep(600);
  await evaluate('document.fonts.ready.then(() => true)');
}

async function shot(name, selector) {
  const rect = await evaluate(`(() => { const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return { x: 0, y: r.top + scrollY, width: innerWidth, height: r.height }; })()`);
  const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { ...rect, scale: 1 } });
  writeFileSync(join(OUT, name), Buffer.from(data, 'base64'));
}

const checks = [];
const check = (name, ok, detail = '') => checks.push({ name, ok: Boolean(ok), detail: String(detail) });

await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setFocusEmulationEnabled', { enabled: true }); // sinon focus() n'émet aucun événement en mode sans interface

for (const [lang, path] of [['fr', ''], ['en', 'en/']]) {
  for (const [vpName, vp] of Object.entries(VIEWPORTS)) {
    await open(BASE + path, vp);
    await sleep(6500); // fin de l'animation du terminal
    for (const [i, sel] of SECTIONS.entries()) {
      await shot(`${lang}-${vpName}-${i + 1}-${sel.replace(/[.#]/, '')}.png`, sel);
    }
    const overflow = await evaluate('document.documentElement.scrollWidth - innerWidth');
    check(`${lang}/${vpName} : pas de défilement horizontal`, overflow <= 0, `débordement ${overflow}px`);
    const small = await evaluate(`[...document.querySelectorAll('a, button')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.height < 24 || r.width < 24); }).map((e) => e.textContent.trim().slice(0, 30))`);
    check(`${lang}/${vpName} : cibles cliquables ≥ 24 px`, small.length === 0, small.join(' | '));
    const term = await evaluate(`document.querySelectorAll('[data-pod] .t-ok').length + '/' + document.querySelector('[data-cmd]').textContent`);
    check(`${lang}/${vpName} : terminal — 6 services Running après animation`, term.startsWith('6/kubectl get pods'), term);
  }
}

// Carrousel de projets : boutons au clavier, hauteur égale, fin de course, mouvement réduit.
const scrollLeft = () => evaluate(`Math.round(document.querySelector('[data-track]').scrollLeft)`);
for (const [lang, path] of [['fr', ''], ['en', 'en/']]) {
  for (const [vpName, vp] of Object.entries(VIEWPORTS)) {
    const id = `${lang}/${vpName} : carrousel`;
    await open(BASE + path, vp);
    const heights = await evaluate(`[...document.querySelectorAll('.project')].map((c) => c.offsetHeight)`);
    check(`${id} — cartes de même hauteur`, new Set(heights).size === 1, heights);
    const clipped = await evaluate(`[...document.querySelectorAll('.project')].filter((c) => c.scrollWidth > c.clientWidth).length`);
    check(`${id} — aucun contenu ne dépasse d'une carte`, clipped === 0, clipped);
    const stops = [await scrollLeft()];
    await evaluate(`document.querySelector('[data-next]').focus()`);
    for (let i = 0; i < 5 && (await evaluate(`document.querySelector('[data-next]').getAttribute('aria-disabled')`)) === 'false'; i++) {
      await key('Enter', 'Enter', 13);
      await sleep(900);
      stops.push(await scrollLeft());
    }
    const end = await evaluate(`({ max: document.querySelector('[data-track]').scrollWidth - document.querySelector('[data-track]').clientWidth, focus: document.activeElement.hasAttribute('data-next') })`);
    check(`${id} — Entrée sur « suivant » va jusqu'à la dernière carte, focus conservé`, Math.abs(stops.at(-1) - end.max) <= 2 && end.focus && stops.length === (vp.mobile ? 3 : 2), JSON.stringify({ stops, ...end }));
    // Vue écran : une capture pleine section redimensionne la page et décale le défilement du carrousel.
    await evaluate(`document.querySelector('.carousel-nav').scrollIntoView({ block: 'start', behavior: 'instant' })`);
    await sleep(300);
    const { data } = await send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(join(OUT, `${lang}-${vpName}-4-projets-fin.png`), Buffer.from(data, 'base64'));
    const atEnd = await evaluate(`(() => { const t = document.querySelector('[data-track]').getBoundingClientRect(); const c = [...document.querySelectorAll('.project')].at(-1).getBoundingClientRect(); return c.left >= t.left - 1 && c.right <= t.right + 1; })()`);
    check(`${id} — dernière carte entièrement visible en fin de course`, atEnd);
    await evaluate(`document.querySelector('[data-prev]').focus()`);
    for (let i = 1; i < stops.length; i++) {
      await key('Enter', 'Enter', 13);
      await sleep(900);
    }
    check(`${id} — « précédent » revient au début`, (await scrollLeft()) === 0, await scrollLeft());
  }
}
await open(BASE, VIEWPORTS.mobile);
await evaluate(`document.querySelector('[data-track]').focus()`);
await key('ArrowRight', 'ArrowRight', 39);
await sleep(900);
check('carrousel : flèche droite du clavier fait défiler la zone', (await scrollLeft()) > 0, await scrollLeft());
for (const reduced of [false, true]) {
  await open(BASE, VIEWPORTS.mobile, reduced);
  const instant = await evaluate(`(() => { const t = document.querySelector('[data-track]'); document.querySelector('[data-next]').click(); return t.scrollLeft > 0; })()`);
  check(`carrousel : défilement ${reduced ? 'instantané en mouvement réduit' : 'animé par défaut'}`, instant === reduced, instant);
}

// En-tête collant, navigation mobile et téléchargement du CV.
for (const [vpName, vp] of Object.entries(VIEWPORTS)) {
  for (const id of ['projets', 'contact']) {
    await open(BASE, vp, true);
    await evaluate(`(() => { const a = document.querySelector('.nav a[href="#${id}"]'); a.scrollIntoView({ inline: 'center', block: 'nearest' }); a.click(); })()`);
    await sleep(300);
    const nav = await evaluate(`(() => { const h = document.querySelector('.site-header').getBoundingClientRect(); const s = document.querySelector('#${id} h2').getBoundingClientRect(); return { top: h.top, bottom: h.bottom, title: s.top, y: scrollY, vh: innerHeight }; })()`);
    check(`${vpName} : en-tête collé en haut, titre « ${id} » visible sous l'en-tête`, nav.top === 0 && nav.y > 0 && nav.title >= nav.bottom && nav.title < nav.vh, JSON.stringify(nav));
    const { data } = await send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(join(OUT, `fr-${vpName}-entete-${id}.png`), Buffer.from(data, 'base64'));
  }
}
await open(BASE, VIEWPORTS.mobile);
const navScroll = await evaluate(`(() => { const n = document.querySelector('.nav'); n.scrollLeft = 9999; const r = n.querySelector('li:last-child a').getBoundingClientRect(); return { left: r.left, right: r.right, vw: innerWidth }; })()`);
check('mobile : la navigation défile jusqu’au dernier lien', navScroll.left >= 0 && navScroll.right <= navScroll.vw, JSON.stringify(navScroll));
await send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: profile });
for (const [lang, path] of [['fr', ''], ['en', 'en/']]) {
  await open(BASE + path, VIEWPORTS.mobile);
  const pdf = join(profile, 'cv-oualid-najah.pdf');
  rmSync(pdf, { force: true });
  await send('Runtime.evaluate', { expression: `document.querySelector('.btn-primary').click()`, userGesture: true });
  for (let i = 0; i < 20 && !existsSync(pdf); i++) await sleep(150);
  const same = existsSync(pdf) && readFileSync(pdf).equals(readFileSync(new URL('../public/cv-oualid-najah.pdf', import.meta.url)));
  check(`${lang} : le bouton télécharge le CV, identique au fichier publié`, same);
}

// Schéma d'architecture : survol clavier, sélection, liaisons.
await open(BASE, VIEWPORTS.desktop);
const initial = await evaluate(`({ pressed: document.querySelector('[data-node="gateway"]').getAttribute('aria-pressed'), edges: document.querySelectorAll('.arch-edges path.is-on').length })`);
check('schéma : gateway présélectionné à l’arrivée, 7 liaisons visibles', initial.pressed === 'true' && initial.edges === 7, JSON.stringify(initial));
await evaluate(`document.querySelector('[data-node="quote"]').focus()`);
await sleep(200);
const focusState = await evaluate(`({ info: !document.querySelector('[data-info="quote"]').hidden, edges: document.querySelectorAll('.arch-edges path.is-on').length, linked: document.querySelectorAll('.arch-node.is-linked').length, paths: document.querySelectorAll('.arch-edges path').length, d: document.querySelector('.arch-edges path').getAttribute('d') })`);
check('schéma : le focus clavier affiche le rôle du service quote', focusState.info);
check('schéma : liaisons de quote mises en évidence', focusState.edges === 5 && focusState.linked === 5, JSON.stringify(focusState));
await evaluate(`document.querySelector('.arch-board').scrollIntoView({ block: 'center' })`);
await shot('fr-desktop-schema-quote-focus.png', '[data-arch]');
await key('Enter', 'Enter', 13);
await sleep(100);
const pressed = await evaluate(`document.querySelector('[data-node="quote"]').getAttribute('aria-pressed')`);
check('schéma : Entrée sélectionne le composant (aria-pressed)', pressed === 'true', pressed);
await evaluate(`document.querySelector('[data-node="quote"]').blur()`);
const kept = await evaluate(`!document.querySelector('[data-info="quote"]').hidden`);
check('schéma : la sélection reste affichée après perte du focus', kept);

// Navigation clavier : premier Tab = lien d'évitement, visible au focus.
await open(BASE, VIEWPORTS.desktop);
await key('Tab', 'Tab', 9);
await sleep(150);
const first = await evaluate(`(() => { const e = document.activeElement; const r = e.getBoundingClientRect(); return { cls: e.className, top: r.top, outline: getComputedStyle(e).outlineStyle }; })()`);
check('clavier : le premier Tab atteint le lien « Aller au contenu », visible', first.cls === 'skip' && first.top >= 0, JSON.stringify(first));
await key('Tab', 'Tab', 9);
const second = await evaluate(`getComputedStyle(document.activeElement).outlineStyle + ' ' + document.activeElement.className`);
check('clavier : anneau de focus visible sur les liens', second.startsWith('solid'), second);
const order = await evaluate(`(() => { const f = [...document.querySelectorAll('a[href], button')].filter((e) => e.offsetParent !== null); return f.length + ' éléments, tabindex positif : ' + f.filter((e) => e.tabIndex > 0).length; })()`);
check('clavier : aucun tabindex positif', order.endsWith(': 0'), order);

// prefers-reduced-motion : rien ne bouge, le terminal est complet d'emblée.
await open(BASE, VIEWPORTS.desktop, true);
const still = await evaluate(`({ cmd: document.querySelector('[data-cmd]').textContent, ok: document.querySelectorAll('[data-pod] .t-ok').length, anim: getComputedStyle(document.querySelector('.backdrop'), '::before').animationName, caret: getComputedStyle(document.querySelector('.t-caret')).animationName })`);
check('mouvement réduit : terminal statique et complet', still.cmd === 'kubectl get pods -n prod' && still.ok === 6, JSON.stringify(still));
check('mouvement réduit : fond et curseur non animés', still.anim === 'none' && still.caret === 'none', JSON.stringify(still));
await shot('fr-desktop-mouvement-reduit-hero.png', '.hero');

// Page 404.
await open(BASE + '404.html', VIEWPORTS.desktop);
await shot('fr-desktop-404.png', 'main');

writeFileSync(join(OUT, 'controles.json'), JSON.stringify(checks, null, 2));
for (const c of checks) console.log(`${c.ok ? 'ok  ' : 'ÉCHEC'} ${c.name}${c.ok ? '' : ' — ' + c.detail}`);

ws.close();
chrome.kill();
await sleep(300);
rmSync(profile, { recursive: true, force: true });
process.exit(checks.every((c) => c.ok) ? 0 : 1);
