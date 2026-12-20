# Vérification de cohérence des fichiers

Vérifie que les fichiers du projet sont utilisables. Rien n'est jamais bloquant (D9, D55).

## À l'ouverture du projet

1. WYON vérifie la cohérence structurelle des fichiers.
2. S'il y a des erreurs, le **bloc Cohérence de l'accueil du projet liste les problèmes** et propose des outils pour les corriger.
3. L'auteur peut corriger, ou les laisser et continuer : le projet s'ouvre dans tous les cas.

## Problèmes détectés

Pour l'instant :
- **ordre contradictoire** entre fiches (chronologique ou narratif) ;
- **lien vers une fiche inexistante** ;
- **champ inexistant** ou inconnu dans une fiche ;
- **format de valeur incompréhensible ou non autorisé** dans un champ.

La liste pourra s'allonger. Ces problèmes viennent d'éditions manuelles ou par une IA (voir [ai-integration.md](ai-integration.md)) ; l'interface de WYON ne peut pas les créer.

## Réparer

Chaque problème a une réparation (bouton sur sa ligne) :

- **immédiate** quand rien n'est perdu : identifiant manquant, lien ou ordre à sens unique, doublon, lien ou ordre vers soi-même ;
- **après confirmation** quand une information est retirée ou remplacée : référence cassée, valeur ou champ inutilisable, en-tête illisible (l'ancien contenu reste dans le texte) ;
- **après un choix de l'auteur** : identifiant en double, type inconnu, ordre contradictoire ;
- un **format plus récent** peut être forcé vers le format connu après avertissement, mettre WYON à jour restant préférable.

Le bouton global traite en une fois tout ce qui ne demande pas de choix (les deux premiers cas), après avoir affiché la liste de ce qui sera fait et des recommandations. Le format plus récent n'en fait jamais partie.

Toute réparation copie d'abord les fichiers modifiés dans `.wyon-repair/`.

## Sur la fiche concernée

Le problème est **ré-affiché là où il se trouve** : sur la fiche A, le champ d'ordre en conflit est mis en **rouge** avec un message ("incohérent"). Même chose pour un champ au format incorrect. Les **mêmes outils de correction** qu'à l'ouverture sont disponibles ; l'auteur peut aussi ignorer l'erreur.

## Si le fichier est abîmé

- WYON affiche tout ce qu'il arrive à lire et permet de l'utiliser (D23).
- Seule une fiche **entièrement illisible** ne peut être exploitée : WYON dit alors à l'auteur qu'il doit la corriger lui-même.

## Principes

- On signale, on propose des outils, l'auteur décide.
- Un problème non corrigé reste visible mais ne bloque rien.
