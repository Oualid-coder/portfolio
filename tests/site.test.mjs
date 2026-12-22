// Tests sur le site construit : lancer `npm run build` avant `npm test`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { extractLinks, resolveInternal, checkLocal } from '../scripts/check-links.mjs';

const fr = readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8');
const en = readFileSync(new URL('../dist/en/index.html', import.meta.url), 'utf8');
const cv = readFileSync(new URL('../scripts/assets/cv.html', import.meta.url), 'utf8');
const DATES = ['avr. 2025 – aujourd’hui', 'mai – juin 2026', 'janv. – févr. 2025', 'oct. 2022 – oct. 2024', 'janv. – juil. 2022', 'déc. 2020 – oct. 2021', '2016 – 2018', '2018 – 2019'];
const text = (html) => html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ');

test('resolveInternal mappe les URL sur les fichiers de dist', () => {
  assert.deepEqual(resolveInternal('/portfolio/'), { file: 'index.html', hash: '' });
  assert.deepEqual(resolveInternal('/portfolio/en/#contact'), { file: 'en/index.html', hash: 'contact' });
  assert.deepEqual(resolveInternal('/portfolio/og.png'), { file: 'og.png', hash: '' });
  assert.equal(resolveInternal('/autre/'), null);
});

test('extractLinks lit href et src', () => {
  assert.deepEqual(extractLinks('<a href="#a">x</a><img src="/portfolio/b.png">'), ['#a', '/portfolio/b.png']);
});

test('aucun lien interne ni ancre cassés', () => {
  assert.deepEqual(checkLocal().errors, []);
});

test('aucun numéro de téléphone ni adresse IP dans les pages', () => {
  for (const html of [fr, en]) {
    assert.doesNotMatch(text(html), /(?:\+33|\b0)[1-9](?:[ .]?\d{2}){4}\b/);
    assert.doesNotMatch(text(html), /\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/);
  }
});

test('Trivy : cité dans les compétences et go-event-orders, jamais dans l’étude de cas ni les expériences', () => {
  for (const html of [fr, en]) {
    const section = (id) => text(html.slice(html.indexOf(`<section id="${id}"`)).split('</section>')[0]);
    for (const id of ['a-propos', 'etude-de-cas', 'parcours']) assert.ok(section(id).length > 200 && !/trivy/i.test(section(id)), id);
    assert.match(section('competences'), /Trivy/);
  }
  const [aside, main] = cv.split('<main>');
  assert.match(aside, /Trivy/);
  assert.doesNotMatch(main, /trivy/i);
});

test('CV : mêmes dates et mêmes chiffres que le site', () => {
  const t = text(cv).replaceAll("'", '’').replaceAll('\u00a0', ' ');
  for (const d of DATES) assert.ok(t.includes(d), `date absente du CV : ${d}`);
  for (const n of ['7 microservices', '14 événements', '31 alertes', '100 000 utilisateurs', '98,6 % des devis à moins de 5 % d’écart sur 1 815 comparés']) assert.ok(t.includes(n), `absent du CV : ${n}`);
  assert.doesNotMatch(t, /98–99|inchangés|sans coupure|erreur côté client/);
});

test('terminal : six services en Running 1/1, jamais d’état Pending, même dans les scripts', () => {
  for (const html of [fr, en]) {
    const term = html.slice(html.indexOf('data-terminal'), html.indexOf('</figure>', html.indexOf('data-terminal')));
    assert.equal((term.match(/<span>1\/1<\/span><span class="t-ok">Running<\/span>/g) ?? []).length, 6);
    assert.doesNotMatch(html, /Pending|CrashLoop|Error<\/span>/);
  }
  for (const f of readdirSync(new URL('../dist/_astro/', import.meta.url))) {
    assert.doesNotMatch(readFileSync(new URL(`../dist/_astro/${f}`, import.meta.url), 'utf8'), /Pending/, f);
  }
});

test('incident 502 → 499 : chiffres du relevé de production (12 × 502, 70 × 200), sans approximation', () => {
  assert.match(text(fr), /12\sréponses\s502\spour\s70\sréponses\s200/);
  assert.match(text(en), /12\sresponses with status 502 against 70\swith status 200/);
  for (const html of [fr, en]) assert.doesNotMatch(text(html), /environ 70|about 70|300 ms/);
});

test('rotation du jeton de registre : 28 jours trouvés, 364 après, 0 pull en échec, 0 interruption', () => {
  const flat = (html) => text(html).replace(/[\s\u00a0\u202f]+/g, ' ');
  for (const n of ['Trois incidents réels', 'expire dans 28 jours', '364 jours de validité', '0 pull en échec, 0 interruption', 'minimum sur 3 jours']) assert.ok(flat(fr).includes(n), n);
  for (const n of ['Three real incidents', 'expires in 28 days', '364 days of validity', '0 failed pulls, 0 interruptions', 'minimum over 3 days']) assert.ok(flat(en).includes(n), n);
  for (const html of [fr, en]) assert.equal((html.match(/<article class="card incident"/g) ?? []).length, 3);
});

test('Terraform : dans la fiche go-event-orders et dans les compétences, pas dans l’étude de cas', () => {
  for (const html of [fr, en]) {
    const section = (id) => text(html.slice(html.indexOf(`<section id="${id}"`)).split('</section>')[0]);
    assert.match(section('projets'), /Terraform 1\.17\.3/);
    assert.match(section('competences'), /Terraform/);
    assert.doesNotMatch(section('etude-de-cas'), /terraform/i);
  }
});

test('projets : uniquement les trois projets retenus', () => {
  for (const html of [fr, en]) {
    const names = [...html.matchAll(/class="card project[^"]*"[\s\S]*?<h3[^>]*>([^<]+)<\/h3>/g)].map((m) => m[1]);
    assert.deepEqual(names, ['go-event-orders', 'FEC Analyzer', 'VIP Cut’s']);
  }
});

test('liens des projets : dépôts publics, et VIP Cut’s sans lien GitHub', () => {
  for (const html of [fr, en]) {
    const track = html.slice(html.indexOf('id="projects-track"'), html.indexOf('id="competences"'));
    assert.deepEqual(extractLinks(track), [
      'https://github.com/Oualid-coder/go-event-orders',
      'https://github.com/Oualid-coder/fec-analyzer',
      'https://vip-cuts.vercel.app/',
    ]);
  }
});

test('carrousel : zone défilante au clavier, boutons nommés et masqués sans JavaScript', () => {
  for (const html of [fr, en]) {
    assert.match(html, /id="projects-track" role="region" aria-label="[^"]+" tabindex="0"/);
    assert.match(html, /class="carousel-nav"[^>]* hidden/);
    assert.equal((html.match(/<button type="button" class="carousel-btn"[^>]*aria-controls="projects-track" aria-label="[^"]+"/g) ?? []).length, 2);
  }
});

test('les dates du CV figurent telles quelles (FR)', () => {
  for (const d of DATES) {
    assert.ok(text(fr).replace(/[\u00a0\u202f]/g, ' ').includes(d), `date absente : ${d}`);
  }
});

test('les chiffres clés figurent dans les deux langues', () => {
  for (const html of [fr, en]) {
    const t = text(html);
    assert.match(t, /7\s(Go\s)?microservices/);
    for (const n of [/31\s/, /14\s/, /605/, /98[,.]6\s?%/, /1[\s,]815/]) assert.match(t, n);
  }
  assert.match(text(fr), /100\s000/);
  assert.ok(text(en).includes('100,000'));
});

test('les deux langues ont la même structure', () => {
  const shape = (html) => [...html.matchAll(/<(h[1-4]|section|article|button)\b/g)].map((m) => m[1]).join(',');
  assert.equal(shape(fr), shape(en));
});

test('langues : français langue maternelle sur le site (FR, EN) et dans le CV', () => {
  const flat = (s) => text(s).replace(/\s+/g, ' ');
  assert.ok(flat(fr).includes('Français langue maternelle · Anglais C1 · Espagnol B1'));
  assert.ok(flat(en).includes('French: native · English C1 · Spanish B1'));
  assert.ok(flat(cv).includes('Français langue maternelle · Anglais C1 · Espagnol B1'));
  for (const s of [fr, en, cv]) assert.doesNotMatch(text(s), /Français courant|French \(fluent\)/);
});

test('typographie française : espaces insécables avant la ponctuation haute', () => {
  assert.doesNotMatch(text(fr), /\p{L} [:;?!%»]/u);
  assert.doesNotMatch(text(en), /\p{L} [:;?!]/u);
});

test('balises SEO et langue', () => {
  assert.match(fr, /<html lang="fr"/);
  assert.match(en, /<html lang="en"/);
  for (const html of [fr, en]) {
    assert.match(html, /<link rel="canonical" href="https:\/\/oualid-coder\.github\.io\/portfolio\//);
    assert.match(html, /property="og:image" content="https:\/\/oualid-coder\.github\.io\/portfolio\/og\.png"/);
    assert.match(html, /hreflang="en"/);
    assert.equal((html.match(/<h1\b/g) ?? []).length, 1);
  }
});
