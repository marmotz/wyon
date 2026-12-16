# Custom avatar for sheets in the bible

**Statut** : tâches créées — voir [technical.md](technical.md)

## Contexte

Dans la bible, chaque carte de fiche affiche un avatar généré : un pastille avec la première lettre du titre de la fiche. Cette initiale n'apporte aucune information utile à l'utilisateur.

## Objectif

Permettre à l'utilisateur de personnaliser l'avatar d'une fiche en choisissant une couleur et une image, tout en conservant l'avatar actuel (initiale) comme valeur par défaut.

## Décisions actées

- L'avatar par défaut (initiale du titre) est conservé tant que rien n'est personnalisé.
- Couleur : choisie dans une palette fixe de couleurs prédéfinies (pas de sélecteur libre).
- Image : importée depuis un fichier local, copiée dans les données de l'app (pas de lien vers le chemin d'origine, pas d'URL web).
- Choix exclusif : une fiche a soit une couleur (avec l'initiale), soit une image, jamais les deux.
- Visibilité : l'avatar personnalisé s'affiche dans la liste de la bible et se modifie depuis l'édition de la fiche.
- Palette fixe : les 8 couleurs déjà utilisées pour les arcs, plus un choix « défaut ».
- L'image est recadrée en miniature carrée à l'import et stockée comme fichier dans le projet, référencée par la fiche.
- Si le fichier image est supprimé du projet ensuite, la référence est abandonnée et la fiche retrouve son avatar par défaut.
