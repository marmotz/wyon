# Bilan de la phase technique

Clôture des 11 sujets du [plan](README.md). 47 décisions techniques (T1 à T47), complétées par D96 et D97 côté produit. Rien n'est commité à ce jour.

## Pile retenue

| Couche | Choix |
|---|---|
| Plateformes | Linux, Windows, macOS (T1, T2) |
| Application | Electron, TypeScript, Angular (T3, T4, T6) ; carte de liens avec Foblex Flow (T7) |
| Éditeur | Tiptap (T13) |
| Données | Dossier de fichiers Markdown (front matter YAML) et YAML, identifiants stables, lecture tolérante (T8 à T12) |
| Échanges | Word (`docx`, import par lecture directe du .docx), ePub, PDF, Markdown, texte (T21 à T25) |
| Versions | `diff` en deux niveaux, lignes puis mots (T26 à T29) |
| Langues | Transloco, paquets de langue, profils de typographie (T30 à T33) |
| Code | Dépôt unique en espaces de travail npm : `core`, `exchange`, `shell`, `ui` ; ports et adaptateurs ; frontières imposées (T34, T35) |
| Tests | Vitest, tests de composants, Playwright sur Electron (T36) |
| Distribution | electron-builder (T37) |
| Synchronisation | Fusion asynchrone à trois voies côté client ; serveur SaaS payant, chiffrement de bout en bout, clé de récupération (T39 à T47, D96, D97) |

## Ce qui est prouvé par un prototype

| Prototype | Tests | Ce qu'il prouve |
|---|---|---|
| `link-map` (Angular 22) | 59 | Liens dans les deux fiches et leur contrôle, frises par relations et dates, Transloco (langue à chaud, pluriels) |
| `word` | 20 | Export et import Word avec suivi des modifications, commentaires et réponses, repères invisibles, ouverture dans LibreOffice |
| `versions` | 21 | Différences par mots exactes et restaurables, fusion des morceaux, compteurs |
| `typography` | 30 | Moteur de règles idempotent, trois profils, 100 000 mots en 71 ms |
| `architecture` | 52 + 4 + 3 + 4 E2E | Frontières imposées mécaniquement, isolation Electron, paquets AppImage et deb |
| `sync` | 44 | Fusion à trois voies, scénarios multi-clients et pannes, chiffrement de bout en bout, serveur HTTP minimal |

L'éditeur (`editor`) a été validé en prototype à l'étape 4 ; ses tests ne sont pas relancés ici.

Relancés à la clôture : `word` 20, `versions` 21, `typography` 30, `sync` 44, `link-map` 59, `architecture` (core 52, shell 4, ui 3) : tous passent.

## Ce qui reste non vérifié ou à faire

À traiter avant ou pendant la construction, par ordre d'importance pour le projet :

1. **Intégrer les prototypes dans le dépôt réel.** Les prototypes sont séparés et en deux versions de TypeScript (6.0 et 7.0.2) ; l'alignement sur 6.0 reste à faire. Le code des versions utilise `node:fs` et doit passer par le port `ProjectStore`, qui ne sait pas encore écrire.
2. **Windows et macOS :** paquets non construits, intégration continue sur trois systèmes, signature de code et notarisation (coûts non vérifiés), mises à jour automatiques.
3. **Word réel :** aucun test avec un fichier annoté par un vrai relecteur (reporté par vos soins).
4. **Typographie :** règles à confirmer auprès d'une référence (D90) ; intégration du moteur à Tiptap non faite.
5. **Écrans :** versions, conflits de synchronisation, carte de liens (rendu Foblex) et frises non construits.
6. **ePub et PDF** non prototypés.
7. **Serveur :** partage et révocation entre co-auteurs, comptes réels, retour en arrière non détecté, exploitation, tarifs, RGPD, TLS (voir [sync-server.md](sync-server.md)).
8. **Syntaxes provisoires** des liens, notes et commentaires (T15) à figer.

## Où lire quoi

[decisions.md](decisions.md) pour les choix ; un document par sujet pour les preuves et limites : [desktop-shell](desktop-shell.md), [ui-framework](ui-framework.md), [file-format](file-format.md), [editor](editor.md), [map-and-timelines](map-and-timelines.md), [word-exchange](word-exchange.md), [versions](versions.md), [typography-and-languages](typography-and-languages.md), [architecture](architecture.md), [sync](sync.md), [sync-server](sync-server.md).
