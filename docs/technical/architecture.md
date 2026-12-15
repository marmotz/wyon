# Organisation du code, tests et distribution

Sujet 9 du [plan technique](README.md). Prolonge T5 (logique métier séparée de l'interface et de la coque). Les prototypes ont été fusionnés dans le dépôt (npm workspaces) : voir « État de l'implémentation » en fin de document.

**Décisions : T34 à T38.**

## Organisation (T34, T35)

```
wyon/
  packages/
    core/        TypeScript pur : format, liens, frises, versions, règles de typographie
    exchange/    Word, ePub, PDF, Markdown, texte : en mémoire uniquement
  apps/
    shell/       Electron : processus principal, préchargement, accès au disque
    ui/          Angular : interface
  languages/     paquets de langue (chaînes d'interface et profil de typographie)
  docs/          dont docs/ai, généré pour les IA externes
```

- **`core` ne touche jamais au disque ni au système.** Il reçoit une interface (`ProjectStore`) que `shell` implémente avec `fs` et qu'un test implémente en mémoire. Exemple du prototype : `checkProject(store)` lit les fiches, applique la lecture tolérante (T12) et le contrôle des liens (T16) ; l'adaptateur disque est dans `apps/shell/src/fs-store.ts` et refuse de sortir du dossier du projet.
- **Le processus principal possède le disque, l'export et l'import.** L'interface Angular appelle une API étroite et typée (`WyonApi`, définie dans `core`) exposée par `contextBridge`. `ipcRenderer` n'est jamais exposé.
- Réglages de la fenêtre : `contextIsolation` et `sandbox` actifs, `nodeIntegration` désactivé (valeurs de l'application de référence d'Electron), ouverture de fenêtres et navigation refusées.

### Garde-fous automatiques

| Mécanisme | Ce qu'il empêche | Vérifié par |
|---|---|---|
| `core` compilé avec `lib: ES2023` et sans types Node (`types: []`) | Importer `node:fs`, utiliser `document` ou `process` | 4 tests qui compilent des fichiers fautifs |
| Règles `dependency-cruiser` (`npm run boundaries`) | `core` vers Node, Electron, Angular ou une application ; `ui` vers `shell` ou Node ; `shell` vers `ui` | 5 tests sur des arborescences fautives et saines ; contrôle de l'arbre réel : aucune violation (33 modules) |

## Tests (T36)

| Couche | Outil | Prototype |
|---|---|---|
| Logique (`core`, adaptateur disque) | Vitest | 52 tests dans `core` (dont 9 de frontières), 4 dans `shell` |
| Composants Angular | Vitest via `ng test` | 3 tests (affichage du rapport, annulation, hors coque) |
| Bout en bout | Playwright 1.66.0 (`_electron.launch`) | Voir « État de l'implémentation » |

Les tests de bout en bout remplacent la boîte de dialogue native par un appel dans le processus principal (`dialog.showOpenDialog`), sans code de test dans l'application. L'isolation est vérifiée de l'intérieur de la page : pas de `require`, de `process` ni d'`ipcRenderer`, et `window.wyon` n'expose que `openProject`. **Contrôle de validité :** en retirant les gardes de navigation, le test d'isolation échoue (navigation vers une page externe constatée).

## Distribution (T37)

**electron-builder 26.18.0 (MIT)**, un fichier de configuration pour trois systèmes : AppImage, deb et rpm sur Linux, NSIS sur Windows, DMG sur macOS. Les mises à jour automatiques d'`electron-updater` 6.8.11 couvrent ces mêmes cibles, mais elles **sont hors de la première version** : elles supposent un serveur de publication et un appel réseau, à trancher à part. Electron Forge a été écarté : pas de fabrique AppImage officielle sur npm.

Essayé sur Linux (CachyOS, x64) :

| Cible | Résultat |
|---|---|
| Application non empaquetée (`--dir`) | Construite (276 Mo), lancée par Playwright : `isPackaged` vrai, fenêtre ouverte, bouton actif |
| AppImage | Construite (126 Mo), lancée 8 s sans plantage (avec `--appimage-extract-and-run`) |
| deb | Construit (101 Mo) par `fpm` téléchargé par l'outil, sans `dpkg-deb` installé |
| rpm | **Échec** : `rpmbuild` absent de la machine de construction |
| NSIS (Windows), DMG (macOS) | **Non essayés** |

## Trouvailles à retenir (T38)

- **Une seule version de TypeScript : 6.0.** Angular 22 impose `>=6.0 <6.1` (pair de `compiler-cli`) ; `dependency-cruiser` ne gère pas TypeScript 7.0. Les prototypes `editor` (6.0), `word`, `versions` et `typography` (7.0.2) devront s'aligner à la fusion.
- **npm 11 bloque les scripts d'installation par défaut.** Les approbations se déclarent dans `allowScripts` (`esbuild` approuvé, `@parcel/watcher`, `lmdb`, `msgpackr-extract` et `electron-winstaller` refusés ; cette liste est à relire à la création du vrai dépôt).
- **Le binaire d'Electron se télécharge au premier lancement** (« Downloading Electron binary »). La machine d'intégration continue aura besoin du réseau, ou d'un cache, à cette étape.
- **electron-builder exige une version d'Electron exacte** (`45.7.0`, pas `^45.7.0`).
- **Il faut des métadonnées** : `homepage` et mainteneur pour le deb ; `executableName` sinon l'exécutable porte le nom du paquet (`@wyonshell`) ; `artifactName` sinon le chemin du deb contient `@wyon/`.
- L'interface se charge par `file://` dans Electron avec un `<base href="">` vide (le `--base-href ./` du prototype cassait le rechargement, voir ci-dessus) : les scripts de modules d'Angular fonctionnent, aucun protocole personnalisé nécessaire.
- Un `throw` synchrone dans l'adaptateur disque cassait les promesses attendues (`read` devait être `async`) : corrigé, le test de sortie du dossier le couvre.

## État de l'implémentation

- **Tests unitaires** : Vitest dans `core`, `exchange` et `shell` ; composants Angular via `ng test`. Un test du paquet `shell` compile le préchargement et vérifie qu'il ne demande que `electron` : le préchargement est exécuté dans un bac à sable qui ne charge aucun module Node, et une dépendance transitive (la bibliothèque YAML lit `process`) l'avait fait échouer en silence, sans `window.wyon`. Le préchargement importe donc ses noms d'opérations par `@wyon/core/operations`, une entrée légère de `core`.
- **Bout en bout** (`apps/shell/e2e`, `npm run e2e`) : application Electron construite, lancée sans affichage (`--ozone-platform=headless`, fenêtre redimensionnée par le test car la plateforme en ouvre une de 1 pixel), un dossier de données par lancement, un dossier de projet temporaire. Les boîtes de dialogue natives sont remplacées depuis le test, dans le processus principal (`dialog.showOpenDialog`, `dialog.showSaveDialog`), sans code de test dans l'application. Parcours : création de projet, capture et classement, fiche et lien écrit des deux côtés, écriture avec contrôle du fichier Markdown et des caractères typographiques, plan réordonné au clavier et écrit dans `plan.yaml`, export Markdown vers un fichier (et annulation), changement de langue enregistré, isolation, rechargement. Chaque test échoue s'il reste une erreur dans la console de la page.
- **Défauts trouvés par ces tests sur l'application réelle** (tous corrigés) : préchargement non chargé (ci-dessus) ; `inject()` appelé après un `await` dans l'initialiseur de l'application (NG0203) ; `<base href="./">` qui, avec le routage par fragment, faisait pointer l'URL vers le dossier et non vers `index.html` : un rechargement (Ctrl+R) donnait `ERR_FILE_NOT_FOUND` (la base est désormais vide) ; cartes de la carte de liens déformées par le thème de Foblex Flow.
- **Captures d'écran** : `WYON_E2E_SHOTS=dossier npm run e2e` enregistre les écrans principaux d'un projet rempli.

## Limites et non fait

- **Windows et macOS** : paquets non construits ni testés ; la construction d'un DMG demande macOS. Une intégration continue sur trois systèmes est nécessaire (non configurée).
- **Signature de code** et notarisation : non étudiées ; il faut des certificats (coût et démarches non vérifiés). electron-builder ne signe pas les paquets Linux (documentation).
- **Mises à jour automatiques** : non faites (voir ci-dessus).
- **Rechargement de la fenêtre** : le processus principal garde le projet ouvert, mais l'interface repart de l'écran des projets (rouvrir depuis les récents).
- **Hot reload** pendant le développement (Angular en direct dans Electron) : non essayé.
- **Intégration continue**, publication, version et journal des modifications : non traités.
- **Taille** : 100 à 126 Mo par paquet, avant l'ajout de Tiptap et des autres dépendances.
