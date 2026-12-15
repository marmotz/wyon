# Multilingue et typographie

WYON est multilingue, à deux niveaux distincts.

## 1. Langue de l'interface

Menus, messages, aides : traduits.

## 2. Langue de l'oeuvre (typographie et conventions)

Chaque projet a sa langue d'écriture, indépendante de celle de l'interface. Elle détermine :
- la présentation des dialogues (tirets, guillemets) ;
- les règles de ponctuation et d'espaces (par exemple espaces insécables en français) ;
- les conventions de mise en forme à l'[export](export.md) ;
- les listes de mots pour les [aides à l'écriture](assistance.md) (répétitions, mots faibles).

## Anglais et américain

L'interface et l'oeuvre distinguent l'**anglais** et l'**américain**, chacun avec sa propre localisation (orthographe, ponctuation, conventions) (D46). Trois variantes au total : français, anglais, américain.

## Conventions de dialogue par langue (D77)

Chaque langue d'oeuvre applique ses propres règles de typographie, que l'auteur n'a pas à connaître :
- **Français** : tiret cadratin et espace insécable pour les répliques, ou guillemets « » ; espaces insécables avant la ponctuation haute (? ! : ;).
- **Américain** : guillemets doubles, ponctuation avant le guillemet fermant.
- **Anglais** : guillemets simples habituels, ponctuation après le guillemet fermant.

Ces règles forment les **profils de typographie de départ**, que l'auteur peut modifier et multiplier (voir [typography-profiles.md](typography-profiles.md)). Elles s'appliquent aux styles de base de l'éditeur. Résultats de recherche, limites et sources : [../research/typography-and-fonts.md](../research/typography-and-fonts.md). Les règles doivent être **vérifiées auprès d'une référence typographique fiable par langue** avant implémentation.

## Langues de départ

Français et anglais pour l'interface. Pour les conventions de l'oeuvre et de l'export, trois variantes : **français**, **anglais** et **américain** (conventions de ponctuation, guillemets, orthographe et modèles de manuscrit différents). Objectif : valider la façon d'ajouter une langue, pour en ajouter d'autres ensuite sans refonte.

## Principe

Ajouter une langue ne doit pas dépendre de l'équipe de départ : la structure doit permettre à d'autres de contribuer des langues.
