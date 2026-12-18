# Format des fichiers du projet

Sujet 3 du [plan technique](README.md). Besoins d'origine : [../features/storage-and-sync.md](../features/storage-and-sync.md), D14, D22, D23, D72 à D74.

**Décisions : T8 à T12, syntaxes précisées par T15** (voir [editor.md](editor.md)) (voir [decisions.md](decisions.md)).

## Principes

- Un projet est un **dossier** de fichiers texte que l'auteur possède (T8).
- **Types de fichiers connus uniquement** : `.md` pour la prose, `.yaml` pour la structure. Aucune extension propre à WYON (T8).
- **Un fichier par entité** (texte, fiche, note de capture) : lisible, comparable, fusionnable plus tard (D21).
- **Lecture tolérante** (D23) : les clés inconnues sont conservées à la réécriture ; un lien cassé devient une alerte du contrôle de cohérence (D55), jamais une erreur bloquante.
- Pas de dépendance à Git (T10). L'auteur peut en utiliser un, la disposition s'y prête.

## Disposition

```
mon-roman/
  wyon.yaml            marqueur du projet : titre, langue, version du format, profils
  plan.yaml            sections, ordre chronologique et ordre narratif
  carte.yaml           positions des cartes (et filtres enregistrés)
  textes/
    chapitre-1.md      un Texte : en-tête YAML + prose
    .versions/
      <id-du-texte>/
        2026-12-15T10-42-07.md
  fiches/
    marie.md           une fiche : champs en en-tête, corps en prose
    .versions/ ...     si le versionnage des fiches est retenu (à décider)
  inbox/               notes de capture
  progress.yaml        objectifs, affichage et journal d'écriture par jour (voir ../features/progress.md)
  retours/             un fichier YAML par Word annoté importé : retours, statuts, réponses
  .exports/            instantané de chaque export Word (T24), voir word-exchange.md
    <id-export>.yaml   manifeste : date, destinataires, liste des textes
    <id-export>/       un fichier .md par texte (titre, puis un paragraphe par bloc)
  medias/              images, sons, vidéos
```

Le projet est reconnu par la présence de `wyon.yaml` à la racine (T9). Il porte aussi le numéro de version du format, pour migrer un projet ancien, et **une copie du profil de typographie utilisé** (T32, voir [typography-and-languages.md](typography-and-languages.md)).

## Contenu des fichiers

- **Texte ou fiche (`.md`)** : un en-tête YAML (identifiant, type, champs, statut) puis la prose. Exemple de principe, à affiner :

```markdown
---
id: 01JABCDEF
type: character
status: todo
identities:
  - name: Marie
---
Corps libre de la fiche.
```

- **Identifiants stables** (T12) : chaque entité a un identifiant dans son en-tête. Les liens (fiche vers fiche, texte vers fiche, carte, plan) pointent vers l'identifiant. Renommer ou déplacer un fichier ne casse donc rien.
- **Notes, commentaires, passages liés** : marqueurs en ligne dans la prose, en syntaxes existantes (notes de bas de page `[^n]`, commentaires CriticMarkup `{>> <<}`). L'état d'une note (par exemple « traité », D79) est porté par son identifiant.
- **`plan.yaml`** (T11) : seul fichier qui porte l'ordre des textes et la hiérarchie des sections. L'ordre est isolé dans ce fichier pour pouvoir le répartir par section plus tard si la co-écriture crée trop de conflits.
- **Médias** : copiés dans `medias/`, référencés par chemin relatif depuis les fiches.

## Versions (T10)

- Une version est un **instantané complet et lisible** du fichier, enregistré quand l'auteur quitte le texte (D72).
- Il est rangé dans `.versions/<identifiant du texte>/` **à côté du fichier versionné**. Le dossier est nommé par l'identifiant, pas par le nom du fichier : renommer le texte garde l'historique.
- Le contenu versionné est la **prose** du texte (corps du fichier, notes comprises), sans l'en-tête : restaurer un bloc ne touche pas aux liens ni au statut.
- Dix versions conservées par texte, sans limite de durée (décision fonctionnelle) ; le nombre est le réglage global `versionsKept` (0 = toutes). La liste, le nombre d'ajouts et de suppressions, et la différence se calculent à la lecture (D73, D74), rien n'est stocké en plus.

## À préciser dans une passe suivante

- Choix d'identité dans un lien de fiche (D70) : syntaxe de `wyon:fiche/ID` à étendre.
- Notes de plusieurs paragraphes (le prototype lit une définition par ligne).
- Représentation des apparitions saisies à la main (D56).
- Champs d'en-tête des liens (`links`) et de la chronologie (`date`, `after`, `before`, `same-time`) : formes provisoires dans [map-and-timelines.md](map-and-timelines.md), écrits dans les deux fichiers concernés (T16, T17).
- Format de l'identifiant (court et lisible, ou ULID).
- Qui versionne les fiches (seulement les textes pour l'instant).
- Fichiers du dossier `inbox/` (D91, D92, D99) : simple tampon de la capture rapide ; les notes restantes deviennent des fiches idée à l'ouverture.
- Documentation du format et skills pour IA externe (D22, D29) : produite à partir de cette spécification.

## Réglages hors du projet

- **Réglages globaux** (langue de l'interface, versions conservées, statuts, raccourcis, démarrage, projets récents) : `settings.yaml` dans le dossier de données de l'application, lu et écrit par `AppService` à travers un port `ProjectStore` que la coque implémente.
- **Profils globaux de typographie** : `profiles/<id>.yaml` dans le même dossier ; le projet en embarque une copie dans `wyon.yaml`.
- **Réglages du projet** : `wyon.yaml` (`language`, `footnotes` : `page`, `chapter-end` ou `book-end`, `author`, `typographyProfile`).
