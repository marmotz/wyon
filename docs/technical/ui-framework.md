# Choix du framework d'interface

Sujet 2 bis du [plan technique](README.md).

**Décision (T6) : Angular. Décision (T7) : Foblex Flow pour la carte de liens**, après le prototype ci-dessous (code dans `prototypes/link-map/`).

## Question

L'auteur connaît bien plus Angular que les autres frameworks. React a l'avantage d'un écosystème plus riche, notamment React Flow pour la carte de liens (D60). Existe-t-il en Angular un équivalent suffisant ?

## Ce qui compte

- **L'éditeur de texte** (D69 à D77) : Tiptap, construit sur ProseMirror, est « headless » et sert avec tout framework. Des liaisons Angular communautaires existent (ngx-tiptap, pour Tiptap 3, qui permettent d'afficher des composants Angular dans l'éditeur). Pas de différence majeure entre React et Angular ici.
- **La carte de liens** (D60, D65) : liens tracés à la souris entre fiches, filtres, centaines de cartes. C'est le point qui distingue WYON des logiciels à formulaires.

## Équivalents Angular de React Flow

Deux bibliothèques Angular sérieuses ressortent (recherche du 2026-12-15, fonctions vérifiées dans leur documentation).

### Foblex Flow (MIT)

- Bibliothèque **native Angular** (composants standalone, compatible zoneless et rendu serveur).
- Noeuds entièrement modelés par des templates Angular ; connecteurs posés sur le noeud lui-même ou sur un de ses éléments.
- Création de connexion par glisser, par clic ou au clavier ; réaffectation d'une connexion ; points de passage ; redimensionnement ; guides d'alignement.
- Navigation : déplacement, zoom (molette, pincement), mini-carte, ajustement à l'écran ; sélection au rectangle et multiple.
- **Échelle** : virtualisation des noeuds, mise en cache du rendu, calculs en tâche de fond (optionnels).
- Disposition automatique (Dagre, ELK), annulation et rétablissement (mode optionnel), accessibilité clavier optionnelle.
- Ton état à toi : l'application possède les données du graphe.
- Réserve : écosystème plus petit que celui de React Flow, d'après la comparaison publiée par son propre éditeur.

### ng-diagram (Synergy Codes)

- Bibliothèque Angular fondée sur les signaux. Noeuds en composants Angular, ports par côté, connexions par glisser.
- **Virtualisation** pour de grands diagrammes (depuis la version 1.0.0), mini-carte, sélection au rectangle.
- Recommandations de performance documentées (mises à jour par lots, composants légers en OnPush).
- Licence Apache-2.0 (vérifiée dans le paquet installé, version 1.4.0).

### Autres

- **ngx-graph** (Swimlane) : plutôt de la **visualisation** avec disposition automatique que de l'édition ; compatibilité Angular et activité du dépôt à vérifier.
- **rete.js** et d'autres : non évalués.

## Constat

L'écart avec React Flow est **plus étroit** que ce que j'avais supposé : mon avis précédent venait d'une recherche incomplète. Le besoin central (noeuds en composants, liens tracés à la souris, zoom, sélection, grands graphes, mini-carte) est couvert en Angular par au moins deux bibliothèques maintenues.

Les sources principales sont la documentation de chaque bibliothèque et un comparatif publié par l'éditeur de Foblex Flow, qui n'est pas indépendant.

## Points à vérifier par un test (résultats dans la section suivante)

- **Lien de carte à carte** : WYON relie des cartes entières entre elles, pas des ports précis. Les deux bibliothèques fonctionnent par connecteurs ou ports ; il faut confirmer qu'un connecteur posé sur toute la carte rend l'usage naturel (tracer depuis n'importe quel point de la carte).
- **Centaines de cartes** : fluidité réelle avec virtualisation.
- **Filtres** : masquage et réaffichage de cartes selon un type, un texte ou une fiche liée.
- **Mémorisation des positions** des cartes dans les fichiers du projet.

## Résultats du prototype

Application Angular 22 (`prototypes/link-map/`), deux routes sur les mêmes données : 200 cartes de 6 types, 300 liens, un store commun à signaux (filtres, positions enregistrées dans le stockage local en attendant les fichiers du projet). Versions testées : @foblex/flow 19.5.0 (MIT), ng-diagram 1.4.0 (Apache-2.0). Mesures dans le navigateur intégré, écran à 120 Hz, une seule exécution : à prendre comme un ordre de grandeur.

| Point | Foblex Flow | ng-diagram |
|---|---|---|
| Lien depuis toute la carte | Oui : le corps de la carte est le connecteur (type source-target), le titre sert de poignée de déplacement. Lien créé en glissant d'une carte à l'autre (200 puis 201 liens). | Oui : un port étiré sur tout le corps de la carte, arêtes sans port (flottantes). Lien créé en glissant (300 puis 301). |
| 200 cartes, 300 liens | 198 ms au premier affichage ; zoom molette : images à 8,3 ms (médiane), 8,5 ms (95e centile), 9,4 ms (max), 200 cartes dans le DOM. | 227 ms au premier affichage ; déplacement : 8,3 ms (médiane), 9,2 ms (95e centile), 21 ms (max), environ 130 cartes dans le DOM (virtualisation). |
| Filtres type, texte, fiche liée | Oui : les cartes filtrées sortent du modèle, les liens suivent. 7/200 cartes affichées pour une fiche liée. | Oui : drapeau `hidden` posé sur les noeuds, les arêtes suivent. 34/200 pour le type lieu. |
| Positions mémorisées | Oui, via l'événement de fin de déplacement. | Oui, via `nodeDragEnded`. |
| Ajustement à l'écran | Fonctionne (`fitToScreen`). | **Désactivé quand la virtualisation est active** (avertissement de la bibliothèque) : il faut choisir entre les deux. |
| Source de vérité | Une seule : le gabarit se construit depuis le store de l'application. | Deux : le modèle de la bibliothèque et le store, à garder synchronisés (création de liens, filtres). |

### Pièges rencontrés

- **Foblex** : `<f-connection-for-create />` est **obligatoire** pour créer un lien en glissant (sans lui, aucun événement, aucune erreur), alors que la documentation le donne pour optionnel. Le thème par défaut dessine les connecteurs en pastille de 20 px : à surcharger en CSS pour que tout le corps de la carte soit actif.
- **ng-diagram** : le style des ports impose une pastille de 4 px sur un côté : il faut le surcharger (`!important`) pour couvrir la carte. Avertissement de mesure des ports au démarrage (tous attendus, 0 mesurés) : probablement dû à mon port étiré et transparent, non confirmé ; il coïncide avec le délai de premier affichage à 1000 cartes. Le défilement à la molette déplace la vue au lieu de zoomer. Un déplacement près du bord haut provoque un défilement automatique.
- Non vérifié : au-delà de 1000 cartes, tracé à la main sur écran tactile, réaffectation d'un lien existant, lien créé à 1000 cartes (testé à 200 seulement).

### Limite de la vérification

Le lien et le déplacement ont été testés avec la souris réelle du navigateur intégré, sans test automatisé de bout en bout : les composants des deux cartes n'ont pas de tests (le rendu dépend de la mise en page du navigateur). Les tests unitaires couvrent le store, les filtres et la mémorisation des positions (14 tests).

### Test à 1000 cartes (1500 liens)

Même application, `?cards=1000`. Même méthode, une seule exécution, mesures indicatives.

| Mesure | Foblex Flow | ng-diagram |
|---|---|---|
| Premier affichage | 438 ms | 4 257 ms (délai de mesure des ports, voir pièges) |
| Zoom ou déplacement : image (médiane / 95e centile / max) | 8,4 / 9,1 / 20,8 ms | 8,3 / 9,2 / 96 ms |
| Cartes dans le DOM | 1000 (tout est rendu) | environ 250 à 330 (virtualisation) |
| Filtre « lieu » (167 cartes, 51 liens) | 67 ms jusqu'à l'image suivante | 28 ms |

À 1000 cartes, Foblex reste fluide sans virtualisation de cartes (seuls les liens sont limités à la zone visible, option activée) ; ng-diagram a un premier affichage lent et un pic de 96 ms au déplacement. Non mesuré : zoom avant très fort avec 1000 cartes dans le DOM côté Foblex, mémoire utilisée.

## Recommandation

**Angular confirmé, Foblex Flow retenu** pour la carte de liens :

1. Les deux bibliothèques passent les quatre points du prototype avec la même fluidité à 200 cartes.
2. Foblex garde l'application propriétaire des données (une seule source de vérité), ce qui correspond à des fichiers de projet lisibles (stockage local, lisible) ; ng-diagram impose de synchroniser deux états.
3. Foblex permet l'ajustement à l'écran avec tout le graphe rendu ; ng-diagram oblige à renoncer à la virtualisation pour cela.
4. Le test à 1000 cartes confirme le choix : Foblex garde 8,4 ms par image et s'affiche en 438 ms. ng-diagram reste le plan B ; au-delà de 1000 cartes, il faudra vérifier Foblex à nouveau (il rend toutes les cartes).
