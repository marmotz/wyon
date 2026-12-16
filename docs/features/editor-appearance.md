# Apparence de l'éditeur

## Mise en page du texte (D75)

- Texte **centré** dans la zone d'écriture et **justifié**.
- **Pas de mode sans distraction** pour le moment.
- Un seul texte édité à la fois, avec des **onglets** pour passer de l'un à l'autre (voir [writing.md](writing.md)). Du texte côte à côte n'existe que sous la forme texte plus fiches du [panneau](sheet-panel.md).

## Thèmes (D75)

- Plusieurs thèmes au choix : chacun a ses préférences.
- Thèmes **clairs** privilégiés par défaut, avec des **thèmes sombres** aussi.
- Réglage de l'application (voir [settings.md](settings.md)).

## Polices (D76)

Critère principal : la **facilité de lecture**, avant l'esthétique. Idéalement les deux.

**Décision de départ** (D81) : partir de polices **sans empattement** ; à défaut de consigne plus précise, choisir des polices **modernes, jolies et plaisantes**. Le choix reste à l'auteur.

### Polices proposées (D89)

WYON propose **toutes les polices candidates ci-dessous**. **Inter est la police par défaut (D98, qui remplace Atkinson Hyperlegible Next comme défaut de D89).** L'auteur choisit sa police dans les **réglages de l'application**.

### Licence OFL 1.1

Les polices candidates sont (à vérifier pour chacune) sous licence SIL Open Font License. Ce que cela implique, d'après la FAQ officielle ([OFL-FAQ](https://openfontlicense.org/ofl-faq/)) :
- **Pas de problème pour livrer ces polices avec WYON**, y compris dans un logiciel vendu.
- Les polices **restent sous OFL** même si WYON a une licence plus restrictive ; les utilisateurs peuvent les en extraire.
- On **ne les modifie pas** : une modification (y compris changement de format) impose de renommer la police si un nom réservé existe. Les livrer telles quelles évite ce sujet.
- Il faut **fournir le texte de la licence** et la mention de copyright avec les polices.
- Ce n'est pas un avis juridique ; à confirmer pour chaque police à l'implémentation.

### Polices candidates

Critères : sans empattement, moderne, lisible, accents français complets, graisses romain, italique et gras, licence libre permettant de les livrer avec l'application. **Licences et rendu à vérifier** pour chacune, sauf mention contraire.

| Famille | Particularité |
|---|---|
| Atkinson Hyperlegible Next | Conçue pour la lisibilité maximale (distinction des lettres proches). Licence OFL 1.1 d'après le paquet Debian |
| Source Sans 3 | Neutre et très lisible en texte long |
| Inter | Moderne, très nette à l'écran |
| IBM Plex Sans | Moderne, caractère affirmé |
| Nunito Sans | Douce et chaleureuse, lecture agréable |
| Open Sans | Classique, très répandue, lisible |
| DM Sans | Géométrique, élégante |
| Work Sans | Moderne, bonne lisibilité en corps moyen |

Les études sur la dyslexie citent plutôt Helvetica, Arial et Verdana, polices commerciales ou système : non retenues faute de licence libre sûre, mais Atkinson Hyperlegible et Source Sans 3 en sont proches par l'esprit (sans empattement, droites, lisibles).

État de la recherche ([../research/typography-and-fonts.md](../research/typography-and-fonts.md)) : les études trouvées portent surtout sur la dyslexie. Elles favorisent des polices sans empattement en caractères droits (Helvetica, Arial, Verdana). Une police conçue pour la dyslexie (OpenDyslexic) n'apporte pas de gain démontré. Peu de données sur la lecture longue pour tous les lecteurs : la liste de polices proposées reste **à établir**, avec un petit choix incluant des polices sans empattement et à empattement, au choix de l'auteur.

## Styles et typographie par langue (D77)

Voir [localization.md](localization.md) : conventions de dialogue, guillemets, espaces, propres au français, à l'anglais et à l'américain.
