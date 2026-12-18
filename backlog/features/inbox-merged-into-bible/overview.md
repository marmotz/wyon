# Boîte de réception fusionnée dans la bible

**Statut** : tâches créées — voir [technical.md](technical.md)

## Contexte

La boîte de réception est un espace séparé (D91, D92) : une note de capture y est classée en nouvelle fiche ou nouveau texte, puis disparaît de la boîte (D17). L'auteur doit alors retourner dans la bible pour retrouver ce qu'il vient de créer. Le parcours est jugé peu pratique.

L'idée : la bible sert elle-même de boîte de réception, et les fiches non affectées s'y retrouvent facilement (statut ou type « à classer »).

Contraintes actuelles à garder en tête : une note est un texte libre sans type, alors qu'une fiche a toujours un type ; la boîte offre aussi la destination « nouveau texte dans le plan », la scission par sélection et la corbeille récupérable.

## Objectif

Supprimer le va-et-vient entre la boîte de réception et la bible : une capture se retrouve et se classe au même endroit que le reste des fiches.

## Décisions actées

- L'espace « Boîte de réception » disparaît de la barre latérale.
- Le classement se fait dans la capture rapide elle-même, sous la page blanche : « Texte » (part dans l'écriture) ou un type de fiche.
- Un texte capturé va à la **racine du plan** (pas de choix de section).
- Les notes restantes (projets existants, dépôt par une IA, capture interrompue) sont converties en **fiches idée** à l'ouverture du projet.
- Sélecteur : deux boutons Texte / Fiche, puis la liste des types quand Fiche est choisi.
- Plus de scission par sélection ni de corbeille de notes.
- Le sélecteur est toujours visible et le **dernier choix est préselectionné** : fermer la capture l'enregistre avec ce choix, sans décision à prendre (D9, D5).
