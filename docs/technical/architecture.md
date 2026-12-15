# Organisation du code, tests et distribution

Sujet 9 du [plan technique](README.md). Prolonge T5 (logique métier séparée de l'interface et de la coque). Prototype : `prototypes/architecture/` (npm workspaces).

**Décisions : T34 à T38.**

## Organisation (T34, T35)

```
wyon/
  packages/
    core/        TypeScript pur : format, liens, frises, versions, règles de typographie
    exchange/    Word, ePub, PDF (docx, jszip) : prévu, non créé dans le prototype
  apps/
    shell/       Electron : processus principal, préchargement, accès au disque
    ui/          Angular : interface
  docs/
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
| Bout en bout | Playwright 1.66.0 (`_electron.launch`) | 4 tests sur l'application construite : ouverture d'un projet avec rapport, annulation, isolation, navigation |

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
- L'interface se charge par `file://` dans Electron avec `--base-href ./` : les scripts de modules d'Angular fonctionnent, aucun protocole personnalisé nécessaire.
- Un `throw` synchrone dans l'adaptateur disque cassait les promesses attendues (`read` devait être `async`) : corrigé, le test de sortie du dossier le couvre.

## Limites et non fait

- **Windows et macOS** : paquets non construits ni testés ; la construction d'un DMG demande macOS. Une intégration continue sur trois systèmes est nécessaire (non configurée).
- **Signature de code** et notarisation : non étudiées ; il faut des certificats (coût et démarches non vérifiés). electron-builder ne signe pas les paquets Linux (documentation).
- **Mises à jour automatiques** : non faites (voir ci-dessus).
- **`packages/exchange`** non créé ; le code Word, de comparaison de versions et de typographie des autres prototypes n'est pas encore déplacé dans `core`. Le code de versions de `prototypes/versions` utilise `node:fs` : il devra passer par le port `ProjectStore` (écriture à ajouter au port).
- **Écriture sur le disque** : le port ne sait que lire ; l'écriture (sauvegarde des textes, versions, liens écrits des deux côtés) est à définir, avec écriture atomique par fichier.
- **Hot reload** pendant le développement (Angular en direct dans Electron) : non essayé.
- **Intégration continue**, publication, version et journal des modifications : non traités.
- **Taille** : 100 à 126 Mo par paquet, avant l'ajout de Tiptap et des autres dépendances.
