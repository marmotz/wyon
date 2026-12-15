# Écrans et navigation

Organisation validée dans ses grandes lignes (D58), avec les ajustements ci-dessous.

## Idée générale

Une seule fenêtre. Un **projet** ouvert se compose d'**espaces** entre lesquels l'auteur passe librement, dans n'importe quel ordre (D1). Un panneau de fiches (voir [../features/sheet-panel.md](../features/sheet-panel.md)), la capture rapide et la palette d'actions sont disponibles **partout**.

## Les espaces

| Espace | Rôle | Interaction dominante |
|---|---|---|
| Accueil du projet | Vue d'ensemble et statistiques du projet | Consultation |
| Boîte de réception | Notes de capture à classer | Souris : glisser vers une destination |
| Bible | Fiches, et **vue en carte de liens** | Souris : tracer des liens, glisser-déposer |
| Plan | Structure, frises chronologique et narrative | Souris : réordonner, relier |
| Écriture | Éditeur du texte | Clavier |
| Retours | Propositions importées du Word, réponses | Souris et clavier |
| Progression | Objectifs, statuts, statistiques | Consultation |

## Palette d'actions

Un raccourci clavier ouvre une **palette** (D59) : on tape quelques lettres pour aller **immédiatement** vers un espace, une fiche, un texte, ou lancer une action (nouvelle note de capture, importer un Word, exporter, etc.). C'est la voie rapide au clavier ; elle complète la navigation à la souris.

**Règle** (D64) : toute action faisable à la souris a son équivalent dans la palette **et** un raccourci clavier. Les raccourcis sont **paramétrables** dans les réglages de l'application (voir [../features/settings.md](../features/settings.md)).

## Vue en carte de liens

Vue "carte mentale" (mind map) (D60) : **toutes les fiches sous forme de cartes reliées entre elles par des traits**. C'est l'outil central pour créer des liens à la souris : on trace un trait d'une carte à une autre. Voir [../features/world-building.md](../features/world-building.md).
- **Tout est affiché par défaut** (D65). Des **filtres** réduisent la vue : par type de fiche, par recherche de texte, par fiche liée (n'afficher que ce qui est relié à une fiche choisie).
- Déplacement libre des cartes, regroupement visuel.
- Création, modification et suppression de liens directement dans la vue.

## Écran de démarrage de WYON

Au lancement, le comportement est **paramétrable** (D61, voir [../features/settings.md](../features/settings.md)) :
- **Écran d'accueil** : liste des projets créés, le dernier ouvert en premier ;
- **ou ouverture immédiate** du dernier projet ouvert.

## Accueil du projet

Page d'entrée de chaque projet (D61) : quelques **statistiques** (mots écrits, avancement par statut, objectifs, activité récente) et accès rapides (continuer à écrire, boîte de réception, problèmes de cohérence en attente).

## Éléments présents partout

- **Capture rapide** : un raccourci ouvre une page vierge quel que soit l'espace, sans perdre sa place (D5).
- **Panneau de fiches** : à droite ou à gauche selon le choix de l'auteur ; ouverture automatique en Écriture, gestion manuelle ailleurs.
- **Palette d'actions** et **recherche globale**.
- **Indicateur discret** de problèmes de cohérence (voir [../features/consistency-check.md](../features/consistency-check.md)).

## Disposition type

```
+----------+------------------------------+----------------+
| Espaces  |  Zone principale             | Panneau        |
| (barre)  |  (éditeur, plan, carte...)   | de fiches      |
|          |                              | (auto + manuel)|
+----------+------------------------------+----------------+
```

## Pour s'adapter aux trois profils

- **Architecte** : ouvre Bible et Plan en premier.
- **Jardinier** : ouvre directement Écriture ; les fiches se créent depuis le texte.
- **Inspiré** : ouvre la capture rapide ; le classement vient après.

Un auteur n'a jamais à passer par un espace dont il n'a pas besoin.
