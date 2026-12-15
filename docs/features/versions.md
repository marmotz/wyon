# Versions d'un texte

Chaque texte garde un historique. Le nombre de versions conservées est un réglage global (10 par défaut, voir [settings.md](settings.md) et [writing.md](writing.md)).

## 1. Point de sauvegarde (D72)

- Tant que l'auteur écrit, il modifie la **prochaine version** : elle évolue en continu.
- Une version est **enregistrée au moment où il quitte le texte** : il va dans un autre texte, une fiche, ou ailleurs dans l'application.
- La sauvegarde du contenu courant reste continue (aucune perte, voir [writing.md](writing.md)).

## 2. Liste des versions (D73)

Sur un texte, l'auteur voit les versions existantes :
- date et heure d'enregistrement ;
- **nombre d'ajouts et de suppressions**, à la manière de Git, pour repérer d'un coup d'oeil une version où l'on a beaucoup supprimé ou beaucoup ajouté.

Un clic sur une version affiche la **différence** entre cette version et la version courante.

Deux affichages au choix de l'auteur (D80) : **côte à côte** ou **intégré** au même texte. La différence s'inspire de Git : un mot qui diffère est mis en surbrillance, plusieurs mots ou phrases sont montrés en bloc. Le critère est la **clarté pour l'auteur** ; le niveau de découpage exact (mot, phrase, paragraphe) dépendra de l'outil de comparaison retenu plus tard.

## 3. Restauration (D74)

Sur l'écran de différence, l'auteur peut :
- **prendre une modification** de l'ancienne version et l'appliquer à la version courante ;
- **modifier directement la version courante** en s'appuyant sur ce qu'il voit de la version précédente.

Il n'y a donc pas seulement un "tout restaurer" : la restauration est fine, passage par passage.
