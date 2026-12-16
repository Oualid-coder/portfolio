// Vérifie les liens du site construit (dist/). Sans dépendance.
//   node scripts/check-links.mjs            liens internes, ancres, mailto + liens externes
//   node scripts/check-links.mjs --offline  sans appel réseau
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const BASE = '/portfolio';
// Sites qui refusent les robots sans que le lien soit mort (LinkedIn répond 999).
const BOT_BLOCKED = new Set([403, 429, 999]);

const walk = (dir) =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : p.endsWith('.html') ? [p] : [];
  });

export function extractLinks(html) {
  // href, src et contenu des balises og:image / canonical.
  const out = [];
  for (const m of html.matchAll(/\s(?:href|src)="([^"]+)"/g)) out.push(m[1]);
  return out.map((l) => l.replaceAll('&amp;', '&'));
}

export function extractIds(html) {
  return new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
}

export function resolveInternal(link) {
  // '/portfolio/en/#x' -> { file: 'en/index.html', hash: 'x' } ; null si hors base.
  const [path, hash = ''] = link.split('#');
  if (path !== BASE && !path.startsWith(`${BASE}/`)) return null;
  let rel = path.slice(BASE.length).replace(/^\//, '');
  if (rel === '' || rel.endsWith('/')) rel += 'index.html';
  return { file: rel, hash };
}

export function checkLocal(root = ROOT) {
  const errors = [];
  const external = new Set();
  for (const file of walk(root)) {
    const html = readFileSync(file, 'utf8');
    const ids = extractIds(html);
    const where = file.slice(root.length + 1);
    for (const link of extractLinks(html)) {
      if (link.startsWith('#')) {
        if (link.length > 1 && !ids.has(link.slice(1))) errors.push(`${where}: ancre absente ${link}`);
      } else if (link.startsWith('mailto:')) {
        if (!/^mailto:[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(link)) errors.push(`${where}: mailto invalide ${link}`);
      } else if (/^https?:\/\//.test(link)) {
        const self = link.match(/^https:\/\/oualid-coder\.github\.io(\/.*)$/);
        if (self) {
          const t = resolveInternal(self[1]);
          if (!t || !existsSync(join(root, t.file))) errors.push(`${where}: URL absolue sans fichier ${link}`);
        } else external.add(link);
      } else if (link.startsWith('/')) {
        const t = resolveInternal(link);
        if (!t) errors.push(`${where}: lien hors de ${BASE}/ ${link}`);
        else if (!existsSync(join(root, t.file))) errors.push(`${where}: fichier absent ${link}`);
        else if (t.hash && t.file.endsWith('.html') && !extractIds(readFileSync(join(root, t.file), 'utf8')).has(t.hash))
          errors.push(`${where}: ancre absente ${link}`);
      } else errors.push(`${where}: lien relatif non géré ${link}`);
    }
  }
  return { errors, external: [...external].sort() };
}

async function checkExternal(urls) {
  const errors = [];
  const warnings = [];
  await Promise.all(
    urls.map(async (u) => {
      try {
        const res = await fetch(u, { redirect: 'follow', signal: AbortSignal.timeout(15000), headers: { 'user-agent': 'link-check' } });
        if (res.ok) console.log(`  ok   ${res.status} ${u}`);
        else if (BOT_BLOCKED.has(res.status)) warnings.push(`${res.status} (robots refusés, à ouvrir à la main) ${u}`);
        else errors.push(`${res.status} ${u}`);
      } catch (e) {
        errors.push(`${e.name} ${u}`);
      }
    }),
  );
  return { errors, warnings };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { errors, external } = checkLocal();
  console.log(`Liens internes : ${errors.length ? 'ERREURS' : 'ok'}`);
  let warnings = [];
  if (!process.argv.includes('--offline')) {
    console.log(`Liens externes : ${external.length}`);
    const ext = await checkExternal(external);
    errors.push(...ext.errors);
    warnings = ext.warnings;
  }
  warnings.forEach((w) => console.log(`  avert. ${w}`));
  errors.forEach((e) => console.error(`  ERREUR ${e}`));
  process.exit(errors.length ? 1 : 0);
}
