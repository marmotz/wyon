# Boîte de réception fusionnée dans la bible : conception technique

Product : [overview.md](overview.md). Décisions reprises : l'espace disparaît, classement dans la capture (deux boutons Texte / Fiche puis liste des types), dernier choix préselectionné, texte à la racine du plan, notes restantes migrées en fiches idée.

## État actuel (vérifié)

- Capture : `CaptureService` écrit une **note** dès la première frappe puis la met à jour (`apps/ui/src/app/shell/capture/capture.service.ts`, `persist()`), l'overlay est `quick-capture.ts`. Fermer = `close()` (Échap, Ctrl+Entrée, bouton, clic hors dialogue).
- Classement : `ProjectService.classifyNote(id, target, selection?)` (`packages/core/src/project-service.ts:1114`) crée une fiche (`createSheetNow`) ou un texte (`createTextNow`) puis supprime la note ; titre = première ligne (`splitTitle`). `ClassifyTarget` : `packages/core/src/ops.ts:210`. `Placement` sans `parentId` = racine du plan (`ops.ts:126`).
- Espace : `inbox` dans `apps/ui/src/app/spaces.ts:53` (badge `inboxCount`), raccourcis `Alt+n` calculés depuis l'ordre des espaces `main` (`shell-commands.ts:24-33`), lien « boîte de réception » et compteur sur l'accueil (`home/project-home.ts:31,67`).
- Dossier `inbox/` documenté pour les IA (`packages/core/src/ai-docs.ts:125,252`) : une IA peut y déposer des notes.
- Ouverture d'un projet : `ProjectService.open` (`project-service.ts:277`) fait migration de format, charge, vérifie.

## Alternatives

**Capture : tampon ou création directe.**
- Retenu : la note reste le **tampon d'écriture** (sauvegarde à chaque frappe, comme aujourd'hui), et à la fermeture on appelle `classifyNote` avec le choix. Raison : aucun nouveau cas dans le noyau, rien n'est perdu en cas de plantage, le titre (première ligne) est calculé une seule fois à la fin.
- Écartée : créer la fiche ou le texte dès la première frappe. Elle impose de renommer la fiche à chaque frappe de la première ligne et de supprimer puis recréer l'élément si l'auteur change de choix en cours d'écriture.

**Notes restantes (projets existants, dépôt par une IA, plantage en pleine capture).**
- Retenu : une étape **idempotente à chaque ouverture de projet**, pas une migration de format. Une migration (`migrations.ts`, `FORMAT_VERSION = 2`) ne tourne qu'une fois et ne couvrirait pas les notes déposées ou laissées après coup.
- Chaque note de `inbox/` devient une fiche de type `idea` via `classifyNote(id, { kind: 'sheet', type: 'idea' })`. Ordre sûr déjà garanti : l'élément est créé avant la suppression de la note. Une note vide est supprimée.
- `inbox/.trash/` est laissé tel quel (ce que l'auteur avait supprimé ne revient pas), sans interface.

## Conception

### Noyau (`packages/core`)
1. `ProjectService.adoptNotes(): Promise<number>` : liste `INBOX_DIR`, applique la règle ci-dessus, retourne le nombre de fiches créées. Appelée dans `ProjectService.open`, après la migration de format et avant `loadProject`, pour que le rapport de cohérence voie les nouvelles fiches.
2. `open` renvoie un nouveau champ `adopted?: number` ; `OpenedProject` (`packages/core/src/api.ts:14`, comme `migrated`) le porte jusqu'à l'interface.
3. Retrait de l'API devenue sans usage : `listInbox`, `inboxCount`, `trashNote`, `restoreNote`, `listTrash`, `deleteNotePermanently`, `emptyTrash`, le type `NoteSummary`, et le paramètre `selection` de `classifyNote` (plus de scission). Restent `captureNote`, `updateNote`, `getNote` (tampon de capture) et `classifyNote`. Les entrées correspondantes de `ops.ts` (interface ~l.384-396, table ~l.497-504) sont supprimées, ainsi que leurs gestionnaires dans l'app Electron (`apps/shell/src/bridge.ts`, `channels.ts`) et le mock (`apps/ui/src/app/core/api/mock-api`).
4. `ai-docs.ts` : la section « Inbox » dit désormais de créer une **fiche idée** (`templates/idea.md`) et non une note ; le dossier `inbox/` n'est plus décrit comme un dépôt IA (il ne sert que de tampon interne).

### Capture rapide (`apps/ui`)
5. `CaptureService` : nouveaux signaux `kind: 'text' | 'sheet'` et `sheetType: SheetType`. `close()` : arrête le sauvegarde différée, écrit le tampon, puis si le corps n'est pas vide appelle `classifyNote` (`{ kind: 'text' }` sans `parentId`, ou `{ kind: 'sheet', type }`), puis `project.touch()` et rechargement de la bible si chargée (comme `InboxStore.classify`). Échap, Ctrl+Entrée, bouton et clic hors dialogue ont le même effet. Plus de `refreshInboxCount`.
6. `QuickCapture` : sous la zone de texte, deux boutons Texte / Fiche (`aria-pressed`), et la liste des types (même rendu que `wyon-type-select` de la bible, `bible/type-select.ts`) visible quand Fiche est actif. Le message d'état dit où ira la capture.
7. Dernier choix : `kind` et `sheetType` mémorisés par appareil dans `UiPrefs` (`core/settings/ui-prefs.ts`, clé `wyon.ui-prefs`, nouveaux champs `captureKind`, `captureSheetType`, valeurs par défaut `sheet` et `idea`).
8. Après classement : message court « classé en <type> » (notifier), pas de navigation forcée.

### Navigation
9. Suppression de l'entrée `inbox` de `SPACES` et du dossier `apps/ui/src/app/inbox/` (composant, store, tests). Les `Alt+n` suivants se décalent d'un cran (calculés, rien à coder) : à noter dans les docs de raccourcis. Retrait de `NAV_ICONS.inbox` si inutilisé ailleurs, des clés `nav.inbox`, `inbox.*`, `cmd.inbox.*` des trois `ui.json`, des commandes palette `inbox.*`.
10. Accueil : le raccourci « Boîte de réception » est retiré ; le compteur de notes (`stat-notes`) est remplacé ou retiré (à choisir à l'implémentation, le compteur n'a plus de sens sans boîte).
11. `ProjectState.inboxCount` et `refreshInboxCount` supprimés.
12. Au premier affichage après l'ouverture, si `adopted > 0` : message d'info « N notes converties en fiches idée » (même mécanisme que `project.migrated`, `project-state.ts`).

### Docs
13. `docs/features/inbox.md` supprimé ; `docs/features/quick-capture.md` décrit le classement à la capture ; D91 et D92 sont complétées par une nouvelle décision (« la boîte de réception disparaît, le classement se fait à la capture ») dans `docs/decisions.md`.

## Conséquences vérifiées

- Plus de scission d'une note ni de corbeille de notes : acceptés (overview). Le classement partiel d'un texte reste possible dans l'éditeur (D70).
- Une capture non vide est classée à la fermeture même si l'auteur n'a rien choisi (dernier choix préselectionné) : une capture ne peut plus rester « en attente ».
- Plantage pendant l'écriture : la note du tampon devient une fiche idée à la prochaine ouverture (étape 1).
- Un dépôt de notes par une IA pendant que l'app est ouverte n'est adopté qu'à la prochaine ouverture ; les nouvelles instructions IA demandent de toute façon une fiche idée directement.
- Tests à adapter : `capture.service.spec.ts`, `quick-capture.spec.ts`, `spaces.spec.ts`, `nav.spec.ts`, `shell-commands.spec.ts`, `app-shell.spec.ts`, `command-palette.spec.ts`, `project-home.spec.ts`, `project-state.spec.ts`, `i18n.spec.ts`, `mock-api.spec.ts`, côté noyau `project-service-inbox.spec.ts`, `meta-inbox.spec.ts`, `consistency.spec.ts`, e2e `projects.e2e.ts` et `screenshots.e2e.ts`. Tests à créer : `adoptNotes` (note → fiche idée, note vide supprimée, relance sans effet, corbeille intacte), capture classée en texte à la racine et en fiche du type choisi, mémoire du dernier choix.

## Découpage en tâches d'implémentation

1. [#54](https://github.com/marmotz/wyon/issues/54) : noyau, convertir les notes restantes en fiches idée à l'ouverture (`adoptNotes`, `adopted`, doc IA).
2. [#55](https://github.com/marmotz/wyon/issues/55) : capture rapide, classement en texte ou en type de fiche, dernier choix mémorisé.
3. [#56](https://github.com/marmotz/wyon/issues/56) : suppression de l'espace Boîte de réception, accueil, info des notes converties. Dépend de #54 et #55.
4. [#57](https://github.com/marmotz/wyon/issues/57) : retrait de l'API inbox, corbeille et scission devenues inutiles. Dépend de #56.
5. [#58](https://github.com/marmotz/wyon/issues/58) : documentation et décision. Dépend de #55 et #56.
