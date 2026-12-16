// Tous les liens internes passent par ici : le site est servi sous /portfolio/.
const base = import.meta.env.BASE_URL.replace(/\/$/, '');
const site = (import.meta.env.SITE ?? '').replace(/\/$/, '');

export function url(path = ''): string {
  return `${base}/${path.replace(/^\//, '')}`;
}

export function absolute(path = ''): string {
  return `${site}${url(path)}`;
}
