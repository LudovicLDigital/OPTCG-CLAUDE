# OPTCG Collection

App personnelle pour le **One Piece Card Game** : gérer sa collection et voir, pour chaque deck, le pourcentage de cartes possédées et la liste des manquantes.

- Fonctionne sur iPhone, Mac et Windows : c'est une **PWA**, un site installable comme une app, qui marche hors ligne.
- **100 % local** : la collection et les decks restent dans le navigateur (IndexedDB). Aucun serveur, aucun compte, aucun coût.
- Hébergée gratuitement sur GitHub Pages. La base de cartes est mise à jour chaque nuit depuis la liste officielle de Bandai.

## Installer l'app

- **iPhone** : ouvrir l'URL dans Safari → bouton Partager → « Sur l'écran d'accueil ».
- **Mac / Windows** : ouvrir l'URL dans Chrome ou Edge → icône « Installer » dans la barre d'adresse.

Les données ne sont pas partagées entre appareils (pas encore de synchro) : utilise Réglages → Exporter / Importer une sauvegarde pour les transférer.

## Fonctionnalités (V1)

- **Collection** : recherche par nom, code ou type ; filtres couleur, extension, catégorie ; complétion de l'extension sélectionnée (cartes, playsets, filtre « manquantes seulement », copie des manquantes au format Wants Cardmarket) ; « Voir mon bulk » (cartes en plus de 4 exemplaires, valeur et liste à copier) ; boutons +/− ; affichage grille d'images ou liste compacte ; parallèles affichables.
- **Scan à la caméra** (Collection → Scanner) : on cadre toute la carte, l'app lit le code imprimé en bas à droite (ex. `OP05-119`) avec un OCR qui tourne sur l'appareil (Tesseract, hors ligne une fois chargé), puis on touche la version possédée (base ou parallèle) pour l'ajouter ; scan en rafale, annulation, saisie du code à la main en secours, lampe si le téléphone la propose.
- **Import texte** (collection ou deck), une carte par ligne ou séparée par des virgules :
  `1xEB05-010` · `4x OP01-001 Luffy` · `4 OP01-001` · `OP01-001 x4` · `OP01-001:4` · liens Egman `…?deck=OP18-060:1,OP18-084:4` · liens de partage OPlayTCG `oplaytcg.com/deck-builder?d=…` · parallèles `OP01-001_p1`.
- **Decks** : création à partir d'une liste ou d'un deck vide, ajout de cartes par recherche (filtrée sur les couleurs du leader, 4 exemplaires max), leader détecté automatiquement, complétion par exemplaire (leader compris, une parallèle compte comme la carte de base), cartes manquantes, pastille « ! » si la carte est aussi dans un autre deck (rouge si tu n'en as pas assez pour tous).
- **Suggestions** : decks bien classés en tournoi, mis à jour chaque nuit et triés par complétion avec ta collection. Trois sources : top 8 des grands tournois (Egman, 60 jours), premier quart des tournois en ligne et en boutique de Limitless (5 meilleurs decks par leader, 30 jours, y compris les leaders peu joués) et tournois locaux de One Piece Top Decks (boutiques, Standard Battle, championnats, régionaux, 60 jours). Filtres : seuil de complétion, couleur, source, « Hors méta » (leader joué par moins de 4 % des joueurs sur Limitless) ; enregistrement en un clic dans tes decks.
- **Valeur** : valeur de la collection au prix Cardmarket (euros, mis à jour chaque nuit), filtre par extension, tri par valeur totale ou prix unitaire.
- **Marché** : top 10 des hausses et des baisses sur 7 ou 30 jours (Cardmarket en euros ou TCGplayer en dollars), limité aux cartes populaires : jouées dans au moins 2 % des decks Limitless des 30 derniers jours, ou cartes de collection d'au moins 30 € ; communes, peu communes et rares de base ignorées (leurs parallèles comptent), prix minimum 3 €. Recherche de n'importe quelle carte et fiche avec graphes de prix (1 mois, 3 mois, 1 an, tout), prix bas, moyennes 1/7/30 jours, plus haut et plus bas de la période. Historique Cardmarket construit nuit après nuit ; historique TCGplayer rattrapé depuis février 2024 via les archives TCGCSV.
- **Tournois** : saisie de tes tournois en boutique (leader joué, leader adverse, victoire/défaite/nul, premier ou second à chaque ronde) ; bilan global et par leader, matchups du meilleur au pire, conseil premier/second.
- **Résultats hors tournoi** (« Saisir des résultats », depuis la fiche leader ou l'onglet Tournois) : saisie en lot des parties au simulateur ou d'entraînement, une ligne par leader adverse avec le nombre de victoires et de défaites, séparées ou non en premier/second ; collage d'une liste (`OP11-041 7-3`, `Nami 1er 4-1`, `OP09-042 4-1 3-2` = premier puis second). Section **Mes matchups** de la fiche leader : filtres Tout / Tournois / Hors tournoi et 7 j / 30 j / 3 mois / tout, taux de victoire par adversaire avec détail premier/second et comparaison au taux mondial, bilan semaine par semaine, conseil premier/second.
- **Stats du leader** (depuis un deck, une suggestion ou les tournois) : effet en français ; sur les tournois mondiaux des 30 derniers jours (Limitless) part de méta, taux de victoire, présence dans le top 25 %, matchups du meilleur au pire, meilleurs résultats et cartes les plus jouées (avec ce que tu possèdes), deck à créer en un clic ; conversion en phase finale sur les grands tournois (Egman) ; tes propres résultats.
- **Export** : decklist au format simulateur (`4xOP01-001`) et liste des manquantes au format Wants de Cardmarket.
- **Synchronisation** (optionnelle) : connexion par e-mail et mot de passe dans Réglages ; collection, decks et tournois se synchronisent entre appareils (Supabase, une sauvegarde par compte, la modification la plus récente gagne). L'app reste utilisable hors ligne. Schéma de la base : `supabase/schema.sql`.
- **Sauvegarde** : export et import d'un fichier JSON, fusionné par date de modification.

## Stack technique

| Besoin | Choix | Pourquoi |
| --- | --- | --- |
| UI | React 19 + TypeScript | Ce que tu connais de React Native, côté web |
| Outil de build | Vite | Remplace Webpack/Metro, démarrage instantané |
| App installable / hors ligne | vite-plugin-pwa (Workbox) | Génère le service worker et le manifeste |
| Stockage local | Dexie (IndexedDB) | Base locale avec requêtes « live » qui rafraîchissent l'UI |
| Navigation | React Router (HashRouter) | Marche sur GitHub Pages sans configuration serveur |
| Tests | Vitest | Même API que Jest |

### Prêt pour une synchro future

Chaque ligne stockée porte `updatedAt`, et les decks ont un identifiant unique (UUID) et une suppression « douce » (`deletedAt`). Une synchro (par exemple un fichier dans le dossier d'app caché de Google Drive) pourra fusionner les appareils en gardant la version la plus récente, comme le fait déjà l'import de sauvegarde (`src/lib/db.ts`).

## Développement

```bash
npm install
npm run cards:sample && npm run meta:sample && npm run prices:sample && npm run market:sample && npm run limitless:sample && npm run decks:sample   # petit jeu de cartes et de decks de test (ou `npm run cards` pour la vraie base, ~2 min)
npm run dev            # http://localhost:5173
npm test
npm run build
```

### Organisation

```
scripts/fetch-cards.mjs     récupère la liste officielle → public/data/cards.json
scripts/parse-cardlist.mjs  analyse le HTML du site officiel (testé)
scripts/copy-ocr.mjs        copie le moteur OCR du scan dans public/ocr/ (avant dev et build)
scripts/fetch-meta.mjs      decks des tournois récents (Egman) → public/data/meta-decks.json
scripts/fetch-limitless.mjs stats par leader + decks bien classés (Limitless) → leader-stats.json, limitless-decks.json
scripts/fetch-topdecks.mjs  decks de tournois locaux (One Piece Top Decks) → public/data/topdecks-decks.json
scripts/fetch-prices.mjs    guide des prix public Cardmarket → public/data/prices.json
scripts/fetch-market.mjs    prix Cardmarket + TCGplayer, historique (branche market-data) → public/data/market.json, market-history/
src/lib/decklist.ts         lecture des formats de decklist, exports simulateur / Cardmarket
src/lib/completion.ts       calcul de complétion
src/lib/scanCode.ts         lecture du code carte dans le texte OCR (testé)
src/lib/db.ts               base locale, sauvegarde
src/pages/                  écrans Collection, Decks, Détail d'un deck, Réglages
.github/workflows/deploy.yml  build + publication GitHub Pages, chaque push et chaque nuit
```

## Sources et mentions

- Cartes et images : [liste officielle des cartes](https://en.onepiece-cardgame.com/cardlist/) (Bandai). Les images sont chargées depuis le site officiel puis gardées en cache sur l'appareil.
- Textes français : [liste officielle FR](https://fr.onepiece-cardgame.com/cardlist/) (Bandai).
- Statistiques de tournois : [API publique de Limitless](https://docs.limitlesstcg.com/developer.html) (tournois en ligne et en boutique), [Egman Deck Builder](https://deckbuilder.egmanevents.com/optcg) (grands tournois), [One Piece Top Decks](https://onepiecetopdecks.com/deck-list/) (tournois locaux, deux pages lues par nuit). Aucun nom de joueur n'est conservé.
- Prix : guide des prix public de Cardmarket ; prix TCGplayer via [TCGCSV](https://tcgcsv.com) (copie quotidienne publique, archives depuis février 2024). L'historique est gardé sur la branche `market-data` (un seul commit, remplacé chaque nuit).
- Application personnelle non officielle. ONE PIECE CARD GAME, les noms, textes et images des cartes appartiennent à Eiichiro Oda / Shueisha / Toei Animation / Bandai.

## Versions et nouveautés

| Branche | URL | Rôle |
| --- | --- | --- |
| `main` | https://ludovicldigital.github.io/OPTCG-CLAUDE/ | L'app que tu utilises. Ne change qu'à la fusion d'une PR. |
| `staging` | https://ludovicldigital.github.io/OPTCG-CLAUDE/staging/ | Version de test, avec un bandeau violet et une base de données séparée. |

Pour chaque nouveauté :
1. Développement sur une branche `feature/…` et ouverture d'une **pull request** vers `main`.
2. La branche est copiée sur `staging` : la nouveauté est testable sur l'URL de test, sans toucher à ta vraie collection.
3. Si tout va bien, tu fusionnes la PR : l'app normale est mise à jour quelques minutes plus tard.

La version de test a sa propre base locale : pour y tester avec tes cartes, exporte une sauvegarde depuis l'app normale (Réglages) et importe-la dans la version de test.
