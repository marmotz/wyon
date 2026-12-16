# Couleur dans les statuts d'avancement : conception technique

Product : [overview.md](./overview.md). Prérequis : [file-format-migrations](../file-format-migrations/overview.md).

## État actuel (vérifié dans le code)

- Les statuts sont dans les réglages de l'app : `StatusDef { id, name? }` et `DEFAULT_STATUSES` (`packages/core/src/app-settings.ts:13-18`), champ `AppSettings.statuses` (`:34`), validation du patch (`:125-137`).
- L'édition se fait dans `apps/ui/src/app/settings/settings.ts:86-255` (`saveStatuses`).
- Lecture côté UI via `this.settings.settings().statuses` dans `structure/node-details.ts:116`, `bible/sheet-editor.ts:195`, `bible/sheet-list.ts:96`, `progress/progress.ts:172,206`.
- Les libellés des statuts de départ viennent de `status.<id>` (i18n) ; un statut sans `name` est traduit.
- Le projet a `format` dans `wyon.yaml` (`meta.ts:6`, `FORMAT_VERSION = 1`), lu par `parseMeta` (`meta.ts:24`) et écrit par `serializeMeta` (`:62`). Aucune migration n'existe.
- Réglages par projet : `ProjectSettings`, `settingsOf` / `updateProjectSettings` (`project-service.ts:1215-1257`). Les clés inconnues passent par `meta.extra` (D23).
- Création de projet : `ProjectService.create` (`project-service.ts:~244-250`) écrit `wyon.yaml` sans statuts.
- Page d'accueil du projet : `apps/ui/src/app/home/project-home.ts` (statistiques et raccourcis, pas de configuration).
- Palettes : 5 palettes x clair/sombre en variables CSS dans `apps/ui/src/styles.css:16-33` ; `.chip` en `styles.css:75`.

## Décisions techniques

1. **Stockage** : clé `statuses` dans `wyon.yaml`, liste ordonnée de `{ id, name?, color }`. `color` est l'id d'une teinte prédéfinie (ex. `orange`, `green`), jamais un hexadécimal. Ajout au type `ProjectMeta` et à `parseMeta` / `serializeMeta` (lecture tolérante : entrée invalide ignorée, valeur conservée dans `readIssues` / `extra`, D23).
   - Alternative écartée : un fichier `statuses.yaml` séparé (plus de fichiers, aucun gain).
2. **Défauts** : `DEFAULT_STATUSES` déplacé côté projet : `todo` (`orange`) et `done` (`green`), écrits à `ProjectService.create`. Lu sans clé `statuses` : retombe sur ces défauts.
3. **Teintes** : module `status-colors.ts` dans `packages/core` : liste fixe d'ids (une dizaine), fonction `autoColor(index)` qui choisit une teinte non encore utilisée. Le rendu est côté UI : variables CSS `--status-<id>` et `--status-<id>-bg` par thème (clair/sombre) dans `styles.css`, contrastes vérifiés pour les 5 palettes. Une classe `.chip.status[data-color]` colore le fond et le texte ; le libellé reste toujours affiché.
4. **API** : étendre `ProjectSettings` / `ProjectSettingsPatch` avec `statuses`. Validation dans `updateProjectSettings` : ids uniques non vides, `color` obligatoire et dans la liste des teintes, suppression refusée (`WyonError('invalid')`) si un texte, une fiche ou une note porte l'id.
5. **UI** :
   - Éditeur de statuts (id, nom, sélecteur de teinte, ajout, suppression) déplacé de `settings.ts` vers `project-home.ts`. Retirer le bloc et `saveStatuses` des réglages.
   - Un service `StatusStore` côté UI (signal alimenté par `getProjectSettings`) remplace `settings.settings().statuses` dans les 4 composants listés.
   - Couleur affichée dans : espace Progression (puces `progress.ts:74`, statut d'un texte `:116`), liste des fiches (`sheet-list.ts`), arbre des textes (`plan-tree.component.ts`), éditeur (`sheet-editor.ts`, `node-details.ts`) et sélecteurs de statut (pastille dans l'option, ou à côté du `select`).
   - « Sans statut » : style neutre, non modifiable.
6. **Retrait des réglages de l'app** : supprimer `statuses` de `AppSettings`, `DEFAULT_SETTINGS`, `AppSettingsPatch` et du parse. Une clé `statuses` restante dans `settings.yaml` passe dans `extra` (conservée, jamais perdue).
7. **Migration** (voir file-format-migrations) : passage du `format` 1 à 2. Pour un projet en format 1, créer `statuses` = `todo`, `done` plus tout id utilisé par un texte, une fiche ou une note. Les noms viennent de la liste de l'app lorsque l'id y figure, sinon l'id sert de nom. Teinte : `orange` / `green` pour les deux défauts, `autoColor` pour les autres. `FORMAT_VERSION` passe à 2 et `create` l'écrit.
8. **Docs IA** : `ai-docs.ts:166` dit « identifier from the author's statuses » : préciser « from the project's statuses ». Mettre à jour `docs/features/progress.md` (D84).

## Conséquences vérifiées

- Un statut inconnu du projet (id orphelin dans un texte, projet édité à la main) reste lisible : rendu neutre avec son id, sans erreur (D23, déjà géré par `statusLabel`, `progress.ts:202-206`).
- Les tests de `settings.spec.ts`, `progress.spec.ts`, `sheet-list.spec.ts`, `sheet-editor.spec.ts`, `project-service-settings.spec.ts` et `app-service.spec.ts` référencent les statuts de l'app : à migrer vers le projet. E2E `apps/shell/e2e/projects.e2e.ts` à vérifier.
- Les exports (`packages/core/src/export`) n'utilisent pas les statuts (vérifié par grep) : aucun impact.

## Découpage en tâches d'implémentation

1. [#17](https://github.com/marmotz/wyon/issues/17) feat(core): store the progress statuses with a colour in the project
2. [#18](https://github.com/marmotz/wyon/issues/18) feat(core): edit the project statuses through the project settings API
3. [#19](https://github.com/marmotz/wyon/issues/19) refactor(ui): read the statuses from the project instead of the app settings
4. [#20](https://github.com/marmotz/wyon/issues/20) feat(ui): configure the statuses on the project home page
5. [#21](https://github.com/marmotz/wyon/issues/21) feat(ui): show the status colour in the progress space, lists, tree, editor and selectors
6. [#22](https://github.com/marmotz/wyon/issues/22) feat(core): migrate the app statuses into existing projects (format 2)
7. [#23](https://github.com/marmotz/wyon/issues/23) refactor(core): remove the statuses from the app settings

Dépendances avec la feature `file-format-migrations` : #22 dépend de [#24](https://github.com/marmotz/wyon/issues/24) (registre de migrations) ; #23 dépend de [#27](https://github.com/marmotz/wyon/issues/27) (`migrationData` fourni par le shell et l'UI à partir des statuts de l'app, à ne retirer qu'ensuite).
