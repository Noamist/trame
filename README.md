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
- **Lieux** : plusieurs cartes du récit par projet (nom, description et ambiance : côte et mer, campagne, ville, intérieur, parchemin), chacune avec ses propres épingles déplaçables. Un lieu créé est posé sur la carte active ; on peut ajouter un lieu existant à une carte ou l’en retirer sans supprimer sa fiche. Les **liens entre lieux** (route, proximité, passage, séparation, autre, avec étiquette facultative) se créent par la fiche d’un lieu, par un clic sur un lien de la carte ou en mode « Relier deux lieux » en deux clics ; ils s’affichent sur toutes les cartes où les deux lieux sont placés. Fiche de lieu (type, accroche, description, ambiance, image, couleur) avec la liste de ses liens, galerie filtrable, liens vers les personnages, les scènes et les événements.
- **Chronologie** : frise verticale filtrable et vue « Ordre du récit » pour comparer temps de l’histoire et temps du lecteur.
- **Carnet de notes** : notes couleur papier, épinglage, catégories, recherche, association à un chapitre ou à un personnage.
- **Partage en images** : génère une image PNG (1200 × 1500 px) par catégorie (projet, trame narrative, personnages, lieux, chronologie, carnet de notes) et une image par carte (chaque scène, personnage, lieu, événement, note). Sélection multiple, téléchargement d’une image ou de la sélection entière en ZIP, partage natif sur les appareils compatibles. Les catégories longues sont découpées en plusieurs pages.
- **Partage en lecture seule avec codes** : crée un lien vers le site ou un fichier de lecture qui affiche le projet en lecture seule, avec tout ou partie du contenu masqué par des codes. Le lecteur découvre les informations petit à petit en entrant les codes fournis par l’auteur, sans jamais pouvoir modifier le projet.
  - **Par fichier (images d’origine)** : dans le panneau « Lecture seule », l’onglet « Fichier » produit `trame-lecture-<projet>.json`. Ce fichier contient tout le projet, les images importées telles quelles (sans recompression) et les codes et verrous. Le lecteur l’importe dans Trame (bouton « Importer » de l’écran d’accueil ou de la barre latérale) : la lecture seule s’ouvre directement, avec les mêmes codes, sans modifier ses projets locaux. La taille du fichier n’est pas limitée par celle d’une messagerie ; comme pour le lien, les contenus verrouillés sont présents dans le fichier et les codes les cachent à l’affichage. Le fichier importé reste ouvert après un rechargement de la page ; le bouton « Quitter » referme la lecture et efface ce document conservé.
  - **Ce qui peut être verrouillé** : une section entière (vue d’ensemble, trame narrative, personnages, lieux, chronologie, carnet de notes), une carte précise (scène, personnage, lieu, événement, note) ou un champ sensible (synopsis, résumé d’une scène, description, motivation, secret ou arc d’un personnage, description ou ambiance d’un lieu, description d’un événement, contenu d’une note).
  - **Codes** : chaque contenu peut être associé à un ou plusieurs codes depuis une liste dépliante à cases à cocher ; le premier code trouvé par le lecteur suffit à révéler ce contenu. Un même code coché sur beaucoup de contenus, ou le bouton « Tout associer » de sa fiche, en fait un code majeur qui débloque tous les contenus verrouillés ; l’auteur peut ensuite décocher ce code sur une ligne précise pour garder ce contenu fermé. Les niveaux restent imbriqués (section, carte, champ) : un contenu n’est visible que si ses niveaux parents sont ouverts et si l’un de ses propres codes est trouvé. Les codes sont générés au format `XXX-XXX` (sans caractères ambigus), modifiables, et comparés sans tenir compte des majuscules, accents, espaces ni tirets. Les codes sans contenu associé ne sont pas inclus dans le lien.
  - **Côté lecteur** : le lien s’ouvre sur `index.html#lecture=…`. Le lecteur voit un badge « Lecture seule » et un bouton « Déverrouiller » ; les contenus cachés n’apparaissent jamais dans la page avant leur code (titres, noms et textes compris). Les codes trouvés sont mémorisés dans le navigateur pour ce lien ; « Tout reverrouiller » efface cette progression. Dans la section Lieux, le lecteur retrouve les cartes du projet (onglets), les épingles illustrées des lieux visibles et les liens entre deux lieux visibles ; un lieu verrouillé et ses liens restent masqués. Les liens de lecture créés avant la v1.4.0 (projet en schéma 2, sans cartes) s’ouvrent avec la carte par défaut.
  - **Images** : les images importées (couvertures, scènes, personnages, lieux, événements) sont incluses dans le lien et dans le fichier de lecture par défaut et s’affichent dans toutes les sections du lecteur, y compris sur les épingles des cartes. Pour raccourcir le lien, elles sont recopiées en WebP à la taille utile dans le lecteur (avatars 192 px, fiches 560 à 640 px au plus), puis réduites progressivement tant que le lien dépasse environ 60 000 caractères (sous la limite de 65 536 d’une messagerie courante) ; le projet d’origine n’est pas modifié et le panneau indique la taille gagnée. Dans le fichier de lecture, elles sont conservées telles quelles, sans recompression. Une image absente ou qui ne se charge pas laisse place à l’illustration de remplacement (dessin, couverture dessinée ou initiales). La case « Inclure les images importées » permet de retirer entièrement les images importées pour obtenir un lien encore plus court. Les images distantes ou relatives (comme celles de la démo) restent toujours incluses. Au-delà de 60 000 caractères, un avertissement signale un lien long ; au-delà de 2 millions, il prévient que les navigateurs ne peuvent plus l’ouvrir.
  - **Stockage** : la configuration des codes et verrous est enregistrée par projet dans `trame.reader-config.v1` ; les codes déverrouillés par le lecteur sont stockés par empreinte de lien dans `trame.reader.v1`. Cette configuration ne fait pas partie du format du projet : `SCHEMA_VERSION` reste inchangé.
  - **Sur téléphone** : le panneau de partage et le lecteur tiennent dans les écrans étroits (onglets sur une ligne, en-tête compact, actions de partage collantes en bas, liste dépliante des codes dégagée du pied, cibles tactiles agrandies). Le bouton « Déverrouiller » reste entier dès 320 px ; à l’horizontale, l’en-tête du partage se réduit et le compte rendu d’un code trouvé reste visible.
- **Export et import par éléments** : le bouton « Exporter » de la barre latérale ouvre une fenêtre où l’on coche ce que le fichier JSON doit contenir : Trame narrative (actes et scènes), Personnages, Lieux, Chronologie, Carnet de notes. Tout est coché par défaut : on obtient alors l’export complet classique (`trame-<projet>.json`), liens entre personnages, cartes des lieux et liens entre lieux compris. Si l’on décoche des éléments, le fichier `trame-<projet>-<éléments>.json` ne contient que ceux qui restent, avec leurs liens bruts et les noms des personnages, lieux et scènes cités (`refs`) ; le titre, le genre, le résumé et la couverture du projet sont toujours repris.
- **Import symétrique** : les pages Trame narrative, Personnages, Lieux, Chronologie et Carnet de notes ont chacune un bouton « Importer ». Il lit un export Trame (`.json`, toutes versions, complet ou partiel) et propose les éléments présents dans le fichier, celui de la page étant coché par défaut ; on peut en cocher d’autres. Les éléments cochés sont ajoutés au projet actif, avec leurs images et attributs : les doublons de même nom (personnages, lieux) ou de même titre (scènes, événements, notes) sont ignorés ; les scènes retrouvent leur acte par son titre (un acte absent est ajouté), les liens vers les personnages, lieux et scènes sont rattachés par nom aux éléments du projet ou importés en même temps (un lien sans correspondance est retiré), les nouveaux lieux sont posés sur la carte active et les nouveaux personnages dans le graphe. Les éléments importés font partie du projet : ils sont enregistrés automatiquement et compris dans son export JSON. Le bouton « Importer » de la barre latérale continue d’ouvrir un fichier comme nouveau projet (ou un fichier de lecture seule). Les fichiers de lecture (`trame-reader`) sont refusés par l’import par éléments.
- **Multi-projets** : création, modification, suppression, import et export JSON, sauvegarde automatique dans le stockage local du navigateur.
- **Langues** : interface en français, traduction espagnole facultative (Weglot, voir plus bas).

## Compatibilité des versions (exports, imports, sauvegardes)

Le format des données est versionné (`SCHEMA_VERSION`, actuellement **3**) et toutes les évolutions passent par `src/lib/migrations.ts`.

Principe :

1. **Chaque export** contient `format: "trame-project"`, `version` (version du format), `appVersion` (version du logiciel) et le projet avec son `schemaVersion`.
2. **Chaque import** détecte la version du fichier, applique les étapes de migration manquantes de la version détectée jusqu’à la version courante, puis normalise les données.
3. **Le filet de sécurité** (`sanitizeProject`) complète les champs absents, borne les valeurs et retire les liens cassés. Il sait lire un fichier abîmé ou issu d’une version plus récente sans planter.
4. **Le stockage local** est relu avec le même pipeline : une sauvegarde écrite par une ancienne version est migrée à l’ouverture, sans perte.

Exemples garantis :

- Un export **v1** (sans lieux) s’importe dans la version actuelle. Les lieux saisis à la main dans les scènes et les événements deviennent automatiquement des fiches lieux liées.
- Un export **v2** (lieux avec position `x`/`y`, sans cartes) est migré sans perte : chaque lieu devient une épingle de la carte par défaut « Carte du récit », à sa position d’origine. C’était aussi le format des sauvegardes locales écrites par la version 1.3.0.
- Un export **v3** (cartes multiples et liens entre lieux) se réimporte à l’identique (aller-retour fidèle).
- Un export **partiel** est un export v3 dont l’en-tête ajoute `sections` (éléments cochés) et `refs` (noms des personnages, lieux et scènes cités) ; les autres tableaux sont vides. Il se relit par l’import par éléments, qui utilise `refs` pour rattacher les liens par nom. Un logiciel plus ancien qui l’ouvre comme un projet classique y voit simplement un projet dont les sections non exportées sont vides. Un export complet n’a ni `sections` ni `refs`.
- Un export d’une **version future** (ex. v99) est adapté avec les champs connus ; l’utilisateur est prévenu que le fichier vient d’une version plus récente.
- Un ancien projet **brut** (sans en-tête) ou un export sans numéro de version reste lisible.
- Les exports v3 restent lisibles par la version 1.3.0 du logiciel, qui ignore simplement les cartes et les liens entre lieux (les fiches lieux restent intactes).

Pour faire évoluer le format : incrémenter `SCHEMA_VERSION`, ajouter l’étape de migration `N → N+1` dans `MIGRATIONS`, compléter `sanitizeProject`, puis ajouter un test dans `scripts/test-schema.mjs`. Ne jamais modifier une étape déjà publiée.

```bash
npm test   # vérifie les migrations, imports, exports, l’export et l’import par éléments, la restauration du stockage et le partage lecture seule
```

## Partage en lecture seule (détails techniques)

- **Aucun serveur** : le projet entier est encodé dans le fragment de l’adresse (`#lecture=<jeton>`). Le jeton commence par `1`, puis `z` (JSON compressé avec `deflate-raw` via `CompressionStream`) ou `r` (JSON brut en repli), suivi du contenu en base64url. Le fragment n’est jamais envoyé au serveur.
- **Format du colis** (`trame-reader`, version 2) : `{ format, version, appVersion, schemaVersion, sharedAt, project, codes, locks }`. À l’ouverture, le projet est nettoyé par le même `sanitizeProject` que les imports. Taille décompressée limitée à 32 Mo.
- **Verrous** : `{ type: 'category', category }`, `{ type: 'card', kind, id }` ou `{ type: 'field', kind, id, field }`. Un verrou de catégorie couvre ses cartes et leurs champs ; un verrou de carte couvre ses champs. Un même contenu peut avoir plusieurs verrous, un par code : il s’ouvre dès que l’un de ces codes est trouvé (OU entre les codes d’un même niveau), tandis que les niveaux restent imbriqués (ET). Les liens et fichiers v1 (un seul code par contenu, une entrée par verrou) restent lisibles ; un lecteur plus ancien qui ouvre un colis v2 garde le premier verrou de chaque contenu.
- **Images du lien** : `optimizeReaderProject` (`src/lib/readerImages.ts`) recopie les images bitmap importées (couverture, scènes, personnages, lieux, événements) en WebP pour le lien seulement, avec un budget calculé pour viser `READER_LINK_TARGET_LENGTH` (60 000 caractères). Le colis reste au format `trame-reader` (version 2) avec des data URLs : les anciens liens et fichiers (v1) restent lisibles, et un lecteur plus ancien conserve le premier code de chaque contenu.
- **Fichier de lecture** : même colis `trame-reader` (version 2, projet en schéma courant) sérialisé en JSON sans compression, nommé `trame-lecture-<projet>.json` (`readerFileName`). Les images importées y restent des data URLs d’origine, sans recompression. À l’import, le fichier est reconnu par `isReaderFilePayload` (`format === 'trame-reader'`) avant l’import de projet, validé par `parseReaderPayload`, puis ouvert dans `ReaderApp` avec `initialPayload` et `onExit`, sans être ajouté aux projets locaux. Les codes trouvés sont mémorisés par empreinte du fichier (`fingerprintToken`). Le document importé est conservé dans IndexedDB (base `trame-reader`, magasin `documents`, clé `current`) et signalé par le repère `trame.reader-document.v1` dans `localStorage` ; au démarrage, `loadReaderDocument` le restitue et `ReaderApp` se rouvre directement, codes trouvés compris. « Quitter » efface le document (`clearReaderDocument`). Un lien `#lecture=` reste prioritaire.
- **Codec** : `encodeReaderPayload`, `decodeReaderPayload`, `parseReaderPayload`, `parseReaderHash`, `buildReaderUrl` dans `src/lib/reader.ts`. Le routage `#lecture=` se fait dans `src/main.tsx` et charge `ReaderApp` en différé ; un fichier de lecture importé charge le même `ReaderApp` depuis `src/App.tsx`.
- **Tests** : `scripts/test-reader.mjs` (normalisation et génération des codes, nettoyage de la configuration, verrous multiples pour un même contenu et codes majeurs, compatibilité des colis v1, aller-retour du lien compressé et brut, aller-retour du fichier de lecture avec les images d’origine, verrous et héritage, descriptions, images).

## Données personnelles et sauvegarde

- Les projets sont stockés dans le `localStorage` du navigateur (clé `trame.workspace.v1`). Aucun serveur ne reçoit vos textes.
- Un lien de lecture seule contient le projet dans son fragment (`#lecture=…`) : il n’est jamais envoyé à un serveur, mais toute personne qui possède le lien peut lire le projet (les contenus verrouillés restent dans le lien, protégés par leur code et masqués à l’affichage jusqu’au déverrouillage).
- Un fichier de lecture (`trame-lecture-….json`) contient tout le projet et les images d’origine : envoyez-le uniquement aux personnes de confiance. Comme pour le lien, les contenus verrouillés sont dans le fichier et les codes les cachent à l’affichage jusqu’au déverrouillage. Le dernier fichier de lecture importé est conservé dans le stockage du navigateur (IndexedDB) pour rouvrir la lecture après un rechargement ; le bouton « Quitter » l’efface.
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
  components/   BookCover, ExportModal, MapBackdrop, PlaceArt, ProjectModal, ReaderSharePanel, SectionImportModal, ShareModal, Sidebar, TensionChart, ui
  reader/       ReaderApp.tsx (application de lecture seule affichée par les liens #lecture= ou les fichiers de lecture)
  reader.css    styles du partage en lecture seule et de la vue lecteur
  lib/          constants, demo, exportSections, migrations, reader (partage + codes), readerDocument, readerImages, sectionImport, share, utils
public/         favicon, portraits de démonstration, traductions générées
scripts/        test-schema.mjs (compatibilité), test-reader.mjs (partage lecture seule), test-section-import.mjs (export et import par éléments)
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
