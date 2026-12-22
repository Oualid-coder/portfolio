// Texte avec un peu de code en ligne : `ceci` devient <code>ceci</code>, le reste est échappé.
const escape = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

export function rich(s: string): string {
  return escape(s).replace(/`([^`]+)`/g, '<code>$1</code>');
}
