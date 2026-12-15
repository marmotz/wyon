# Stockage et synchronisation (vue utilisateur)

Approche fonctionnelle uniquement : ce que cela change pour l'auteur.

## Fichiers locaux, lisibles

- Les données du projet sont des **fichiers locaux** que l'auteur possède et maîtrise.
- Format **texte lisible** plutôt que binaire opaque. Avantages voulus :
  - sauvegardes simples, à la façon de l'auteur ;
  - synchronisation avec l'outil de son choix s'il le souhaite ;
  - lisibilité par un humain ou par une IA externe de son choix (voir [ai-integration.md](ai-integration.md)) ;
  - aucun enfermement (voir [export.md](export.md)).
- Lecture tolérante : un fichier imparfait ne doit pas devenir illisible.

## Synchronisation

Cas d'usage :
- Un seul auteur sur plusieurs ordinateurs : une modification sur A se retrouve sur B.
- Plusieurs co-auteurs (voir [collaboration.md](collaboration.md)) : les modifications des uns arrivent chez les autres, avec gestion des conflits.

Règles :
- **Pas prioritaire** pour un auteur seul : il peut synchroniser ses fichiers avec ses propres outils.
- **Requise dès qu'on propose le travail à plusieurs co-auteurs** : la fusion et la gestion des conflits en dépendent.
- Ni "en ligne obligatoire", ni "hors ligne obligatoire" : option, jamais contrainte.

## Unité de travail

- Un **projet par oeuvre** (une nouvelle, un roman, etc.).
- À garder en tête : une **bibliothèque partageable entre projets** pour les sagas et univers communs. Pas pour la première version, mais rien ne doit l'empêcher.
