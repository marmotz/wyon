# Suivi de progression

Pilier validé. Détails en cours de discussion : la partie **Proposition** est à valider.

## Éléments déjà retenus

- Compteur de mots, objectifs par jour ou par projet.
- Statut par texte, section ou fiche : **À compléter** et **Fait** au départ, modifiables (voir plus bas).
- Série d'écriture et statistiques.
- Échéances et jalons.
- Statistiques sur la page d'accueil du projet (D66) : mots écrits, avancement par statut, objectifs, activité récente, problèmes en attente.
- Le statut d'avancement existe sur **toutes** les fiches (D39).

## Principes

- Optionnel : un auteur qui ne veut aucun objectif ne voit aucun objectif.
- Visible sans être intrusif (jamais de pression imposée).
- Les statuts s'appliquent aussi aux éléments de la [structure](structure.md).

## Proposition (à valider)

### Comptage

- Mots du manuscrit uniquement : les notes d'auteur et les fiches ne comptent pas ; les notes de bas de page comptent comme du texte.
- Deux chiffres : total du projet et mots écrits aujourd'hui (net des suppressions).
- Compteur visible dans l'éditeur, discret, masquable.

### Objectifs (tous optionnels)

- **Par jour** : un nombre de mots saisi par l'auteur ; sans saisie, calculé quand le projet a un objectif et une échéance (mots restants au matin, répartis sur les jours restants). Une valeur égale au calcul n'est pas enregistrée, pour qu'elle continue à suivre ; une valeur inférieure est signalée. Pas d'objectif de session.
- **Pour le projet** : un nombre de mots cible, avec éventuellement une date.
- **Pour une section ou un texte** : une longueur cible.
- Aucune pénalité en cas d'objectif manqué : on affiche l'écart, rien de plus.

### Statuts

- Liste de départ volontairement courte (D84) : **À compléter** et **Fait**. Pas de statut "final" : tout reste modifiable. Un élément sans statut est neutre.
- **Modifiable par l'auteur dans l'accueil du projet** (renommer, ajouter, supprimer), car chacun a son vocabulaire (par exemple ajouter "En cours" ou "Relu"). Les statuts sont propres à chaque projet (stockés dans `wyon.yaml`), pas aux réglages de l'application.
- **Une couleur par statut** (D84), choisie dans une palette prédéfinie : "À compléter" en orange, "Fait" en vert au départ. Le libellé reste toujours visible, la couleur ne porte jamais seule l'information. Un statut ne peut pas être supprimé tant qu'un texte ou une fiche l'utilise.
- Un statut se change en un geste (clic, raccourci, palette).
- La progression d'une section se déduit de ses textes (par exemple 3 textes sur 5 en "révisé").

### Affichage

- **Accueil du projet** : jauge globale, répartition par statut, activité des derniers jours.
- **Plan** : statut visible sur chaque texte, progression sur chaque section.
- **Espace Progression** : historique des jours d'écriture, série en cours, objectifs.
- **Carte de liens** : possibilité de colorer les fiches par statut.

### Série d'écriture

Retenue (D88). Compteur de **jours consécutifs où l'auteur a écrit**, du type "12 jours d'affilée", pour encourager la régularité. Optionnelle, désactivable.

### Calendrier d'écriture

Un **calendrier visuel à la façon des contributions GitHub** (D88) : chaque jour est une case, colorée plus ou moins foncée selon la quantité écrite (mots ou caractères). Il donne d'un coup d'oeil une carte de l'activité d'écriture sur l'année. Affiché dans l'espace Progression et, en version réduite, sur l'accueil du projet.
