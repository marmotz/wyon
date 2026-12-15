# Intégration d'une IA externe

WYON **ne contient pas d'IA** et n'expose **pas de serveur** (type MCP). Il se rend utilisable par l'IA que l'auteur choisit, lance et contrôle lui-même.

**Implémentation :** la documentation et les skills sont dans [../ai/](../ai/README.md). Ils sont générés par `packages/core/src/ai-docs.ts` à partir des mêmes définitions que l'application (types de fiches, champs), et un test échoue si les fichiers versionnés ne correspondent plus au code. Ils sont rédigés en anglais, pour être utilisables par n'importe quelle IA.

## Principes

- L'auteur décide si, quand et comment il utilise une IA. Aucune IA obligatoire.
- Les fichiers du projet sont en clair et lisibles (voir [storage-and-sync.md](storage-and-sync.md)).
- L'IA n'appelle pas WYON : elle utilise des **skills** qui lui apprennent à produire ou modifier des fichiers compatibles avec WYON.
- Une IA peut créer de nouveaux éléments (par exemple une fiche personnage) ; ils doivent être corrects et reconnus par WYON.

## Ce que WYON fournit

### 1. Documentation du format

Fichiers d'aide décrivant la structure des fichiers, pour qu'une IA lise, modifie et crée sans rien casser.

### 2. Skills d'action

Pour que l'IA fasse des choses compatibles avec WYON, par exemple :
- créer une fiche vierge d'un type donné (personnage, lieu, etc.), que l'IA complète ensuite ;
- modifier des champs ou des valeurs d'une fiche existante ;
- créer un lien entre deux éléments ;
- ajouter un texte ou une section au plan.

### 3. Skills de cohérence

Vérifications sur le texte et les fiches, par ordre d'importance :
1. **Cohérence globale de l'histoire.**
2. **Physique des personnages** : yeux verts au début, bleus à la fin.
3. **Chronologie** : dates incohérentes, personnage mort qui revient.
4. **Décors et lieux** : une maison grande puis petite, un arbre au milieu de la place qui disparaît sans explication.

Ils s'exécutent **hors de WYON**, à l'initiative de l'auteur, avec l'IA de son choix.

## Tolérance du logiciel

Si un fichier est imparfait (champ manquant, champ mal nommé, fichier abîmé par une IA) :
- WYON lit tout ce qu'il peut et **ne perd rien** ;
- le contenu non reconnu est conservé, signalé sans bloquer ;
- un fichier incomplet n'est jamais rendu illisible.

## Vérification à l'ouverture du projet

Une édition manuelle ou par une IA peut introduire des incohérences. WYON les détecte à l'ouverture, les signale et propose des outils de correction, sans bloquer. Détails : [consistency-check.md](consistency-check.md).

## Lien avec la cohérence interne

Les contrôles sans IA de [assistance.md](assistance.md) restent dans WYON et s'appuient sur les données structurées existantes. Les skills de cohérence couvrent le texte libre, que seule une IA comprend.
