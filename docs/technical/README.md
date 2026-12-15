# Phase technique

Ouverte après la clôture de la phase fonctionnelle (D95). Principe : **la technique découle des besoins**, décrits dans [../synthesis.md](../synthesis.md). Chaque choix est justifié par un besoin fonctionnel et tracé dans [decisions.md](decisions.md).

**Phase close : voir le [bilan](assessment.md).**

**Implémentation : voir « État de l'implémentation » dans [../README.md](../README.md) et [architecture.md](architecture.md).**

## Sujets, dans l'ordre proposé

| # | Sujet | Besoin fonctionnel à l'origine | État |
|---|---|---|---|
| 1 | Cadre : plateformes, préférences | Application desktop unique (D27) | Fait (T1, T2) |
| 2 | Technologie de l'application desktop (web ou natif) | Éditeur riche, médias, carte de liens | Fait : Electron et TypeScript (T3, T4), voir [desktop-shell.md](desktop-shell.md) |
| 2 bis | Framework d'interface (par exemple Angular, React, Vue, Svelte) | Composants riches, état partagé, tests | Fait : Angular (T6), carte de liens avec Foblex Flow après prototype (T7), voir [ui-framework.md](ui-framework.md) |
| 3 | Format des fichiers du projet | Texte lisible, lecture tolérante, versions, IA externe (D14, D22, D23) | Fait : dossier Markdown et YAML (T8 à T12), voir [file-format.md](file-format.md) ; syntaxes à préciser |
| 4 | Éditeur de texte riche | Clavier d'abord, notes en marge, styles littéraires, typographie par langue | Fait : Tiptap (T13 à T15), prototype validé, voir [editor.md](editor.md) |
| 5 | Carte de liens et frises | Liens tracés à la souris, centaines de fiches | Fait : liens dans les deux fiches, frises par relations et dates (T16 à T19), voir [map-and-timelines.md](map-and-timelines.md) ; rendu des frises à construire |
| 6 | Import et export Word, autres formats | Échange éditeurs (D25, D93, D94) | Fait pour Word : T21 à T25, voir [word-exchange.md](word-exchange.md) ; ePub et PDF à construire |
| 7 | Versions et comparaison de textes | Historique fin (D72 à D74, D80) | Fait : T26 à T29, voir [versions.md](versions.md) ; écrans à construire |
| 8 | Internationalisation et profils de typographie | Trois variantes de langue (D46, D82) | Fait : T30 à T33, voir [typography-and-languages.md](typography-and-languages.md) ; règles à confirmer auprès d'une référence |
| 9 | Organisation du code, tests, distribution | Qualité, maintenabilité | Fait : T34 à T38, voir [architecture.md](architecture.md) ; Windows, macOS, signature et intégration continue à faire |
| 10 | Préparation de la synchronisation et de la co-écriture | Phase 2, à ne pas empêcher (D21) | Fait : T39 à T43, voir [sync.md](sync.md) ; serveur : sujet 11 |
| 11 | Serveur de synchronisation et chiffrement | Co-écriture et plusieurs ordinateurs (D96, D97) | Fait en prototype : T44 à T47, voir [sync-server.md](sync-server.md) ; partage entre co-auteurs, comptes réels, exploitation et RGPD à faire |
