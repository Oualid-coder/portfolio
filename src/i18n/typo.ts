// Typographie française : espaces insécables, appliquées à tout le contenu FR.
const NBSP = '\u00a0';
const THIN = '\u202f';

export function typoString(s: string): string {
  return s
    .replace(/ ([;?!])/g, `${THIN}$1`)
    .replace(/ ([:%»])/g, `${NBSP}$1`)
    .replace(/« /g, `«${NBSP}`)
    .replace(/(\d) (?=\d{3}(?!\d))/g, `$1${THIN}`)
    .replace(/(\d) (?=\p{L})/gu, `$1${NBSP}`);
}

export function typo<T>(value: T): T {
  if (typeof value === 'string') return typoString(value) as T;
  if (Array.isArray(value)) return value.map(typo) as T;
  if (value && typeof value === 'object') {
    // Les identifiants, liens et clés techniques ne sont pas du texte affiché.
    const skip = new Set(['id', 'repo', 'live', 'href', 'hreflang', 'lang', 'path', 'tier', 'kind', 'links']);
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, skip.has(k) && typeof v !== 'object' ? v : k === 'links' ? v : typo(v)])) as T;
  }
  return value;
}
