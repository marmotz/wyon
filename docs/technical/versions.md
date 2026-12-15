# Versions et comparaison de textes

Sujet 7 du [plan technique](README.md). Besoins d'origine : D72 à D74, D80 ([../features/versions.md](../features/versions.md)). Le stockage est fixé par T10 ([file-format.md](file-format.md)).

**Décisions : T26 à T29.** Prototype : `prototypes/versions/` (Node, 21 tests passent, typecheck OK).

## Choix

- **Calcul en deux niveaux** (T26) : bibliothèque `diff` 9.0.0 (BSD-3). D'abord les lignes (`diffArrays`), puis les mots (`diffWordsWithSpace`) seulement dans les paragraphes modifiés. La comparaison porte sur le **texte Markdown du fichier**, notes et commentaires compris.
- **Blocs lisibles** (T27) : deux changements séparés par au plus 3 mots inchangés (réglable) sont fusionnés en un bloc, sauf si une ligne vide les sépare. Chaque bloc porte sa position dans le texte courant, l'ancien passage et le nouveau.
- **Compteurs** (T27) : ajouts et suppressions en **mots**, entre la version et le texte courant (D73). Calculés à la lecture, rien n'est stocké.
- **Restauration par bloc** (T28) : prendre un bloc remplace le passage courant par l'ancien. L'écran recalcule la différence après chaque prise, donc les positions restent justes. Prendre tous les blocs restitue l'ancien texte à l'identique.
- **Affichage** (T29) : côte à côte et intégré sortent des mêmes blocs ; rendu en page HTML en lecture seule, pas dans l'éditeur Tiptap (aucune extension de comparaison libre vérifiée). Après une prise de bloc, le contenu Markdown est rechargé dans l'éditeur (l'identité du aller-retour est vérifiée, voir [editor.md](editor.md)).

## Ce que fait le prototype

- `saveVersion` : écrit l'instantané `.versions/<id du texte>/<horodatage>.md` à côté du fichier ; **ne crée rien** si le contenu est identique à la dernière version ; ne perd pas une version si deux sauvegardes tombent dans la même milliseconde ; élague aux 10 plus récentes (nombre réglable, 0 = illimité, D30).
- `listVersions` : plus récente d'abord, avec date et compteurs.
- `compareWithCurrent`, `diffHunks`, `applyHunk` : voir ci-dessus.

## Mesures (textes synthétiques, mots aléatoires)

| Texte | Compteurs d'une version | Blocs | Liste de 10 versions |
|---|---|---|---|
| 30 000 mots, 2 % de paragraphes modifiés | 4 ms | 4 ms (68 blocs) | 42 ms |
| 100 000 mots, 2 % | 6 ms | 10 ms (125 blocs) | 63 ms |
| 100 000 mots, 20 % | 28 ms | 33 ms (1090 blocs) | 278 ms |

Une prise de bloc : moins de 0,1 ms. Sans le premier niveau (différence par mots seule), 20 % de changement coûtait 930 ms par version.

## Vérifications

- Texte identique : aucun bloc, compteurs à zéro.
- Fusion des blocs : 0, 3 et 20 mots d'écart donnent 3, 2 et 1 blocs sur un cas contrôlé ; une ligne vide empêche la fusion.
- Ajouts seuls, suppressions seules, texte vide, absence de saut de ligne final.
- Marques Markdown (`[^id]`, `{==..==}{>>..<<}`, `{drapeaux}`) traitées comme des mots ordinaires, restauration exacte.
- **Test de propriété** : 60 textes aléatoires, 3 écarts de fusion, prise de tous les blocs un par un : l'ancien texte revient exactement.
- Disque : instantané lisible, pas de doublon, élagage à 10 et à un nombre configuré, illimité, deux sauvegardes simultanées, texte sans historique.

**Défaut trouvé et corrigé pendant les tests :** la différence par mots ignorait les espaces (`diffWords`), ce qui laissait des espaces en trop après restauration ; `diffWordsWithSpace` rend la restauration exacte.

## Limites et non fait

- **Aucun écran** : ni la liste, ni l'affichage côte à côte ou intégré, ni les boutons de prise de bloc. Seule la logique est prototypée.
- **Textes réels** : mesures faites sur des mots tirés au hasard ; de vrais textes (phrases répétées, longs paragraphes réécrits) peuvent se comporter autrement.
- **Marques Markdown dans l'affichage** : l'auteur verra `[^id]` ou `{>>` dans les blocs. À juger sur un écran réel ; un rendu qui masque ces marques reste possible.
- **Découpage plus fin que le mot** (caractères d'un mot modifié) : non fait ; un mot modifié est un bloc.
- **Déplacement d'un paragraphe** : vu comme une suppression et un ajout, pas comme un déplacement.
- **Quand exactement enregistrer** (changement de texte, fiche, fermeture de l'application) : à brancher sur l'application ; le prototype fournit la fonction à appeler.
- **Versions des fiches** : toujours non décidées (voir `file-format.md`).
