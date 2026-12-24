// Tests sur le site construit : lancer `npm run build` avant `npm test`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { extractLinks, extractIds, resolveInternal, checkLocal } from '../scripts/check-links.mjs';
import { SKILLS, analyse } from '../src/lib/offer.mjs';

const fr = readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8');
const en = readFileSync(new URL('../dist/en/index.html', import.meta.url), 'utf8');
const page = (path) => readFileSync(new URL(`../dist/${path}index.html`, import.meta.url), 'utf8');
const relayFr = page('relay/');
const relayEn = page('en/relay/');
const geoFr = page('go-event-orders/');
const geoEn = page('en/go-event-orders/');
const opsightFr = page('opsight/');
const opsightEn = page('en/opsight/');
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
  for (const n of ['7 microservices', '14 événements', '32 règles d’alerte', '100 000 utilisateurs', '98,6 % des devis à moins de 5 % d’écart sur 1 815 comparés']) assert.ok(t.includes(n), `absent du CV : ${n}`);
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

test('CI/CD de la plateforme : 219 déploiements réussis sur 236 exécutions, et plus aucune mention de « 31 alertes »', () => {
  const flat = (html) => text(html).replace(/[\s\u00a0\u202f]+/g, ' ');
  const transport = (html) => flat(html.slice(html.indexOf('id="etude-transport"'), html.indexOf('<section id="projets"')));
  assert.ok(transport(fr).includes('219 déploiements en production réussis via la CD depuis avril 2026 (236 exécutions au total), chacun conditionné par une CI verte : lint, tests, scan de vulnérabilités bloquant.'));
  assert.ok(transport(en).includes('219 successful production deployments through CD since April 2026 (236 runs in total), each gated by a green CI: lint, tests, blocking vulnerability scan.'));
  for (const s of [fr, en, cv]) assert.doesNotMatch(flat(s), /31 (e-?mail )?(alertes|alerts)/i);
  assert.ok(transport(fr).includes('32 règles d’alerte'));
  assert.ok(transport(en).includes('32 alerting rules'));
});

test('Terraform : dans la fiche go-event-orders et dans les compétences, pas dans l’étude de cas', () => {
  for (const html of [fr, en]) {
    const section = (id) => text(html.slice(html.indexOf(`<section id="${id}"`)).split('</section>')[0]);
    assert.match(section('projets'), /Terraform 1\.17\.3/);
    assert.match(section('competences'), /Terraform/);
    // L'étude de cas de la plateforme de transport, elle, ne revendique pas Terraform.
    const transport = text(html.slice(html.indexOf('id="etude-transport"'), html.indexOf('<section id="projets"')));
    assert.ok(transport.length > 200);
    assert.doesNotMatch(transport, /terraform/i);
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
    const track = html.slice(html.indexOf('id="projects-track"'), html.indexOf('id="methode"'));
    assert.deepEqual(extractLinks(track), [
      'https://github.com/Oualid-coder/go-event-orders',
      html === fr ? '/portfolio/go-event-orders/' : '/portfolio/en/go-event-orders/',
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
    for (const n of [/32\s/, /14\s/, /605/, /98[,.]6\s?%/, /1[\s,]815/]) assert.match(t, n);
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

test('accueil : quatre études de cas mises en avant, chacune avec son lien', () => {
  for (const [html, prefix] of [[fr, '/portfolio/'], [en, '/portfolio/en/']]) {
    const cards = html.slice(html.indexOf('<ul class="cases"'), html.indexOf('id="etude-transport"'));
    assert.equal((cards.match(/class="card case-card"/g) ?? []).length, 4);
    assert.deepEqual(extractLinks(cards), ['#etude-transport', `${prefix}relay/`, `${prefix}go-event-orders/`, `${prefix}opsight/`]);
    assert.doesNotMatch(text(cards), /trivy/i);
  }
});

test('études de cas : même structure en français et en anglais, un seul h1, canonical et alternates', () => {
  const shape = (html) => [...html.matchAll(/<(h[1-4]|section|article|button|table|figure)\b/g)].map((m) => m[1]).join(',');
  for (const [a, b, path] of [[relayFr, relayEn, 'relay/'], [geoFr, geoEn, 'go-event-orders/'], [opsightFr, opsightEn, 'opsight/']]) {
    assert.equal(shape(a), shape(b));
    for (const html of [a, b]) assert.equal((html.match(/<h1\b/g) ?? []).length, 1);
    assert.match(a, new RegExp(`<link rel="canonical" href="https://oualid-coder\\.github\\.io/portfolio/${path}"`));
    assert.match(b, new RegExp(`<link rel="canonical" href="https://oualid-coder\\.github\\.io/portfolio/en/${path}"`));
    assert.match(a, new RegExp(`hreflang="en" href="https://oualid-coder\\.github\\.io/portfolio/en/${path}"`));
    assert.match(a, /<html lang="fr"/);
    assert.match(b, /<html lang="en"/);
  }
  assert.doesNotMatch(text(relayFr), /\p{L} [:;?!%»]/u);
  assert.doesNotMatch(text(geoFr), /\p{L} [:;?!%»]/u);
  assert.doesNotMatch(text(opsightFr), /\p{L} [:;?!%»]/u);
});

test('opsight : projet personnel, scores du jeu de test tels que mesurés, leçon et limites écrites', () => {
  const flat = (html) => text(html).replace(/[\s\u00a0\u202f]+/g, ' ');
  for (const n of ['Projet personnel de démonstration', 'jeu de test (30 questions)', 'BM25 trouve le bon passage 15 fois sur 30', '20 pour BM25, 23 pour les trois autres', '14 expressions gardées sur 33', 'l’hybride ne bat pas BM25 en premier résultat', 'jamais été appelée contre l’API réelle', 'Le corpus est petit', 'tentatives d’abus bloquées', 'scénarios de panne réelle réussis']) assert.ok(flat(opsightFr).includes(n), n);
  for (const n of ['Personal demonstration project', 'test set (30 questions)', 'BM25 finds the right passage 15 times out of 30', '20 for BM25, 23 for the three others', '14 phrases kept out of 33', 'hybrid does not beat BM25 on the first result', 'never called against the real API', 'The corpus is small', 'abuse attempts blocked', 'real failure scenarios passed']) assert.ok(flat(opsightEn).includes(n), n);
  for (const html of [opsightFr, opsightEn]) {
    assert.match(html, /href="https:\/\/github\.com\/Oualid-coder\/opsight"/);
    assert.equal((html.match(/class="chart-group"/g) ?? []).length, 4);
    assert.equal((html.match(/data-arch /g) ?? []).length, 1);
    // Scores du jeu de test, dans l'ordre BM25, embeddings, hybride, hybride + rerank.
    assert.deepEqual([...html.matchAll(/<strong>(\d+) \/ 30<\/strong>/g)].map((m) => Number(m[1])), [15, 11, 11, 11, 20, 23, 23, 23]);
    // La démo : une image fixe visible, le GIF animé dans un bloc que le lecteur ouvre lui-même.
    const demo = html.slice(html.indexOf('<figure class="demo'), html.indexOf('</figure>', html.indexOf('<figure class="demo')));
    assert.match(demo, /<img src="\/portfolio\/opsight-demo\.png" alt="[^"]{40,}" width="1170" height="823" loading="lazy"/);
    assert.match(demo, /<details>\s*<summary>[^<]+<\/summary>\s*<img src="\/portfolio\/opsight-demo\.gif" alt="[^"]{20,}"[^>]* loading="lazy"/);
    assert.doesNotMatch(html, /mermaid/i);
  }
  const gif = readFileSync(new URL('../dist/opsight-demo.gif', import.meta.url));
  assert.equal(gif.subarray(0, 6).toString('latin1'), 'GIF89a');
  assert.ok(gif.length > 1_000_000 && gif.length < 5_000_000, `GIF de ${gif.length} octets`);
});

test('relay : projet personnel, chiffres du test de chaos tels que mesurés, limites écrites', () => {
  const flat = (html) => text(html).replace(/[\s\u00a0\u202f]+/g, ' ');
  for (const n of ['Projet personnel de démonstration', '1 000 demandes acceptées', '16,0 s', '122 ms', 'p50 36 ms, p95 122 ms, p99 175 ms, maximum 331 ms', '492 codes sont partis par SMS, 508 par WhatsApp, 0 par e-mail', '412 Precondition Failed', 'jamais appliqué', 'Seule la file est multi-cloud', 'jamais été appelé contre la vraie API']) assert.ok(flat(relayFr).includes(n), n);
  for (const n of ['Personal demonstration project', '1,000 accepted requests', '16.0 s', '122 ms', 'p50 36 ms, p95 122 ms, p99 175 ms, maximum 331 ms', '492 codes went by SMS, 508 by WhatsApp, 0 by email', '412 Precondition Failed', 'never applied', 'Only the queue is multi-cloud', 'never called against the real API']) assert.ok(flat(relayEn).includes(n), n);
  for (const html of [relayFr, relayEn]) {
    assert.match(html, /href="https:\/\/github\.com\/Oualid-coder\/relay"/);
    assert.equal((html.match(/class="chart-group"/g) ?? []).length, 3);
    assert.doesNotMatch(html, /mermaid/i);
  }
});

test('go-event-orders : quatre ADR liés, six preuves liées, aucun chiffre de performance', () => {
  for (const html of [geoFr, geoEn]) {
    const adr = [...html.matchAll(/href="(https:\/\/github\.com\/Oualid-coder\/go-event-orders\/blob\/main\/docs\/adr\/[^"]+)"/g)].map((m) => m[1]);
    assert.equal(new Set(adr).size, 4);
    assert.equal((html.match(/<article class="card incident"/g) ?? []).length, 4);
    assert.equal((html.match(/_test\.go"/g) ?? []).length, 6);
    assert.equal((html.match(/data-arch /g) ?? []).length, 2);
    // Seule durée citée : l'intervalle de scrutation par défaut du relais (une valeur de configuration).
    assert.doesNotMatch(text(html).replace(/250[\s\u00a0\u202f]ms/g, ''), /\d[\s\u00a0\u202f]?(ms|req\/s|rps)\b/);
    assert.doesNotMatch(html, /mermaid/i);
  }
});

test('comment je travaille : cinq habitudes, chacune avec un exemple lié', () => {
  for (const html of [fr, en]) {
    const section = html.slice(html.indexOf('<section id="methode"')).split('</section>')[0];
    assert.equal((section.match(/class="card flow-step"/g) ?? []).length, 5);
    assert.equal(extractLinks(section).length, 5);
  }
});

test('vérificateur d’offre : synonymes reconnus, mots voisins non confondus', () => {
  const ids = (r) => [r.matched.map((s) => s.id), r.missing.map((s) => s.id)];
  assert.deepEqual(ids(analyse('Golang, K8s, IaC, Postgres')), [['go', 'postgresql', 'kubernetes', 'terraform'], []]);
  assert.deepEqual(ids(analyse('JavaScript')), [['javascript'], []]);
  assert.deepEqual(ids(analyse('Java, C# et .NET')), [[], ['java', 'csharp']]);
  assert.deepEqual(ids(analyse('We go to market; react quickly to the rest. Vue d’ensemble du poste.')), [[], []]);
  assert.deepEqual(ids(analyse('Go, React, REST, Vue.js')), [['go', 'rest', 'react'], ['vue']]);
  assert.deepEqual(ids(analyse('Serveur MCP, RAG avec embeddings, evals et guardrails')), [['mcp', 'rag', 'llmeval'], []]);
  assert.deepEqual(ids(analyse('LLM et IA générative')), [[], ['llm']]);
  assert.deepEqual(ids(analyse('We evaluate candidates; a fragrance brand.')), [[], []]);
  assert.deepEqual(ids(analyse('')), [[], []]);
  assert.deepEqual(ids(analyse(undefined)), [[], []]);
});

test('vérificateur d’offre : chaque preuve pointe vers une ancre qui existe, dans les deux langues', () => {
  const ids = { '': [fr, en], 'relay/': [relayFr, relayEn], 'go-event-orders/': [geoFr, geoEn], 'opsight/': [opsightFr, opsightEn] };
  assert.equal(new Set(SKILLS.map((s) => s.id)).size, SKILLS.length);
  for (const s of SKILLS) {
    assert.equal(Boolean(s.proof), s.have, s.id);
    if (!s.proof) continue;
    for (const html of ids[s.proof.page]) assert.ok(extractIds(html).has(s.proof.hash), `${s.id} -> ${s.proof.page}#${s.proof.hash}`);
  }
});

test('vérificateur d’offre : aucun envoi réseau ni stockage dans le code, mention visible, trois exemples', () => {
  const source = readFileSync(new URL('../src/lib/offer.mjs', import.meta.url), 'utf8') + readFileSync(new URL('../src/components/Offer.astro', import.meta.url), 'utf8').split('<script>')[1];
  assert.doesNotMatch(source, /fetch\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource|localStorage|sessionStorage|indexedDB|document\.cookie|innerHTML|\.src\s*=|<form/);
  for (const html of [fr, en]) {
    const section = html.slice(html.indexOf('<section id="offre"')).split('</section>')[0];
    assert.match(text(section), /reste dans votre navigateur|stays in your browser/);
    assert.equal((section.match(/data-example="/g) ?? []).length, 3);
    assert.match(section, /<label class="offer-label" for="offer-text">/);
    assert.doesNotMatch(section, /<form/);
  }
});
