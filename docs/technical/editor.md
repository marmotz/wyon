# Éditeur de texte riche

Sujet 4 du [plan technique](README.md). Besoins d'origine : D69 à D80 ([../features/writing.md](../features/writing.md), [../features/annotations.md](../features/annotations.md)).

**Décisions : T13 (Tiptap), T14 (typographie), T15 (syntaxes du fichier).**

## Choix

- **Tiptap 3.35.2** (MIT, moteur ProseMirror) avec **ngx-tiptap 15.0.0** (MIT, Angular 22 ou plus) et l'extension officielle **`@tiptap/markdown`** (MIT). Un éditeur de code (CodeMirror) a été écarté : il montrerait les symboles Markdown à l'auteur.
- **Typographie : les vrais caractères sont écrits dans le fichier** (guillemets français, espaces insécables, apostrophe, points de suspension, tiret cadratin). Les retraits, l'interligne et la justification restent dans le profil, pas dans le fichier (D82).
- Extensions de notes de bas de page et de commentaires de Tiptap : non retenues (liées à une offre payante, licence non vérifiée). WYON écrit les siennes.

## Prototype

Application Angular `prototypes/editor/` : un texte de 30 000 mots (175 000 caractères, 76 notes, liens, commentaires), éditeur Tiptap, notes affichées dans une marge à hauteur de leur renvoi, mesures de lecture, d'écriture et de saisie. Navigateur intégré, une seule exécution : ordre de grandeur.

### Syntaxes retenues dans le fichier (T15, provisoires)

| Élément | Syntaxe | Remarque |
|---|---|---|
| Lien vers une fiche | `[Marie](wyon:fiche/ID)` | Lien Markdown ordinaire, lisible partout |
| Renvoi de note | `[^n1]` | Note de bas de page Markdown |
| Définition de note | `[^n1]: {author todo} texte` | Après le texte, dans l'ordre des renvois. Les marqueurs entre accolades portent le type (`author`, `review`) et l'état (`todo`, `done`). Sans marqueur : note de bas de page |
| Commentaire sur un passage | `{==passage==}{>>commentaire<<}` | CriticMarkup |
| Dialogue | `— texte` | Texte ordinaire |

Les définitions de notes sont **hors de l'éditeur** : elles se lisent dans le fichier, s'affichent dans la marge et se réécrivent à l'enregistrement. Une définition sans renvoi (orpheline) est conservée, rien ne se perd (D23).

### Résultats

| Mesure | Résultat |
|---|---|
| Aller-retour fichier, éditeur, fichier (30 000 mots, 175 000 car., notes, liens, commentaires) | **Identique** |
| Même test à 100 000 mots (583 000 caractères) | Identique |
| Lecture du Markdown dans l'éditeur | 52 ms (30 000 mots), 82 ms (100 000 mots) |
| Sérialisation | 7 ms (30 000 mots), 12 ms (100 000 mots) |
| Calcul de la marge (76 notes, 245 notes) | 1,7 ms, 3,6 ms |
| Saisie, durée d'une transaction au milieu du texte (médiane / 95e centile / max) | 30 000 mots : 2,3 à 2,7 / 4,1 à 4,2 / 6,5 à 7,5 ms. 100 000 mots : 8,3 / 9,8 / 22 ms |
| Typographie à la frappe, caractère par caractère | Guillemets français avec espaces insécables, apostrophe, points de suspension, tiret cadratin : **validé** (test automatique et frappe réelle) |

Un texte de 30 000 mots est déjà très long pour un chapitre ; le seuil de gêne éventuel se situe donc bien au-delà d'un usage normal.

### Pièges et limites

- **Texte collé ou dicté d'un bloc** (collage, dictée, saisie assistée) : aucune règle de typographie ne s'applique, comme dans la plupart des éditeurs. D'où une commande « réappliquer le profil typographique » à prévoir (conséquence de T14). Pour les tests, il faut taper caractère par caractère.
- L'éditeur doit être créé avec un élément (même détaché) pour qu'ngx-tiptap l'accroche ; sans cela, la vue n'existe pas.
- Avertissement de linkifyjs : le schéma `wyon:` n'est pas déclaré à l'initialisation. Cela n'affecte pas la lecture des liens, seulement la détection automatique d'adresses tapées. À régler en déclarant le schéma avant la première utilisation.
- Dans les tests sous jsdom, la marge ne se calcule pas (pas de moteur de mise en page) ; elle n'est vérifiée que dans le navigateur.
- Non testé : annuler et rétablir avec des notes, saisie par méthode d'entrée (IME), notes de plusieurs paragraphes (le prototype lit une définition par ligne), tableaux, plusieurs textes ouverts, polices réelles, accessibilité au clavier de la marge, sélection sur plusieurs marques.
- Non construit : la marge complète (icônes, états, bulles, liste par texte), les commandes (palette, raccourcis configurables), le diff de versions.

## Conséquences

- La [spécification du fichier](file-format.md) intègre ces syntaxes (provisoires, à valider à l'usage).
- Un **registre unique de commandes** doit relier palette, raccourcis et menus (D64, D83) ; Tiptap fournit les commandes d'édition, WYON le registre.
