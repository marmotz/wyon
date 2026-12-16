# Couleur dans les statuts d'avancement

**Statut** : tâches créées — voir [technical.md](technical.md)

## Contexte

Les statuts d'avancement des textes (ceux listés dans l'espace Progression, en puces, et affichés sur chaque texte) sont aujourd'hui rendus sans couleur distinctive. Difficile de repérer d'un coup d'oeil l'état d'avancement.

## Objectif

Associer une couleur à chaque statut d'avancement pour les distinguer visuellement.

## Décisions actées

- Chaque statut d'avancement a une couleur.
- Les statuts sont configurés dans le projet, plus dans les réglages de l'app : ils sont partagés avec les collaborateurs, qui voient tous les mêmes statuts.
- À la création d'un projet, deux statuts par défaut : `todo` orange, `done` vert.
- La configuration (ajout, renommage, couleur) se fait sur la page d'accueil du projet, plus dans les réglages de l'app.
- Un statut ajouté exige le choix d'une couleur à la création.
- Choix dans une palette de teintes prédéfinies (contraste testé), pas de couleur libre.
- Une seule couleur par statut ; l'app adapte le contraste pour chacune des 5 palettes.
- Le cas « sans statut » reste neutre et non modifiable.
- Affichage : espace Progression, arbre/liste des textes, éditeur, sélecteur de statut.
- Le libellé du statut reste toujours affiché : la couleur s'ajoute, ne remplace jamais.
- Migration des projets existants : les statuts de l'app sont copiés dans le projet, et ceux sans couleur reçoivent une teinte automatique de la palette.
- Les statuts disparaissent des réglages de l'app.

## Dépend de

[file-format-migrations](../file-format-migrations/overview.md) : le mécanisme de version et de migration est une feature séparée, prérequise.
