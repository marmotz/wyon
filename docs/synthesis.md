# Synthèse fonctionnelle de WYON

Clôture de la phase de discussion fonctionnelle. Ce document résume ce que WYON propose ; le détail est dans les fichiers liés et chaque choix est tracé dans [decisions.md](decisions.md).

## En une phrase

Une **application desktop** qui permet à un auteur de **noter ses idées, construire son univers, structurer et écrire son oeuvre, suivre sa progression et échanger avec ses relecteurs**, sans jamais lui imposer de méthode.

## Principes directeurs

- **Le logiciel s'adapte à l'auteur** (architecte, jardinier, inspiré) et **la liberté est le maître mot** : rien d'obligatoire, tout complétable plus tard ([vision.md](vision.md)).
- **Souris pour organiser** (glisser-déposer, liens tracés, carte de liens), **clavier pour écrire** ; toute action souris a un équivalent dans la palette et un raccourci paramétrable ([ux-principles.md](ux-principles.md)).
- **Fichiers locaux, texte lisible**, lecture tolérante, aucune IA dans WYON mais des skills pour l'IA externe de l'auteur.
- Synchronisation et co-écriture : **plus tard**, jamais obligatoires.

## Ce que fait WYON

| Domaine | Contenu | Détail |
|---|---|---|
| Capture | Note libre ouverte en un geste, classée plus tard en fiche ou en texte | [quick-capture.md](features/quick-capture.md), [inbox.md](features/inbox.md) |
| Bible | Fiches (personnage à identités multiples, lieu, objet, organisation, événement, idée, environnement, documentation avec médias), liens, carte de liens filtrable | [sheet-types.md](features/sheet-types.md), [world-building.md](features/world-building.md) |
| Structure | Sections (groupes) et textes (contenu), étiquettes libres, deux ordres (chronologique, narratif), ordre relatif, frises, arcs | [structure.md](features/structure.md) |
| Écriture | Un texte à la fois avec onglets, styles littéraires, panneau de fiches automatique, actions sur sélection, notes dans la marge, versions fines | [writing.md](features/writing.md), [sheet-panel.md](features/sheet-panel.md), [annotations.md](features/annotations.md), [versions.md](features/versions.md) |
| Apparence et typographie | Texte centré justifié, thèmes clairs et sombres, polices lisibles, profils de typographie et de mise en page | [editor-appearance.md](features/editor-appearance.md), [typography-profiles.md](features/typography-profiles.md) |
| Progression | Comptage, objectifs, statuts modifiables, série et calendrier d'écriture | [progress.md](features/progress.md) |
| Retours éditoriaux | Export Word, import du Word annoté, traitement des propositions, réponses | [word-exchange.md](features/word-exchange.md), [collaboration.md](features/collaboration.md) |
| Cohérence | Vérification des fichiers à l'ouverture, non bloquante ; contrôles du récit par skills pour IA externe | [consistency-check.md](features/consistency-check.md), [ai-integration.md](features/ai-integration.md) |
| Navigation | Une fenêtre, espaces, palette d'actions, accueil du projet, démarrage paramétrable | [ux/screens.md](ux/screens.md) |
| Réglages | Globaux (langue, historique, raccourcis, statuts, profils, polices, démarrage) et par projet | [settings.md](features/settings.md) |
| Langues | Interface et oeuvre en français, anglais, américain | [localization.md](features/localization.md) |

## Les trois profils d'auteur servis

- **Architecte** : Bible et Plan d'abord, apparitions prévues, panneau de fiches qui s'ouvre tout seul à l'écriture.
- **Jardinier** : écrit tout de suite, crée fiches et liens depuis le texte sélectionné.
- **Inspiré** : capture rapide, classement quand il veut.

## Feuille de route

Voir [roadmap.md](roadmap.md).

## Points laissés à vérifier ou à préciser

- **Typographie** : confirmer les règles de départ (français, anglais, américain) auprès d'une référence typographique fiable ([research/typography-and-fonts.md](research/typography-and-fonts.md)).
- **Polices** : licence et rendu de chaque police candidate (seule Atkinson Hyperlegible Next a été vérifiée) ([features/editor-appearance.md](features/editor-appearance.md)).
- **Aides à l'écriture sans IA** (répétitions, conseils intégrés) : principe retenu, mais listes de mots, seuils de détection et contenu des conseils non détaillés ([features/assistance.md](features/assistance.md)).
- **Skills pour IA externe** : familles retenues (action et cohérence), mais contenu précis non détaillé ([features/ai-integration.md](features/ai-integration.md)).
- **Étude de marché** : aucune donnée trouvée sur les pratiques des maisons d'édition françaises ([research/editor-workflow-market.md](research/editor-workflow-market.md)).

## Implications à discuter dans la phase technique

Sans rien décider, voici ce que les besoins fonctionnels imposeront d'examiner :
- format de fichiers texte lisible, **lecture tolérante** et vérification de cohérence à l'ouverture ;
- lecture et écriture de **.docx** avec modifications suivies, commentaires et repères invisibles ;
- **comparaison de textes** (versions, import Word sans suivi) ;
- **carte de liens** fluide avec des centaines de fiches ;
- éditeur de texte riche piloté au clavier, avec notes en marge ;
- lecture de médias (images, sons, vidéos) intégrés ;
- internationalisation et profils de typographie ;
- application desktop, fichiers locaux, synchronisation et co-écriture à anticiper pour plus tard.
