# Refonte des fiches du panneau : conception technique

Voir [overview.md](overview.md) pour les décisions produit.

## État actuel

- [sheet-card.ts](../../../apps/ui/src/app/shell/panel/sheet-card.ts) : une carte = `header.row` (bouton titre + type + badge `auto`, puis 4 boutons texte : épingler, flèches haut/bas, fermer), puis corps (`sheet-card-body`) : statut et tags, `dl` des champs, liens (boutons soulignés), extrait, apparitions, lien « Modifier la fiche ».
- [sheet-panel.ts](../../../apps/ui/src/app/shell/panel/sheet-panel.ts) : titre `h2` + bouton masquer, champ de recherche avec suggestions, boucle sur `panel.entries()`.
- [sheet-panel.service.ts](../../../apps/ui/src/app/shell/panel/sheet-panel.service.ts) : `PanelEntry { id, origin, pinned, collapsed }`, `move(id, delta)` (réordonnancement par pas de 1).
- [sheet-list.ts:100-111](../../../apps/ui/src/app/bible/sheet-list.ts) : ligne de liste = `wyon-sheet-avatar` + `<a>` titre (lien étendu sur toute la ligne par `a::after`) + pastille de statut ou texte muet. Le second texte vient de `subtitle()` ([sheet-list.ts:260](../../../apps/ui/src/app/bible/sheet-list.ts)) : statut, sinon tags, sinon type.
- Styles : [styles.css:167-175](../../../apps/ui/src/styles.css) et [styles.css:445-451](../../../apps/ui/src/styles.css) pour le panneau, [styles.css:411-420](../../../apps/ui/src/styles.css) pour `.sheet-row`. Les règles d'avatar (`.sheet-row .avatar`) sont scopées à `.sheet-row`, donc inopérantes dans le panneau.
- Glisser/déposer natif HTML5 déjà utilisé dans [narrative-strip.ts:27-125](../../../apps/ui/src/app/structure/narrative-strip.ts) (`draggable`, `dragover` avec indicateur avant/après, `drop`). Aucune dépendance CDK dans `apps/ui/package.json`.
- La carte des liens est la route `bible/map` ([bible.routes.ts:5](../../../apps/ui/src/app/bible/bible.routes.ts)), libellé i18n `bible.map` (« Carte de liens »).

## Conception retenue

### 1. Composant partagé `SheetIdentity` (`wyon-sheet-identity`)

Nouveau fichier `apps/ui/src/app/bible/sheet-identity.ts`, à côté de `sheet-avatar.ts`.

- Entrée : `sheet = input.required<SheetSummary>()`.
- Rendu : `wyon-sheet-avatar` + nom + seconde ligne (pastille de statut colorée, sinon tags, sinon type). C'est exactement le contenu actuel de `.sheet-row`, déplacé.
- Affichage seul : aucun lien ni bouton dedans. `subtitle()` migre depuis `SheetList` vers le composant (il injecte `StatusStore` et `TranslocoService`).
- Les styles `.sheet-row .avatar` et `.row-text` deviennent des styles du composant (classe `.sheet-identity`), partagés par construction.
- Liste : la ligne devient `<li class="sheet-row"><a [routerLink] ...><wyon-sheet-identity [sheet]="sheet" /></a></li>`. Le lien enveloppe le composant ; le pseudo-élément `a::after` est conservé.
- Panneau : l'en-tête de la carte est un `<button>` (replier/déplier) qui enveloppe le même composant.
- Le composant prend un `SheetSummary` : dans le panneau, il est alimenté par `BibleStore.byId()`, donc disponible sans attendre le chargement du détail. Le détail (`Sheet`) n'est chargé que pour le corps déplié.

Alternative écartée : un second composant « compact » propre au panneau. Contraire à la décision « exactement le même composant ».

### 2. `SheetCard`

- En-tête : `<header class="card-head">` avec le bouton replier (contenant `wyon-sheet-identity`) et, à droite, un groupe d'actions : épingler (punaise), modifier (crayon, `routerLink` vers `/bible/sheets/:id`), fermer (croix). Icônes en SVG inline (pas de librairie d'icônes dans le projet), avec `aria-label` (`panel.pin`, `panel.unpin`, `panel.edit`, `panel.close`) et `aria-pressed` sur la punaise.
- Visibilité : les actions sont masquées par défaut et visibles sur `:hover` et `:focus-within` de la carte (donc atteignables au clavier). La punaise reste visible quand `entry().pinned`.
- Supprimés : badge `auto`, type dans l'en-tête, boutons flèches, lien texte « Modifier la fiche ». Les clés i18n `panel.auto`, `panel.move-up`, `panel.move-down` sont retirées des trois fichiers `languages/*/ui.json`.
- Corps déplié (`sheet-card-body`), lecture seule, dans cet ordre : type (texte discret) et tags (pastilles), champs renseignés (`filledFields`, présentés en grille libellé/valeur avec libellé discret en petites capitales), liens (avatar réduit via `wyon-sheet-avatar` + titre cliquable + libellé du lien, clic = `panel.open`), extrait du corps, apparitions.
- Style : nouveau bloc CSS « sheet-card » remplaçant [styles.css:167-175](../../../apps/ui/src/styles.css) et [styles.css:445-451](../../../apps/ui/src/styles.css) : carte `--surface` avec bordure et ombre légère, padding 0.6rem 0.75rem, espacement vertical constant (gap) entre les cartes, séparateur discret entre en-tête et corps, bordure `--accent` si épinglée. Aucune nouvelle variable de thème.

### 3. Glisser/déposer

- `SheetPanelService.move(id, delta)` est remplacé par `moveTo(id, targetId, edge: 'before' | 'after')` (même sémantique que `drop` du store de structure). Les entrées gardent leurs autres propriétés ; une cible identique ou inconnue est un no-op.
- `SheetPanel` porte l'état de glisser : `dragId` et `hint` (signaux), comme dans [narrative-strip.ts:83-125](../../../apps/ui/src/app/structure/narrative-strip.ts), avec le bord calculé sur l'axe vertical (`clientY`). `SheetCard` reçoit `[dropHint]` (`'before' | 'after' | null`) et émet `dragStarted`, `dragOver`, `dropped`, `dragEnded`. L'indicateur est une barre d'accent en haut ou en bas de la carte.
- Seul l'en-tête est `draggable` (le corps reste sélectionnable).
- Pas de réordonnancement au clavier (décision produit) ; le glisser/déposer natif ne couvre pas le tactile.

Alternative écartée : `@angular/cdk/drag-drop`. Nouvelle dépendance pour un besoin déjà couvert par le motif natif existant dans le dépôt.

### 4. Bouton vers la carte des liens

Dans `SheetPanel`, premier élément de la section, avant le `h2` : `<a class="btn block-link" routerLink="/bible/map" data-testid="panel-map">` pleine largeur, icône réseau en SVG inline, libellé `bible.map`. Pas de nouvelle clé i18n.

## Conséquences vérifiées

- `sheet-list.spec.ts` utilise `row.querySelector('a')` ([l.19](../../../apps/ui/src/app/bible/sheet-list.spec.ts)), `.avatar` (l.28) et `row-status` (l.152-155) : ces sélecteurs restent valides si le `data-testid="row-status"` est conservé sur la pastille du composant partagé. À vérifier en exécutant le spec.
- `sheet-panel.spec.ts` référence `card-pin`, `card-collapse`, `card-close`, `card-follow`, `card-links-title` ; `card-up` et `card-down` disparaissent. Le test « pin » lit le texte `Unpin` ([l.62](../../../apps/ui/src/app/shell/panel/sheet-panel.spec.ts)) : il passe à `aria-pressed` / `aria-label`.
- `sheet-panel.service.spec.ts` (« closes, pins, collapses and reorders ») : la partie `move` est remplacée par `moveTo`.
- `docs/features/sheet-panel.md` : mettre à jour « réordonner » (glisser/déposer) et retirer la distinction auto dans l'affichage.
- Aucun changement de format de projet, de `@wyon/core` ni de l'API : changement purement UI.

## Tests

- `sheet-identity.spec.ts` : avatar (initiale / couleur / image), nom, statut coloré, repli sur tags puis type.
- `sheet-list.spec.ts` : ajusté, doit continuer à passer.
- `sheet-panel.spec.ts` : bouton carte des liens (présent, route `/bible/map`, avant le titre), carte repliée = composant partagé sans corps, actions au survol et punaise visible si épinglée, absence du badge `auto`, carte dépliée (type, tags, champs, liens, extrait, apparitions), glisser/déposer (avant/après, cible invalide).
- `sheet-panel.service.spec.ts` : `moveTo` (avant, après, no-op).

## Découpage en tâches d'implémentation

1. [#49](https://github.com/marmotz/wyon/issues/49) : composant partagé d'identité de fiche (avatar, nom, statut), utilisé par la liste.
2. [#50](https://github.com/marmotz/wyon/issues/50) : refonte de la carte du panneau (actions au survol, corps déplié). Dépend de #49.
3. [#51](https://github.com/marmotz/wyon/issues/51) : réordonnancement par glisser/déposer et mise à jour du doc. Dépend de #50.
4. [#52](https://github.com/marmotz/wyon/issues/52) : bouton pleine largeur vers la carte des liens. Indépendante.
