# Choix de la technologie de l'application desktop

Sujets 1 et 2 du [plan technique](README.md).

**Décision (T3, T4) : technologie web, dans Electron, avec TypeScript.** Priorité retenue : aboutir vite avec un éditeur riche de qualité, grâce aux composants mûrs de l'écosystème web. Le natif en Rust a été comparé et écarté, principalement à cause du chantier de l'éditeur riche. Le prototype comparatif proposé plus bas n'est donc plus nécessaire.

Une première version de ce document partait du principe qu'une interface web s'imposait, sans comparer à une application native : l'objection de l'auteur était fondée, la comparaison ci-dessous a été ajoutée avant de trancher.

## Cadre

- Plateformes visées dès le départ : **Linux, Windows, macOS** (T1).
- Pas de préférence technologique imposée (T2).

## Besoins fonctionnels qui pèsent sur ce choix

| Besoin | Pourquoi c'est déterminant |
|---|---|
| Éditeur de texte riche piloté au clavier : styles mêlés, notes de bas de page, pastilles et notes en marge, texte justifié, césure, typographie par langue (D69 à D77, D82) | C'est la pièce la plus difficile du logiciel |
| Rendu du texte **identique** sur les trois systèmes | Typographie fine, export fidèle |
| Lecture d'images, sons et vidéos intégrés (D41, D48) | Lecture fiable sur les trois systèmes |
| Carte de liens avec des centaines de fiches (D60) | Dessin interactif, fluide |
| Fichiers locaux, import et export .docx, comparaison de textes (D14, D93, D94) | Bibliothèques disponibles dans le langage choisi |
| Séances d'écriture longues | Stabilité, légèreté, mises à jour |

## Trois familles d'options

### A. Interface web dans Electron

Embarque Chromium et Node.js : rendu identique partout, un seul langage (TypeScript). Application plus lourde. Beaucoup de composants déjà faits pour l'édition riche (par exemple ProseMirror : schéma de document, vues personnalisées de noeuds, décorations, raccourcis clavier, sérialisation JSON, d'après sa documentation).

### B. Interface web dans Tauri

Utilise la webview du système (WebView2 sur Windows, WKWebView sur macOS, webkitgtk sur Linux) et un coeur en Rust. Application légère, mais deux moteurs de rendu différents, donc différences de plateforme à gérer, et deux langages.

### C. Application native en Rust

Une bibliothèque d'interface native (Slint, iced, egui, etc.), sans navigateur. D'après les documentations consultées :
- **iced** : le widget d'édition multi-ligne fourni est du texte brut ; le texte riche (spans colorés, gras) existe en affichage seulement, pas en édition.
- **Slint** : la zone d'édition de texte applique un style unique à tout le texte (taille, famille, italique), avec renvoi à la ligne et alignement ; pas de styles mêlés dans l'édition.
- Conséquence : l'éditeur riche de WYON (styles mêlés, notes en marge, justification, césure, curseurs et sélections, méthodes de saisie, annulation, accessibilité) serait **à construire presque entièrement soi-même**. Ce n'est pas impossible, mais c'est un chantier majeur.
- Avantages réels : application légère et rapide, un seul binaire, un seul langage (Rust) pour tout, **rendu maîtrisé et identique sur les trois systèmes** (la bibliothèque dessine elle-même), pas de dépendance à un navigateur.
- Limites à examiner : lecture de vidéos et de sons, carte de liens (à dessiner à la main), internationalisation, composants de l'écosystème moins nombreux.

(Les bibliothèques de lecture et d'écriture .docx n'ont pas été comparées : à voir pour chaque option.)

## Comparaison

| Critère | A. Electron | B. Tauri | C. Natif Rust |
|---|---|---|---|
| Éditeur riche | Composants mûrs | Composants mûrs | À construire |
| Rendu identique sur 3 systèmes | Oui | Non garanti | Oui |
| Poids et mémoire | Élevés | Faibles | Faibles |
| Langages | 1 | 2 | 1 |
| Médias | Pris en charge par le navigateur | Selon la webview | À assembler |
| Carte de liens | Bibliothèques web | Bibliothèques web | À construire |
| Temps pour un premier produit utilisable | Court | Court | Long |
| Maîtrise et durabilité à long terme | Dépend d'un écosystème web mouvant | Idem | Forte |

## Ce qui départage, côté auteur

Le choix dépend d'une priorité que seul l'auteur peut fixer :
- **Aboutir vite avec un éditeur riche de qualité** : option A (ou B).
- **Maîtrise, légèreté, durabilité, plaisir de coder en Rust**, au prix d'un chantier d'éditeur riche : option C.

## Méthode proposée pour trancher (non retenue)

Un **prototype limité dans le temps de la pièce la plus difficile** : l'éditeur (texte justifié avec césure, notes de bas de page, pastilles en marge, raccourcis clavier), réalisé dans les deux approches les plus plausibles. On juge sur pièces avant de s'engager. Rien à développer tant que l'auteur n'a pas validé cette démarche.

## Garde-fou commun

Quelle que soit l'option, la **logique métier** (lecture des fichiers, comparaison, import et export Word, vérification de cohérence) est séparée de l'interface, pour pouvoir changer d'interface plus tard sans tout réécrire.
