# Sheet panel redesign

**Statut** : tâches créées — voir [technical.md](technical.md)

## Contexte

Les fiches du panneau (`wyon-sheet-card`) ont un rendu jugé amateur : marges et paddings peu soignés, en-tête surchargé (nom, type, badge « auto », épingler, monter, descendre, fermer), pas d'avatar, champs peu lisibles. La liste des fiches de la bible, elle, affiche déjà un avatar, le nom et le statut de façon plus claire.

## Objectif

Rendre les fiches du panneau plus jolies et plus compréhensibles, avec la même identité visuelle que la liste des fiches, et donner un accès direct à la carte des liens depuis le haut du panneau.

## Décisions actées

- Refonte visuelle des fiches du panneau : revoir les marges et paddings, supprimer l'aspect amateur.
- L'avatar de la fiche est affiché dans le panneau.
- Fiche repliée : seuls l'avatar, le nom et le statut sont visibles, exactement comme dans la liste des fiches. Il doit s'agir du même composant partagé entre la liste et le panneau (pas une copie du rendu).
- Fiche dépliée : les champs renseignés sont affichés en lecture seule, avec une présentation retravaillée et plus agréable.
- En haut du panneau : un bouton pleine largeur qui redirige vers la carte des liens.
- Composant partagé : affichage seul (avatar, nom, statut). Le parent décide du clic (replier dans le panneau, ouvrir l'éditeur dans la liste).
- Bouton pleine largeur vers la carte des liens : tout en haut du panneau, au-dessus du titre, avec icône.
- Actions de la fiche : au survol de la card, une icône punaise (épingler) et une croix (fermer). Une fiche épinglée garde sa punaise visible en permanence.
- Un bouton pour modifier la fiche (icône crayon) apparaît aussi au survol, à côté de la punaise et de la croix ; le lien texte « Modifier la fiche » disparaît.
- Réordonnancement par glisser/déposer ; les flèches haut/bas sont supprimées.
- Le badge « auto » est supprimé : les fiches ouvertes automatiquement ne sont plus distinguées.
- Fiche dépliée : type, tags, tous les champs renseignés, liens cliquables (ouvrent la fiche dans le panneau), extrait du corps et apparitions, le tout en lecture seule.
