# Avatar personnalisé des fiches : conception technique

Voir [overview.md](overview.md) pour les décisions produit.

## État actuel

- L'avatar est purement présentationnel : `<span class="avatar">{{ initial(sheet.title) }}</span>` dans [sheet-list.ts:81](../../../apps/ui/src/app/bible/sheet-list.ts), style dans [styles.css:366](../../../apps/ui/src/styles.css) (fond `--accent-soft`, texte `--accent`).
- Une fiche est un fichier `fiches/*.md` avec front matter, lu/écrit par `parseSheet` / `serializeSheet` ([sheet.ts](../../../packages/core/src/sheet.ts)). Les clés inconnues survivent via `extra` (T12).
- `ProjectStore` ([ports.ts](../../../packages/core/src/ports.ts)) est texte uniquement (`read` / `write` en string). Implémentations : `createFsStore` ([fs-store.ts](../../../apps/shell/src/fs-store.ts)) et `createMemoryStore` ([memory-store.ts](../../../packages/core/src/memory-store.ts)).
- Les opérations projet sont déclarées dans `ProjectOps` + le registre `NAMES` ([ops.ts](../../../packages/core/src/ops.ts)) ; le shell enregistre un canal IPC par nom et le preload les expose automatiquement ([session.ts](../../../apps/shell/src/session.ts), [bridge.ts](../../../apps/shell/src/bridge.ts)). Aucune CSP à contourner.
- Palette existante : `ARC_COLORS` ([arc-colors.ts](../../../apps/ui/src/app/structure/arc-colors.ts)), 8 couleurs.

## Modèle de données

Nouvelle clé de front matter `avatar`, exclusive (couleur OU image) :

```yaml
avatar: { color: "#1c7ed6" }          # initiale sur fond coloré
avatar: { image: avatars/<id>.png }   # image
```

Absente : avatar par défaut. `Sheet` gagne `readonly avatar?: SheetAvatar` avec :

```ts
type SheetAvatar = { readonly color: string } | { readonly image: string };
```

`SheetSummary` gagne le même champ optionnel, pour que la liste n'ait pas besoin de `getSheet` par ligne.

Lecture tolérante (D23) : `parseSheet` lit `avatar` ; une forme invalide est signalée dans `readIssues`, l'avatar est ignoré et la valeur reste dans `extra`. `serializeSheet` écrit `avatar` entre `appearances` et les champs du type.

Couleur : validée côté core contre `^#[0-9a-f]{6}$` (pas contre la palette, pour ne pas figer le core sur l'UI). La palette fixe vit dans l'UI.

## Stockage de l'image

Alternatives écartées : data URI dans le front matter (alourdit chaque lecture de `listSheets`, qui relit tous les fichiers) ; copie de l'original (formats et poids non bornés).

Retenu : fichier binaire dans le projet, `avatars/<id-de-la-fiche>.png`, miniature carrée PNG 128x128 produite côté UI (canvas : recadrage centré puis réduction) avant envoi. Le nom étant dérivé de l'id, une nouvelle image écrase l'ancienne (écriture atomique) et il n'y a jamais d'orphelin à nommer.

`ProjectStore` est étendu, sans toucher aux méthodes texte :

```ts
readBytes(path: string): Promise<Uint8Array>;   // rejette si absent
writeBytes(path: string, content: Uint8Array): Promise<void>; // atomique, crée les dossiers
```

- `createFsStore` : factoriser `writeWhole` pour accepter `string | Uint8Array` (aujourd'hui `handle.writeFile(content, 'utf8')`), garder `inside()` pour la garde de chemin.
- `createMemoryStore` : `files` est `Map<string, string>` ; ajouter une seconde `Map<string, Uint8Array>` `binaries`, avec `exists` / `remove` / `list` qui couvrent les deux.

`remove` et `exists` existants servent déjà aux deux types de fichiers.

## Opérations (core)

Ajout à `ProjectOps` et à `NAMES` :

```ts
setSheetAvatar(id: string, avatar: SheetAvatarInput | null): Promise<Sheet>;
getSheetAvatarImage(id: string): Promise<Uint8Array | null>;
```

`SheetAvatarInput` = `{ color: string } | { image: Uint8Array }` (les octets PNG ; le chemin est décidé par le core). `null` rétablit l'avatar par défaut.

`setSheetAvatar` dans `ProjectService` (via `this.serial`, comme `updateSheet`) :

1. Couleur : valide le format, écrit `avatar: { color }`, supprime `avatars/<id>.png` s'il existe.
2. Image : vérifie l'en-tête PNG et une taille max (64 Ko, très au-dessus d'un 128x128), `writeBytes('avatars/<id>.png')`, puis écrit `avatar: { image: 'avatars/<id>.png' }`. Ordre fichier d'abord, front matter ensuite : un arrêt entre les deux laisse un fichier orphelin inoffensif, jamais une référence cassée.
3. `null` : retire la clé et supprime le fichier.

`getSheetAvatarImage` : retourne les octets ou `null`.

Suppression d'une fiche : `deleteSheet` supprime aussi `avatars/<id>.png`.

## Image supprimée du projet

Décision : si le fichier référencé n'existe plus, l'information est supprimée et on revient à l'avatar par défaut.

- Lecture : `listSheets` et `getSheet` testent `store.exists(avatar.image)` ; si absent, `avatar` est omis du résultat.
- Écriture : la fiche retournée n'a plus `avatar`, donc la prochaine sauvegarde (`saveSheet` après `updateSheet`) réécrit le front matter sans la clé. Aucune réécriture de fichier n'est faite à la simple lecture (`check` et `list` ne modifient rien, cf. `check` documenté « Reads, never writes »).
- Coût : un `exists` par fiche à image dans `listSheets`, négligeable.

Le chemin lu dans le front matter est revalidé : il doit être exactement `avatars/<id>.png` pour la fiche concernée, sinon traité comme absent (un fichier édité à la main ne peut pas faire lire un autre fichier du projet).

## Interface

- `BibleStore` : cache `avatarUrls: Record<id, string>` de `blob:` URLs, remplies à la demande via `getSheetAvatarImage` pour les fiches dont `avatar.image` est défini, révoquées au remplacement et à la fermeture du projet.
- Nouveau composant partagé `wyon-sheet-avatar` (`apps/ui/src/app/bible/sheet-avatar.ts`) : entrées `sheet` (id, title, avatar). Rend soit `<img>` (alt vide, décoratif), soit l'initiale sur fond `avatar.color`, soit l'initiale par défaut. Texte de l'initiale en blanc sur couleur de palette (les 8 couleurs d'`ARC_COLORS` sont assez saturées ; contrôle de contraste à faire en tâche). Remplace le `<span class="avatar">` de [sheet-list.ts:81](../../../apps/ui/src/app/bible/sheet-list.ts) et est réutilisable par `sheet-card`.
- Édition : dans l'en-tête de [sheet-editor.ts](../../../apps/ui/src/app/bible/sheet-editor.ts) (`.detail-head`, ligne 38), un bloc « Avatar » avec l'aperçu, les 8 pastilles de `ARC_COLORS` + une pastille « défaut », un bouton « Choisir une image » (`<input type="file" accept="image/*">`, sélecteur côté interface, pas de canal IPC natif) et un bouton « Retirer ». L'avatar s'applique immédiatement (`setSheetAvatar`), il ne passe pas par le brouillon de la fiche ni par l'indicateur « non enregistré », car c'est une opération distincte du patch de texte.
- Miniature : fonction pure `toAvatarPng(file: Blob): Promise<Uint8Array>` (`createImageBitmap` + canvas 128x128, recadrage centré), isolée pour être testable. Fichier illisible ou non image : message via `Notifier`, aucun changement.
- `WyonApi` (shell) : rien à ajouter, les deux nouvelles opérations suivent le mécanisme générique. Le `mock-api` UI implémente les deux opérations en mémoire.
- i18n : nouvelles clés (`sheet.avatar`, `sheet.avatar-color`, `sheet.avatar-image`, `sheet.avatar-remove`, `sheet.avatar-error`) dans les fichiers de messages fr et en, sous le contrôle de `messages.spec.ts`.

## Conséquences vérifiées

- Les fichiers `avatars/*.png` vivent dans le dossier projet : ils sont versionnés avec le projet (git) et ne sont ni listés ni chargés par `loadProject` (qui ne lit que `fiches/`, `textes/`, `inbox/`).
- Les frontières (`npm run boundaries`) sont respectées : le core n'importe rien de Node, `Uint8Array` suffit ; l'UI ne touche pas au shell.
- Export (docx, pdf, epub, markdown) : les avatars n'y figurent pas, aucun impact.
- Une fiche sans `avatar` se sérialise octet pour octet comme aujourd'hui (T40).

## Tests

- core : `sheet.spec` (aller-retour de `avatar`, forme invalide, clé inconnue conservée), `project-service.spec` (couleur, image, remplacement, retrait, suppression de fiche, fichier manquant, PNG invalide, taille max), `memory-store.spec` (binaire).
- shell : `fs-store.spec` (`writeBytes` / `readBytes`, garde de chemin, atomicité).
- ui : `sheet-avatar` (3 rendus), `sheet-list.spec`, `sheet-editor.spec` (choix couleur, import, retrait), `mock-api.spec`, `toAvatarPng`.
- e2e : un scénario dans `apps/shell/e2e` (choix d'une couleur, visible dans la liste).

## Découpage en tâches d'implémentation

1. [#36](https://github.com/marmotz/wyon/issues/36) : modèle de données et front matter (aucune dépendance)
2. [#37](https://github.com/marmotz/wyon/issues/37) : lecture et écriture binaires dans `ProjectStore` (aucune dépendance)
3. [#39](https://github.com/marmotz/wyon/issues/39) : opérations core `setSheetAvatar` et `getSheetAvatarImage` (dépend de #36, #37)
4. [#40](https://github.com/marmotz/wyon/issues/40) : composant d'avatar, cache d'images, liste de la bible (dépend de #39)
5. [#41](https://github.com/marmotz/wyon/issues/41) : édition dans la fiche, miniature, i18n, e2e (dépend de #40)
