# Portfolio — Oualid Najah

Site statique bilingue (français, anglais) : présentation, étude de cas anonymisée,
projets, compétences, parcours, contact.

## Stack

- [Astro](https://astro.build) 7.4.14, sortie statique, aucune dépendance à l'exécution
- Polices Geist et Geist Mono auto-hébergées
- Trois petits scripts côté navigateur : terminal animé, schéma d'architecture, boutons du carrousel

## Arborescence

```
src/i18n/fr.ts, en.ts     tout le contenu, une langue par fichier
src/components/           Page, Terminal, Architecture, Incident, Projects
src/layouts/Base.astro    <head>, SEO, Open Graph
src/styles/global.css     thème
public/                   CV PDF, image de partage, icônes, robots.txt, sitemap.xml
scripts/                  vérification des liens, Lighthouse, captures, fichiers dérivés
tests/                    tests sur le site construit
```

## Commandes

Node 22.23.4 ou plus récent.

```sh
npm ci                    # installation (aucun script d'installation n'est exécuté)
npm run dev               # développement : http://localhost:4321/portfolio/
npm run build             # construit dist/
npm test                  # tests sur dist/ (liens internes, dates, chiffres, projets, SEO)
npm run check:links       # liens internes + liens externes
sh scripts/lighthouse.sh  # Lighthouse CI, seuil 95 sur les 4 axes
```

Fichiers dérivés (CV PDF, image Open Graph, icônes), à régénérer après modification de
`scripts/assets/*.html` ou de `public/favicon.svg` ; demande Chrome en local :

```sh
sh scripts/make-assets.sh
```

Captures par section et contrôles clavier, avec `npx astro preview` lancé à côté :

```sh
node scripts/capture.mjs /chemin/de/sortie
```

## Modifier le contenu

Tout le texte est dans `src/i18n/fr.ts` et `src/i18n/en.ts`, qui doivent garder la même
structure (un test le vérifie). Un projet sans `repo` affiche « Code privé » à la place du lien ;
`live` ajoute un lien vers le site en ligne.

## Déploiement

GitHub Pages, par le workflow `.github/workflows/pages.yml` : chaque push sur `main` construit,
teste et audite le site, puis le publie si le dépôt est public.
