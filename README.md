# Trame — Atelier de roman

**Trame** est un atelier visuel pour construire l’histoire d’un roman : trame narrative, cartes personnages et liens, lieux, chronologie, carnet de notes. Tout se passe dans le navigateur, sans compte, et les projets restent enregistrés sur l’appareil.

## Liens

- **Lien permanent (GitHub Pages)** : https://noamist.github.io/trame/
- **Miroir (Freebuff Sites)** : https://trame-atelier-de-roman-w6llch.freebuff.site/
- **Code source** : https://github.com/Noamist/trame

Les deux adresses servent le même build. Elles restent stables à chaque mise à jour : seul le contenu est remplacé.

## Fonctionnalités

- **Vue d’ensemble** : couverture, synopsis, statistiques, courbe de tension, feuille de route, personnages clés, notes récentes, jalons et guide de démarrage en cinq gestes.
- **Trame narrative** : plateau par actes avec glisser-déposer, scènes détaillées (résumé, statut, intensité, point de vue, personnages, lieu, image), courbe narrative interactive.
- **Personnages** : graphe relationnel SVG (nœuds déplaçables, liens étiquetés), galerie de cartes, recherche, fiches complètes avec portrait.
- **Lieux** : carte du récit avec épingles déplaçables, fiche de lieu (type, accroche, description, ambiance, image, couleur), galerie filtrable, liens vers les personnages, les scènes et les événements.
- **Chronologie** : frise verticale filtrable et vue « Ordre du récit » pour comparer temps de l’histoire et temps du lecteur.
- **Carnet de notes** : notes couleur papier, épinglage, catégories, recherche, association à un chapitre ou à un personnage.
- **Partage en images** : génère une image PNG (1200 × 1500 px) par catégorie (projet, trame narrative, personnages, lieux, chronologie, carnet de notes) et une image par carte (chaque scène, personnage, lieu, événement, note). Sélection multiple, téléchargement d’une image ou de la sélection entière en ZIP, partage natif sur les appareils compatibles. Les catégories longues sont découpées en plusieurs pages.
- **Multi-projets** : création, modification, suppression, import et export JSON, sauvegarde automatique dans le stockage local du navigateur.
- **Langues** : interface en français, traduction espagnole facultative (Weglot, voir plus bas).

## Compatibilité des versions (exports, imports, sauvegardes)

Le format des données est versionné (`SCHEMA_VERSION`, actuellement **2**) et toutes les évolutions passent par `src/lib/migrations.ts`.

Principe :

1. **Chaque export** contient `format: "trame-project"`, `version` (version du format), `appVersion` (version du logiciel) et le projet avec son `schemaVersion`.
2. **Chaque import** détecte la version du fichier, applique les étapes de migration manquantes de la version détectée jusqu’à la version courante, puis normalise les données.
3. **Le filet de sécurité** (`sanitizeProject`) complète les champs absents, borne les valeurs et retire les liens cassés. Il sait lire un fichier abîmé ou issu d’une version plus récente sans planter.
4. **Le stockage local** est relu avec le même pipeline : une sauvegarde écrite par une ancienne version est migrée à l’ouverture, sans perte.

Exemples garantis :

- Un export **v1** (sans lieux) s’importe dans la version actuelle. Les lieux saisis à la main dans les scènes et les événements deviennent automatiquement des fiches lieux liées.
- Un export **v2** se réimporte à l’identique (aller-retour fidèle).
- Un export d’une **version future** (ex. v99) est adapté avec les champs connus ; l’utilisateur est prévenu que le fichier vient d’une version plus récente.
- Un ancien projet **brut** (sans en-tête) ou un export sans numéro de version reste lisible.
- Les exports v2 restent lisibles par une ancienne version du logiciel, qui ignore simplement les champs qu’elle ne connaît pas.

Pour faire évoluer le format : incrémenter `SCHEMA_VERSION`, ajouter l’étape de migration `N → N+1` dans `MIGRATIONS`, compléter `sanitizeProject`, puis ajouter un test dans `scripts/test-schema.mjs`. Ne jamais modifier une étape déjà publiée.

```bash
npm test   # vérifie les migrations, imports, exports et la restauration du stockage
```

## Données personnelles et sauvegarde

- Les projets sont stockés dans le `localStorage` du navigateur (clé `trame.workspace.v1`). Aucun serveur ne reçoit vos textes.
- Chaque navigateur possède son propre stockage : pour changer d’appareil ou d’adresse, utilisez **Exporter** puis **Importer** dans l’application.
- Le projet de démonstration « Les Lanternes de Valmore » est créé à la première ouverture s’il n’existe aucune sauvegarde.

## Développement

Prérequis : Node.js 20 ou plus récent.

```bash
npm install
npm run dev      # serveur de développement sur http://localhost:3000
npm run build    # vérification TypeScript + build de production dans dist/
npm test         # tests de compatibilité des formats
npm run preview  # sert le build de production
```

Stack : React 19, TypeScript, Vite 8, CSS sur mesure, lucide-react, Fontsource (Fraunces + Manrope). Aucun framework CSS.

## Structure

```
index.html
src/
  App.tsx, main.tsx, store.tsx, types.ts, index.css
  pages/        Overview, Story, Characters, Places, Timeline, Notes
  components/   BookCover, PlaceArt, ProjectModal, ShareModal, Sidebar, TensionChart, ui
  lib/          constants, demo, migrations, share, utils
public/         favicon, portraits de démonstration, traductions générées
scripts/        test-schema.mjs (tests de compatibilité)
docs/           build statique publié par GitHub Pages
sites.manifest.json, sites/   déploiement Freebuff Sites
```

## Traduction (facultatif)

L’application est écrite en français. Une traduction espagnole est générée au build par `@weglot/translate-react` lorsque la variable `WEGLOT_API_KEY` est définie (fichier `.env.local`, jamais versionné ; voir `.env.example`). Sans clé, le site fonctionne normalement en français uniquement dans le développement local ; les traductions déjà générées sont incluses dans `docs/translations/`.

## Déploiement

- **GitHub Pages** : le dossier `docs/` contient le build de production (base relative `./`, `.nojekyll` inclus). Pages est configuré sur la branche `main`, dossier `/docs`.
- **Freebuff Sites** : `sites.manifest.json` décrit un Worker qui sert `dist/` (avec repli sur `index.html`), `sites/worker.js` contient le Worker, `sites/site.json` rappelle l’identifiant du site et les adresses.

```bash
npm run build
rm -rf docs && cp -r dist docs && touch docs/.nojekyll
```

## Crédits

- Portraits de démonstration : photos Unsplash intégrées dans `public/images/` (Élise, Tobias, Maud).
- Couvertures, cartes de lieux et illustrations : dessinées en SVG dans le code, sans ressource externe.
- Polices : Fraunces et Manrope (SIL Open Font License), via Fontsource.
