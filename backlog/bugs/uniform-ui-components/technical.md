# Composants d'interface non uniformes : conception technique

Voir [overview.md](overview.md) pour le contexte et les décisions produit.

Deux volets : les menus déroulants (conçus ici en entier) et le reste du catalogue (boutons, champs, cartes, listes), dont la conception suit un inventaire (décision « inventaire d'abord »).

## État actuel (vérifié dans le code)

### Menus déroulants

- **31 `<select>` natifs dans 12 fichiers** : `bible/field-editor.ts` (4), `feedback/feedback.ts` (5), `writing/writing.ts` (4), `settings/settings.ts` (3), `exchange/export.ts` (3), `typography/typography.ts` (3), `home/project-settings-form.ts` (2), `bible/map/link-map-page.ts` (2), `bible/sheet-editor.ts` (2), `welcome/welcome.ts`, `versions/versions.ts`, `bible/links-editor.ts`.
- **4 composants personnalisés** (plus 2 enveloppes), sans socle commun, dont chacun recopie `open`, `onFocusOut` et la liste :
  - `ChoiceSelect` (`shared/choice-select.ts`), variantes `swatch` et `chip`, enveloppé par `StatusSelect` et `ColorSelect` ;
  - `TypeSelect` (`bible/type-select.ts`), limité à `SheetType` ;
  - `MultiSelect` (`bible/multi-select.ts`), avec en plus `document:click`.
- **Un sixième menu écrit à la main** : le bouton scindé de la capture rapide (`shell/capture/quick-capture.ts:44-66`), chevron seul comme déclencheur, qui recopie la liste `.type-select-list` et ses ids `create-type`/`create-type-<t>`. Fichier modifié non commité au moment de l'écriture.
- **Aucune navigation clavier** dans les composants personnalisés (ni flèches, ni saisie anticipée). Seul Échap est géré.
- **Style en classes globales** (`styles.css`) : `select` et `.type-select-button` (l.50-54), `.type-select-list` (l.392-398), `.choice-*` (l.368-373), `.multi-check` (l.399-401). `.type-select-button` est posé sur un `.btn` : le chevron (`::after`) entre en conflit avec le fond de `.btn`.
- **Liste en `position: absolute`** dans le composant : rognée par un parent à `overflow` (ex. `.side`), largeur calée sur le déclencheur.
- Un cas déjà résolu proprement ailleurs : `bible/sheet-editor.ts:74,434-448` affiche `.delete-popover` avec `popover="auto"`, positionné à la main sous son ancre, avec garde `typeof popover.showPopover === 'function'`.

### Tests couplés aux `<select>` natifs

- Specs : helpers existants `choiceValue` et `pickChoice` (`apps/ui/src/testing/harness.ts:80-91`), liés aux ids `choice-trigger`/`choice-option` ; `bible/field-editor.spec.ts:95,121` (`fill(select, ...)` puis événement `change`), `bible/sheet-editor.spec.ts:82` (`HTMLSelectElement.value`).
- E2E : `selectOption` dans `support.ts:68` (`new-language`), `projects.e2e.ts:38` (`link-target`), `shell.e2e.ts:12` (`interface-language`) ; ids `choice-trigger`/`choice-option`/`create-type*` dans `avatar.e2e.ts:11-20` et `projects.e2e.ts:17-34,87-88`.

### Autres composants (aperçu, à confirmer par l'inventaire)

- Boutons : `.btn` avec ~12 combinaisons de modificateurs (`primary`, `ghost`, `link`, `danger`, `left`, `block`, `small`, `icon-btn`...), 40+ usages en `class="btn"`.
- Champs : `<input>` text (25), checkbox (14), number (5), date (2), range (2), search (2), file (1), `<textarea>`, enveloppés par `.field` ou `.field-editor`.
- Cartes et blocs : `.box`, `.sheet-card`, `.identity`, `.banner`, `.notice`, `.classify`.
- Listes : `.list`, `.plain`, `.table`.

## Conception : famille de menus déroulants

### Trois niveaux de composition

Emplacement : `apps/ui/src/app/shared/ui/` (décision utilisateur). Les composants de `bible/` y sont déplacés.

1. **Socle `wyon-select-shell`** : déclencheur (bouton + chevron), liste en popover, navigation clavier, ouverture et fermeture. Il ne connaît ni les options ni leur rendu : le contenu du déclencheur et celui d'une option viennent de `ng-template` fournis par le niveau 2.
2. **Composants génériques**, bâtis sur le socle :
   - `wyon-select` : choix unique. Options `{ id, label, icon?, color?, palette?, swatch?, description?, count? }`. Entrées : `options`, `value` (`model<string>`), `variant` (`plain` | `swatch` | `chip`), `emptyLabel` (ajoute un choix `''`), `placeholder`, `label`, `inputId`, `testId`, `disabled`, `invalid`, `block`. Sortie `picked` : émise à chaque choix de l'utilisateur, même sur la valeur déjà affichée.
   - `wyon-multi-select` : choix multiple, cases à cocher, `summary`, reste ouvert pendant le choix. Mêmes options.
3. **Composants métier** (fins, ils construisent seulement des options) : `wyon-status-select`, `wyon-color-select`, `wyon-type-select`. Leur API publique ne change pas, sauf le déplacement du fichier. La capture rapide réutilise le socle avec un déclencheur propre (chevron seul), sans autre liste.

`wyon-choice-select` disparaît : ses variantes `swatch` et `chip` deviennent celles de `wyon-select`.

Règle : un écran n'écrit jamais de select. Un cas vraiment nouveau devient une variante ou un composant de niveau 3 dans `shared/ui/`.

### Liste en popover (décision utilisateur)

Alternatives : Angular CDK Overlay (nouvelle dépendance, rejeté) ; rester en absolu (rognage persistant, rejeté).

- Élément `<ul popover="auto" role="listbox">` rendu seulement quand `open()`. Le navigateur gère la fermeture par clic extérieur et Échap, ce qui remplace `document:click` et `focusout`.
- Au moment de l'ouverture : `showPopover()` (même garde que `sheet-editor.ts:440`), position `fixed` calculée depuis `getBoundingClientRect()` du déclencheur, `min-width` = largeur du déclencheur, `max-height` limitée à l'espace restant, retournée vers le haut si l'espace manque en bas.
- L'état est piloté par le signal `open`, pas par l'API : sans `showPopover` (environnement de test), la liste reste rendue et testable.

### Clavier et accessibilité

Déclencheur `button` (`aria-haspopup="listbox"`, `aria-expanded`). Liste avec `aria-activedescendant`. Flèches haut/bas (ouvrent si fermé), Début/Fin, Entrée ou Espace pour choisir, Échap pour fermer et rendre le focus au déclencheur, saisie anticipée sur le début du libellé (réinitialisée après 500 ms). `inputId` pose l'`id` sur le déclencheur pour les `<label for>` existants. `aria-multiselectable` en mode multiple.

### Style

Styles dans le composant (pas de classes globales) : une page ne peut plus le déformer. Le chevron devient un SVG du déclencheur, plus un `::after` sur `.btn`. `--chevron` reste en jeton. Les classes globales `.chip.status`, `.color-dot` sont conservées (réutilisées ailleurs). Suppression en fin de migration : règle `select`, `.type-select-button`, `.type-select-list`, `.choice-*`, `.multi-check`. L'état invalide `.field-editor.invalid select` (l.134) cible le déclencheur via `invalid`.

### Identifiants de test

Une seule entrée `testId` : le déclencheur porte `data-testid="<testId>"`, chaque option `data-testid="<testId>-<id>"`, et `data-value` reste posé. Remplace `choice-trigger`/`choice-option`, `create-type`/`create-type-<t>` et `filter-<name>`/`filter-<name>-<id>`. Conséquence : les specs et e2e qui visent ces ids sont mis à jour dans la tâche du composant correspondant.

### Selects utilisés comme « ajouter »

`field-editor.ts:115` (`multi-add`), `sheet-editor.ts:178` (`appearance-add`), `links-editor.ts:52`, `link-map-page.ts:55` et `feedback.ts:192` choisissent une valeur puis se réinitialisent. Ils passent par `(picked)` avec `value=""` et `placeholder` : plus de remise à zéro manuelle de l'élément DOM.

### Aides de test

- Specs : helper `chooseOption(fixture, host, testId, id)` et `selectedValue(host, testId)` dans `apps/ui/src/testing/harness.ts`, qui remplacent `choiceValue`/`pickChoice` et `fill(select, ...)`.
- E2E : helper `chooseOption(page, testId, id)` dans `apps/shell/e2e/support.ts`, utilisé par `createProject` (l.68) et les deux autres usages de `selectOption` ; `avatar.e2e.ts` et `projects.e2e.ts` migrent leurs ids `choice-*`/`create-type*`.

## Conception : reste du catalogue

Inventaire réalisé sur `apps/ui/src` (fichiers `.ts` hors specs et hors `testing/`, 100 fichiers ; les templates sont inline). Les chiffres comptent les attributs `class` dans les templates ; les styles globaux sont dans `apps/ui/src/styles.css`.

### Inventaire

| Famille | Motif répété | Usages | Écart de rendu constaté |
|---|---|---|---|
| Boutons | `.btn` seul | 40 | Bordure et fond neutres ; seule base commune. |
| Boutons | `.btn.ghost` (+ `small`, `left block`, `danger`, `icon-btn`) | 28 + 6 + 4 + 3 + 6 | Fond et bordure transparents. `small` (classe de texte globale, `font-size` seul) et `small-btn` (padding et `font-size`, `styles.css:429`) coexistent pour la même idée de taille. |
| Boutons | `.btn.primary` (+ `small-btn`) | 15 | Seul bouton d'action principale, mais jamais la même taille que les `ghost`. |
| Boutons | `.btn.link` (+ `grow left`) | 8 | Bouton rendu comme un lien souligné, padding nul. |
| Boutons | `.btn.danger` | 6 (3 `danger` seuls, 3 `ghost danger`) | Couleur et bordure danger ; le ghost danger perd la bordure. |
| Boutons | `.icon-btn` (+ `danger-icon`, `panel-toggle`, `card-pin`) | 10 usages dans `class`, 2 sans `.btn` | Quand `.btn` est absent, le bouton n'a ni fond ni bordure : `.title-row button.icon-btn` le force à part. |
| Boutons | Boutons à classe propre sans `.btn` (`kind-card`, `group-toggle`, `filter-chip`, `date-pick`, `fold`, `suggestion`, `chip-btn`, `toggle-all`, `type-select-button`, `choice-option`, `tab-label`, `tab-close`, `panel-map`, `lane-name`) | 14 classes, une quinzaine d'usages | Chacun redéfinit padding, bordure, hover et focus dans le composant : états `:hover` et `[aria-pressed]` incohérents. |
| Boutons | `<button>` sans aucune classe | 12 | Rendu navigateur par défaut, sauf `font`/`color` hérités. |
| Champs | `<input type="text">` | 25 | Style global `input, select, textarea` (padding, bordure, focus). |
| Champs | `<input>` sans `type` | 13 | Même style ; type implicite text. |
| Champs | `type="checkbox"` | 14 | Case native, non stylée, alignée à la main avec son libellé. |
| Champs | `type="number"` | 5 | Même style que text, flèches natives. |
| Champs | `type="date"` | 2 | Sélecteur natif, doublé par un bouton `date-pick` dans `sheet-editor`. |
| Champs | `type="range"` | 2 | Curseur natif non stylé. |
| Champs | `type="search"` | 2 | Style text, croix native selon le navigateur. |
| Champs | `type="file"` | 1 | Bouton natif. |
| Champs | `<textarea>` | 9 | `width: 100%` global, resize vertical. |
| Champs | Enveloppe `.field` | 40 usages dans 9 fichiers | Colonne, `gap: 0.25rem`, marge basse 0.5rem. |
| Champs | Enveloppe `.field-editor` | 1 (dans `field-editor.ts`, qui rend tous les champs de fiche) | Même colonne mais marge 0.75rem et état `.invalid` ; les écrans hors fiche n'ont pas d'état d'erreur de champ. |
| Cartes et blocs | `.box` | 14 dans 7 fichiers | Bordure, `radius-lg`, padding 1rem 1.25rem. |
| Cartes et blocs | `.banner` (+ `.warn`, `.column`) | 9 dans 8 fichiers | Fond `surface-2` sans bordure, alors que `.notice` a bordure et ombre pour le même rôle (message). |
| Cartes et blocs | `.notice` (+ `.error`) | 1 | Toast fixe en bas à droite ; seul bloc de message avec bordure. |
| Cartes et blocs | `.sheet-card` | 1 (`panel/sheet-card.ts`) | Carte avec états `pinned`, `dragging`, `drop-*`, actions au survol ; aucune base partagée avec `.box`. |
| Cartes et blocs | `.identity` | 1 | Bordure et `radius` simples, `radius` différent de `.box`. |
| Cartes et blocs | `.classify` | 0 dans les templates | Règle CSS morte dans `styles.css:166` (le sélecteur de type de capture utilise `.kind-card`). |
| Cartes et blocs | Cartes locales (`.kind-card`, `.shortcut-card`, `.diff`) | 3 | Re-déclarent bordure, radius et padding dans leur composant. |
| Listes | `<ul class="plain">` | 38 `.plain` dans 25 fichiers (dont 10 `plain` seul) | Retire seulement les puces ; chaque écran ajoute ses séparateurs. |
| Listes | `<ul class="plain list">` | 12 dans 12 fichiers | Séparateur bas, padding de ligne, état `li.selected`. |
| Listes | Variantes locales (`type-select-list`, `palette-results`, `chips`, `card-links`, `rows`, `tree`, `nav-footer`, `stats`) | 12 | Chacune réécrit l'espacement des lignes. |
| Listes | `<ul>` sans classe | 1 | Puces natives. |
| Listes | `.table` | 1 (`table`) | Seul tableau ; en-têtes sans poids, pas de ligne de séparation. |
| Puces | `.chip` (+ `status`, `tag`, `danger`) | non inventorié en détail | Déjà un style global unique ; hors lot. |

Écarts transverses : (a) les états de focus (anneau `focus-visible`) sont définis globalement pour `input`/`select`/`textarea` seulement, pas pour les boutons à classe propre ; (b) trois tailles de bouton exprimées de trois façons (`small`, `small-btn`, `icon-btn`) ; (c) les cartes n'ont pas de base commune (`.box`, `.identity`, `.sheet-card`, `.kind-card`, `.shortcut-card` répètent bordure et radius) ; (d) aucun composant de champ ne gère libellé, aide et erreur de façon uniforme.

### Composants proposés, dans l'ordre

1. `wyon-button` (variantes `primary`, `ghost`, `danger`, `link` ; tailles `md`, `sm` ; mode icône seule). Absorbe `.btn`, `.icon-btn`, `small`/`small-btn` et les boutons à classe propre simples (`filter-chip`, `fold`, `suggestion`, `chip-btn`, `group-toggle`). Premier lot : le plus gros nombre d'usages (132) et le plus grand écart.
2. `wyon-field` (libellé, aide, erreur ; projette `input`, `textarea` ou `wyon-select`) et `wyon-checkbox`. Absorbe `.field`, `.field-editor` et les 13 checkboxes ; les `<input>` restent natifs mais stylés par le champ. Dépend de rien, à faire après `wyon-button` pour partager les tokens de focus.
3. `wyon-card` (base : bordure, radius, fond, padding ; variantes `box`, `interactive`). `.sheet-card` et `.kind-card` s'y appuient ; `.identity` et `.shortcut-card` disparaissent.
4. `wyon-callout` (`info`, `warn`, `error`, `toast`) : unifie `.banner` et `.notice`.
5. `wyon-list` (liste simple avec séparateurs, ligne sélectionnable) et `wyon-table`. Reportable : les listes ont le moins d'écart visuel.

Hors périmètre de ces composants : `.chip` (déjà unifié), `date`/`range`/`file` natifs (à traiter dans le composant `wyon-field` seulement si un écart visuel est confirmé).

### Complément : doublons de fonctionnalité

Le premier inventaire ne couvrait que les boutons, champs, cartes et listes. Comportements écrits plusieurs fois, vérifiés dans le code :

| Fonctionnalité | Implémentations | Écart constaté | Composant |
|---|---|---|---|
| Dialogue modal | `.overlay` + `.dialog` dans `shell/capture/quick-capture.ts`, `shell/palette/command-palette.ts`, `writing/writing.ts` (lien, création de fiche) | Fermeture, focus et Échap réécrits dans chaque écran | `wyon-dialog` |
| Confirmation de suppression | `.delete-popover` positionné à la main (`bible/sheet-editor.ts`) | Seul cas de confirmation ; son bouton poubelle n'utilise pas `wyon-delete-button` | `wyon-confirm` |
| Recherche avec suggestions au clavier | palette d'actions, dialogue de lien (`writing.ts`), ouverture de fiche (`shell/panel/sheet-panel.ts`) | Trois listes et trois gestions du clavier ; le panneau réutilise la classe `.type-select-list` | `wyon-autocomplete` |
| Puces | `.chip` (statut, danger, texte) dans 13 fichiers, `.filter-chip` (`sheet-list`), `.tag-chip` (`tags-input`), `.chips` (`field-editor`, `node-details`), `.chip-btn` (carte des liens), cible d'export avec un bouton « x » | Trois styles de puce supprimable et deux de puce à bascule | `wyon-chip`, `wyon-status-chip` |
| Onglets | `writing/writing.ts` (`.tabs`), `structure/structure.ts` (boutons `role="tab"`) | Aspect et navigation clavier différents | `wyon-tabs` |
| Ligne arborescente | `.tree-row` dans `structure/plan-tree.component.ts`, `progress/progress.ts`, `exchange/export.ts` | Retrait et survol recalculés dans chaque écran | `wyon-list` (variante arbre) |
| Menu contextuel | `.context-menu` (`writing/writing.ts`) | Un seul usage ; positionnement à part | variante du socle popover, avec `wyon-dialog` |

Déjà uniques, hors lot : `wyon-sheet-avatar`, `wyon-tags-input`, badge de navigation, frises chronologique et narrative.

Règle pour toutes les tâches : le rendu reste celui de `develop`, comparé écran par écran avant de clore.

Les tâches de création sont listées dans le découpage ci-dessous.

## Garde-fou (décision utilisateur)

Convention écrite dans `./CLAUDE.md`, qui n'existe pas encore dans le dépôt (aucun CLAUDE.md suivi par git). Contenu : l'UI se construit avec les composants de `apps/ui/src/app/shared/ui/`, pas de `<select>` natif ni de style ad hoc de menu, un cas nouveau devient une variante du catalogue ; liste du catalogue tenue à jour. Pas de contrôle automatique.

## Ordre de livraison

1. Socle, `wyon-select`, `wyon-multi-select`, composants métier, helpers de test, déplacement des fichiers de `bible/`. Migration des specs des composants existants. Aucun écran migré.
2. Migration des écrans par lots (un `<select>` natif disparaît par lot), specs et e2e mis à jour avec chaque lot.
3. Suppression du CSS global devenu mort, de `wyon-choice-select`, création de `CLAUDE.md`.
4. En parallèle de 1, inventaire du reste du catalogue.

Chaque lot embarque ses tests (règle du projet).

## Découpage en tâches d'implémentation

Volet menus déroulants :

1. [#59](https://github.com/marmotz/wyon/issues/59) : socle, `wyon-select`, clavier, popover, helpers de test.
2. [#61](https://github.com/marmotz/wyon/issues/61) : reconstruction des composants multi, type, status, color et du menu de capture rapide sur le socle (dépend de #59).
3. [#62](https://github.com/marmotz/wyon/issues/62) : migration de settings, welcome, project settings, versions, export (dépend de #59).
4. [#63](https://github.com/marmotz/wyon/issues/63) : migration des éditeurs de la bible et de la carte des liens (dépend de #59).
5. [#64](https://github.com/marmotz/wyon/issues/64) : migration de writing, feedback, typography (dépend de #59 et #61).
6. [#65](https://github.com/marmotz/wyon/issues/65) : suppression du CSS mort et création de `CLAUDE.md` (dépend de #61 à #64).

Volet reste du catalogue :

7. [#60](https://github.com/marmotz/wyon/issues/60) : inventaire des boutons, champs, cartes et listes. Les tâches de création de composants suivront cet inventaire.

Suite du volet, d'après l'inventaire complété :

8. [#68](https://github.com/marmotz/wyon/issues/68) : `feat(ui): add wyon-button`.
9. [#69](https://github.com/marmotz/wyon/issues/69) : `refactor(ui): replace ad hoc buttons with wyon-button` (dépend de #68).
10. [#70](https://github.com/marmotz/wyon/issues/70) : `feat(ui): add wyon-field and wyon-checkbox` (dépend de #68).
11. [#71](https://github.com/marmotz/wyon/issues/71) : `feat(ui): add wyon-dialog and wyon-confirm` (dépend de #68).
12. [#72](https://github.com/marmotz/wyon/issues/72) : `feat(ui): add wyon-autocomplete` (dépend de #71).
13. [#73](https://github.com/marmotz/wyon/issues/73) : `feat(ui): add wyon-chip and wyon-status-chip` (dépend de #68).
14. [#74](https://github.com/marmotz/wyon/issues/74) : `feat(ui): add wyon-tabs` (dépend de #68).
15. [#75](https://github.com/marmotz/wyon/issues/75) : `feat(ui): add wyon-card`.
16. [#76](https://github.com/marmotz/wyon/issues/76) : `feat(ui): add wyon-callout`.
17. [#77](https://github.com/marmotz/wyon/issues/77) : `feat(ui): add wyon-list and wyon-table` (dépend de #68).
18. [#78](https://github.com/marmotz/wyon/issues/78) : `chore(ui): remove dead component styles and complete the catalogue in CLAUDE.md` (dépend de #69, #70, #71, #72, #73, #74, #75, #76, #77).
