# Carte de liens et frises

Sujet 5 du [plan technique](README.md). Besoins d'origine : D43, D49, D60, D63, D65 ([../features/structure.md](../features/structure.md), [../ux/screens.md](../ux/screens.md)).

**Décisions : T16 à T20.** Code et tests : `prototypes/link-map/` (`core/links.ts`, `timeline/`), 55 tests passent.

## Carte de liens

Bibliothèque : Foblex Flow (T7, voir [ui-framework.md](ui-framework.md)).

- **Un lien est écrit dans les deux fiches** (T16), choix de l'auteur : chaque fiche est complète et lisible seule (par l'auteur, par une IA externe, D22), et ouvrir une fiche n'oblige pas à parcourir les autres pour trouver ses liens.
- Chaque fiche porte **son propre libellé**, facultatif, du lien (« père de » d'un côté, « fils de » de l'autre) ; deux libellés différents ne sont pas une erreur.
- Forme dans l'en-tête de la fiche (provisoire) : `links: [{to: ID, label: "père de"}]`.
- La divergence possible entre les deux fichiers est traitée par le **contrôle de cohérence à l'ouverture** (D55), qui détecte : lien à sens unique, cible inexistante, lien d'une fiche vers elle-même, doublon. Réparation proposée : ajouter le côté manquant ; jamais de suppression silencieuse.
- **Lecture tolérante** (D23) : un lien déclaré d'un seul côté existe quand même (union des deux sens). Une modification extérieure d'un seul fichier ne fait rien perdre.
- Créer ou supprimer un lien écrit ou modifie les deux fichiers. L'écriture n'est pas atomique entre deux fichiers : une coupure entre les deux laisse un lien à sens unique, détecté et réparable à l'ouverture suivante.
- Les positions des cartes et les filtres enregistrés sont dans `carte.yaml` (T8).

## Frise narrative

- C'est l'**ordre de lecture**, un ordre total, porté par `plan.yaml` (T11) (T18).
- Affichage : liste verticale, un texte par ligne, réordonnée par glisser-déposer natif (ou Alt+Haut et Alt+Bas) ; les arcs sont des colonnes à droite.

## Frise chronologique

Affichage vertical : un moment par ligne (les « colonnes » du calcul), les éléments simultanés côte à côte, avec les mêmes traits d'arcs que la frise narrative (et la lettre de l'arc sur les éléments d'un moment partagé). Sans aucune date ni relation, la frise est remplacée par une explication.

L'ordre vient de **deux sources combinables** (T17) :

1. **Des relations** : « avant », « après », « en même temps », écrites dans les **deux** entités (même principe que les liens).
2. **Des dates**, facultatives : `YYYY`, `YYYY-MM` ou `YYYY-MM-DD`, année négative possible. Une date est un **intervalle** (une année couvre toute l'année) : A est avant B seulement si A finit avant que B commence. Des dates qui se recouvrent ne donnent aucun ordre, ce qui évite de fabriquer un faux ordre (« 1950 » contre « 2 mars 1950 »).

Un élément peut avoir une date, des relations, les deux ou rien. Un élément sans date se place par ses relations, y compris **entre deux éléments datés**.

Précision par rapport à D43 : la chronologie n'est pas seulement relative, elle peut aussi être **calculée à partir de dates**.

### Calcul des colonnes (T19)

Fonction pure, sans effet de bord (`layoutTimeline`) :

1. les éléments « en même temps » sont fusionnés en un nœud ;
2. les relations déclarées et les ordres certains déduits des dates forment un graphe ;
3. les **cycles** sont repérés (composantes fortement connexes) et fusionnés en un nœud ;
4. chaque nœud reçoit une colonne par le plus long chemin ; à l'intérieur d'une colonne, tri par date puis par titre.

Garantie : **aucune entrée ne fait échouer le calcul**. Tout élément reçoit une colonne et les problèmes sortent en liste.

| Problème détecté | Cause typique |
|---|---|
| `missing-reverse` | Relation écrite d'un seul côté (modification manuelle ou IA) |
| `unknown-reference`, `self-reference` | Identifiant inexistant, élément relié à lui-même |
| `invalid-date` | Date illisible |
| `date-contradiction` | Relation contraire aux dates (A avant B alors que A est datée après B) ; « en même temps » avec des dates nettement différentes |
| `cycle` | A avant B avant C avant A ; ou « en même temps » et « avant » entre les mêmes éléments |

Les relations déclarées sont conservées en cas de contradiction avec les dates et sont signalées à l'auteur, qui tranche.

### Gestes (fonctions pures, tests)

- Déposer un élément entre A et B : `placeBetween` efface ses anciennes relations et écrit « après A » et « avant B » dans les deux fiches concernées.
- `setRelation`, `clearRelations`, `repairTimeline` : chacune écrit ou corrige les deux côtés, ne modifie jamais son entrée, ne supprime que les références vers des éléments inexistants.

### Mesures et vérifications

- 1000 éléments (dont un tiers datés, 500 relations) : calcul des colonnes en moins de 2 s dans le test ; non mesuré plus précisément (le calcul compare toutes les paires datées, quadratique : à optimiser si des milliers d'éléments datés sont attendus).
- Page de démonstration `/timeline` : frise en colonnes, boutons pour injecter un cycle, une contradiction de date, une relation à sens unique, et pour réparer. Vérifiée dans le navigateur (cycle signalé, trois éléments fusionnés dans une colonne) et par test.

### Limites

- **Calendriers inventés** (fantasy, science-fiction) : décision T20, pas de calendrier propre. L'auteur écrit la date fictive dans le titre de l'événement (« An 12 du règne ») et ordonne avec « avant » / « après » ; le champ `date` reste grégorien et facultatif.
- **Échelle de temps proportionnelle** (espacement selon les dates) : non faite ; la frise est en colonnes régulières.
- **Couloirs** par personnage, lieu ou arc, et rendu avec Foblex Flow : non construits (la démonstration utilise de simples colonnes HTML).
- Glisser-déposer réel sur la frise : non construit ; seule la logique est testée.
- Optimisation du calcul pour de très nombreux éléments datés : non faite.
