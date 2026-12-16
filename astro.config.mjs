import { defineConfig } from 'astro/config';

// Site de projet GitHub Pages : https://oualid-coder.github.io/portfolio/
export default defineConfig({
  site: 'https://oualid-coder.github.io',
  base: '/portfolio',
  trailingSlash: 'always',
  build: { inlineStylesheets: 'always' },
  devToolbar: { enabled: false },
});
