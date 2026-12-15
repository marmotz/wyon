# WYON - Documentation

WYON (Write Your Own Novel) est un outil clé en main pour écrire des nouvelles, des romans, etc., et pour organiser les idées qui y mènent.

Phase actuelle : phase fonctionnelle et phase technique closes ; la phase 1 (auteur seul), la phase 1 bis (retours Word, exports) et la phase 1 ter (ouverture aux IA externes) sont implémentées. Voir l'état ci-dessous. Installation et commandes : [../README.md](../README.md).

## État de l'implémentation

| Phase de la [feuille de route](roadmap.md) | État | Où |
|---|---|---|
| 1 : socle d'un auteur seul | Implémentée : accueil et projets, capture rapide, boîte de réception, bible et carte de liens, plan, frises et arcs, éditeur Tiptap avec typographie par langue, notes en marge, panneau de fiches, versions, progression, typographie, cohérence, réglages | `packages/core`, `apps/ui`, `apps/shell` |
| 1 bis : retours Word, exports | Implémentée : export Word, Markdown, texte brut, ePub et PDF ; import du Word annoté ; écran Retours | `packages/exchange`, `apps/ui/src/app/feedback`, `apps/ui/src/app/exchange` |
| 1 ter : IA externes | Implémentée : documentation du format, skills d'action et de cohérence, générées depuis le code ([ai/README.md](ai/README.md)) ; aucune IA ni serveur dans WYON | `packages/core/src/ai-docs.ts`, `docs/ai/` |
| 2 : co-écriture, synchronisation | Non commencée dans l'application ; prototypes et études seulement ([technical/sync.md](technical/sync.md), [technical/sync-server.md](technical/sync-server.md)) | |

Vérifié : tests unitaires (`npm test`), types, frontières d'architecture, et tests de bout en bout sur l'application Electron réelle, lancée sans affichage (Playwright). Parcours couverts : création de projet, capture et classement d'une note, fiche et lien, écriture d'un texte (Markdown et caractères typographiques sur le disque), réordonnancement du plan, export Markdown vers un fichier, changement de langue, isolation (ni `require`, ni `process`, ni `ipcRenderer`), rechargement.

Non vérifié ou à faire : Windows et macOS (aucun paquet construit), signature de code, mises à jour automatiques, intégration continue, rpm (outil absent de la machine de construction), accessibilité au lecteur d'écran, dates de la boîte de réception affichées au format américain quelle que soit la langue, projet fermé dans l'interface après un rechargement de la fenêtre (rouvrir depuis les projets récents).

## Index

| Fichier | Contenu |
|---|---|
| [synthesis.md](synthesis.md) | **Synthèse fonctionnelle** : point d'entrée pour comprendre WYON |
| [vision.md](vision.md) | Vision, public cible, principes directeurs |
| [ux-principles.md](ux-principles.md) | Principes d'ergonomie (souris vs clavier, adaptabilité) |
| [features/quick-capture.md](features/quick-capture.md) | Capture d'inspiration hors cadre, classement a posteriori |
| [features/inbox.md](features/inbox.md) | Boîte de réception : classement des notes de capture (proposition) |
| [features/world-building.md](features/world-building.md) | Bible : personnages, lieux, objets, idées, liens |
| [features/structure.md](features/structure.md) | Structure de l'oeuvre, plan, arcs narratifs |
| [features/writing.md](features/writing.md) | Expérience d'écriture, styles, raccourcis, versions |
| [features/progress.md](features/progress.md) | Suivi de progression, objectifs, statuts |
| [features/assistance.md](features/assistance.md) | Aides à l'écriture sans IA |
| [features/ai-integration.md](features/ai-integration.md) | Intégration d'une IA externe : format lisible, skills, tolérance |
| [ai/README.md](ai/README.md) | Documentation du format et skills pour une IA externe (générés depuis le code, en anglais) |
| [features/annotations.md](features/annotations.md) | Notes de bas de page, notes d'auteur, commentaires |
| [features/versions.md](features/versions.md) | Historique, différences, restauration fine |
| [features/editor-appearance.md](features/editor-appearance.md) | Mise en page, thèmes, polices |
| [research/typography-and-fonts.md](research/typography-and-fonts.md) | Recherche : typographie des dialogues et polices |
| [features/typography-profiles.md](features/typography-profiles.md) | Profils de typographie globaux et réutilisables |
| [features/export.md](features/export.md) | Formats d'export |
| [features/collaboration.md](features/collaboration.md) | Co-auteurs, relecteurs, éditeur, propositions, conflits |
| [features/word-exchange.md](features/word-exchange.md) | Export et import Word en détail (proposition) |
| [features/storage-and-sync.md](features/storage-and-sync.md) | Fichiers locaux, synchronisation, projets et bibliothèque |
| [features/localization.md](features/localization.md) | Langues de l'interface et typographie de l'oeuvre |
| [features/sheet-types.md](features/sheet-types.md) | Types de fiches et champs conseillés (proposition) |
| [ux/screens.md](ux/screens.md) | Écrans et navigation (proposition) |
| [features/sheet-panel.md](features/sheet-panel.md) | Panneau de fiches automatique et manuel |
| [features/consistency-check.md](features/consistency-check.md) | Vérification de cohérence des fichiers, non bloquante |
| [features/settings.md](features/settings.md) | Réglages globaux et par projet |
| [roadmap.md](roadmap.md) | Feuille de route fonctionnelle par phases |
| [research/editor-workflow-market.md](research/editor-workflow-market.md) | État des lieux : échanges avec éditeurs et relecteurs |
| [technical/README.md](technical/README.md) | Phase technique : plan des sujets, coque desktop, décisions techniques |
| [decisions.md](decisions.md) | Journal des décisions prises |
| [open-questions.md](open-questions.md) | Questions encore ouvertes |

## Conventions

- Documentation rédigée en français, noms de fichiers en anglais.
- Un fichier par sujet, rester court ; découper dès qu'un fichier grossit.
- Toute décision validée est reportée dans [decisions.md](decisions.md).
