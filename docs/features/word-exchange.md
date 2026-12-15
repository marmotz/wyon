# Échange Word : export et import en détail

Première brique collaborative (D26). Contexte : [collaboration.md](collaboration.md) et [../research/editor-workflow-market.md](../research/editor-workflow-market.md). Validée dans ses grandes lignes (D93), sauf le point "texte modifié sans suivi", à confirmer.

## Export vers Word

- **Portée** : toute l'oeuvre ou une sélection de sections et de textes (voir [export.md](export.md)).
- **Mise en forme** : celle du profil de typographie et de mise en page choisi ([typography-profiles.md](typography-profiles.md)).
- **Structure** : les sections deviennent de vrais **titres Word** (niveaux hiérarchiques), le texte des paragraphes, les notes de bas de page de **vraies notes de bas de page Word**.
- **Notes d'auteur** : non exportées (D71).
- **Retours précédents** : pour les interlocuteurs ciblés, les commentaires et les réponses de l'auteur sont inclus dans le document (D36).
- **Repères invisibles** : chaque texte est marqué par un repère invisible, que l'éditeur n'a pas à connaître. C'est ce qui permet de **rattacher chaque retour au bon texte à l'import**. Il enregistre aussi la version exportée, pour détecter les changements survenus depuis.

## Import d'un Word annoté

1. L'auteur choisit le fichier Word.
2. **Un fichier peut contenir les annotations de plusieurs personnes** (D93). WYON repère les **noms d'auteurs** présents dans le fichier Word et propose, pour chacun, de l'associer à une **personne du projet** (relecteur, éditeur, etc.) ou d'en créer une (D36, D45). Les retours sont alors séparés automatiquement par personne.
3. WYON lit **les modifications suivies** (ajouts, suppressions, remplacements) et **les commentaires**.
4. Chaque retour est rattaché à son texte grâce aux repères ; si les repères manquent (le texte a été copié dans un autre document), WYON retrouve le passage par comparaison de texte.
5. Les retours qu'il ne parvient pas à rattacher vont dans une liste **"non rattachés"**, que l'auteur place à la main.

## Texte modifié sans suivi (à confirmer)

Si un relecteur a modifié le texte **sans activer le suivi des modifications**, WYON **compare** le document reçu à la version exportée et fait apparaître les différences comme des propositions. Rien n'est perdu.

## Traitement dans WYON

Dans l'espace **Retours** (voir [../ux/screens.md](../ux/screens.md)) : pour chaque retour, accepter, refuser, modifier, répondre (D36). Le passage concerné reste visible même si le texte a changé depuis l'export (D34).

- **Accepter une modification** l'applique au texte. Une **version est enregistrée juste avant** (voir [versions.md](versions.md)) : l'acceptation est toujours réversible.
- Liste filtrable par personne, type (modification, commentaire) et statut (ouvert, accepté, refusé, résolu).

## Réexport

En réexportant pour la même personne, ses retours précédents et les réponses de l'auteur sont inclus, avec leur statut, pour qu'elle voie ce qui a été accepté ou refusé.

## Hors périmètre au départ

- Les changements de simple mise en forme (gras, italique, police) faits par le relecteur : ignorés ou signalés, pas importés comme propositions.
- Les formats autres que .docx.
