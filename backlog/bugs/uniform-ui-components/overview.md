# Composants d'interface non uniformes, menus déroulants en particulier

**Statut** : tâches créées — voir [technical.md](technical.md)

## Contexte

Les menus déroulants de l'application n'ont pas de composant commun :
- trois composants personnalisés séparés, `wyon-type-select`, `wyon-multi-select` et `wyon-choice-select` (enveloppé par `wyon-status-select` et `wyon-color-select`), qui ne partagent que des classes CSS globales ;
- 31 `<select>` natifs répartis sur 12 fichiers avec un style global à part ;
- `wyon-type-select` n'accepte que des types de fiche.

Conséquence : les mêmes défauts reviennent à chaque nouvel usage. Exemples constatés dans la capture rapide : le chevron absent (écrasé par le fond de `.btn`, corrigé ponctuellement dans `styles.css`) et la liste trop étroite, car sa largeur est calée sur celle du composant, ce qui ne marche que dans un formulaire en colonne.

Le même constat vaut plus largement pour les autres composants d'interface (boutons, champs, cartes, listes) : le rendu repose sur des classes globales fragiles plutôt que sur des composants réutilisables.

## Objectif

Un seul composant de menu déroulant, utilisé partout, et plus généralement des composants d'interface partagés, de sorte qu'un défaut se corrige une fois et un nouvel usage ne demande aucun style spécifique.

## Décisions actées

- **Périmètre** : tout le catalogue de composants d'interface (menus déroulants, boutons, champs, cartes, listes), pas seulement les selects.
- **Menus déroulants** : rendu entièrement personnalisé partout, plus aucun `<select>` natif. Modes couverts : choix unique, choix multiple, options riches (pastille, icône, description), valeur vide / placeholder gérée de façon uniforme.
- **Architecture** : pas forcément un composant unique. Une famille de composants composés sur plusieurs niveaux (socle commun, puis variantes). Règle : une page ne réécrit plus jamais un select ; seul un cas réellement nouveau justifie une variante.
- **Livraison** : d'abord les composants, puis migration des écrans en tâches séparées, chacune testable.
- **Ordre** : inventaire d'abord. On recense tous les composants et motifs répétés (selects natifs et personnalisés, boutons, champs, cartes, listes) avant de fixer l'ordre de refonte.
- **Nature** : reste un bug (`bugs/uniform-ui-components`), malgré l'ampleur du périmètre.
- **Garde-fou** : convention écrite dans `CLAUDE.md` à la racine (réutiliser les composants du catalogue, pas de style ad hoc ni de `<select>` natif). Pas de contrôle automatique.
