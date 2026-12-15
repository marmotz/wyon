# Langues et profils de typographie

Sujet 8 du [plan technique](README.md). Besoins d'origine : D46, D77, D82, D86, D87, D90 ([../features/localization.md](../features/localization.md), [../features/typography-profiles.md](../features/typography-profiles.md)).

**Décisions : T30 à T33.** Prototypes : `prototypes/typography/` (Node, 30 tests) et `prototypes/link-map/src/app/i18n.spec.ts` (Angular, 4 tests).

## Choix

- **Langue de l'interface : Transloco 8.4.1 (MIT)** (T30), avec `@jsverse/transloco-messageformat` 8.4.1 (MIT) pour les pluriels. Un fichier JSON par langue, chargé à la demande, changement **sans rechargement**. Angular `$localize` écarté : sa documentation indique qu'il ne change pas de langue sans recharger la page.
- **Paquet de langue** (T31) : un dossier `languages/<code>/` contenant `language.yaml` (code, nom, usages), `ui.json` (interface) et `profile.yaml` (profil de départ). Plus tard : listes de mots des aides à l'écriture. Ajouter une langue = ajouter un dossier. Codes de départ : `fr`, `en-GB`, `en-US`.
- **Profil** (T32) : un fichier YAML en deux parties (D86) : `text` (règles de texte) et `layout` (mise en page à l'export). Les profils globaux vivent dans le dossier de configuration de l'application. **Le projet embarque sa propre copie** dans `wyon.yaml` : il reste portable et lisible seul, et modifier un profil global ne change pas une œuvre existante. Commandes à prévoir : « enregistrer comme profil global », « mettre à jour depuis le profil global ».
- **Moteur de règles** (T33) : `applyTextRules(texte, profil)`, fonction pure et idempotente. Elle sert à la commande « réappliquer le profil » (T14) et, appelée sur le paragraphe courant après chaque caractère, à la frappe.

## Format du profil

Les espaces s'écrivent par leur nom (`none`, `space`, `nbsp`, `narrow-nbsp`), lisible dans le fichier. Extrait du profil français :

```yaml
id: fr-novel
name: Français, roman
language: fr
text:
  quotes: { open: "«", close: "»" }
  nestedQuotes: { open: "“", close: "”" }
  spaceInsideQuotes: nbsp
  apostrophe: "’"
  ellipsis: "…"
  dialogueDash: { char: "—", spaceAfter: nbsp }
  asideDash: "–"
  highPunctuation: { chars: "?!:;", space: nbsp }
layout: { font: Times New Roman, size: 24, firstLineIndentTwips: 567, lineTwips: 480, justified: true, hyphenation: true, paragraphSpacingTwips: 0 }
```

Lecture **tolérante** (T12) : une valeur invalide retombe sur la valeur par défaut et produit un avertissement ; un YAML cassé ou une liste à la place d'un objet ne plante pas ; les clés inconnues sont conservées à la réécriture. L'aller-retour écriture puis lecture donne le même profil.

## Règles du moteur

Dans l'ordre : points de suspension ; tiret de dialogue en début de ligne ; guillemets droits vers les guillemets du profil, avec leurs espaces ; apostrophes ; tiret d'incise (trait d'union entouré d'espaces) ; espace fixe avant la ponctuation haute.

- Sens d'un guillemet droit : ouvrant après un début de ligne, une espace, une parenthèse ou un tiret, fermant sinon. Le guillemet simple droit est traité comme guillemet principal en anglais britannique, comme guillemet intérieur en américain, comme apostrophe en français.
- Ponctuation haute française : l'espace fixe est ajoutée avant `? ! : ;`, sauf heure (`12:30`), deux-points collé à une lettre (`Note:texte`), émoticône (`:)`), début de ligne.
- **Zones protégées**, jamais modifiées : en-tête YAML, blocs et fragments de code, adresses, cibles de liens (dont `wyon:fiche/…`), références et définitions de notes (étiquette et drapeaux), marqueurs de commentaires `{== ==}{>> <<}`, balises HTML. Le texte à l'intérieur d'un commentaire ou d'une note reste du texte normal.
- Un tiret simple en début de ligne n'est **jamais** converti : c'est le marqueur de liste Markdown. Seuls `--`, `—` et `–` en début de ligne deviennent le tiret de dialogue.

## Vérifications

| Cas | Résultat |
|---|---|
| Règles françaises, anglaises et américaines (guillemets, apostrophes, ellipse, ponctuation haute, tirets) | Conformes aux attentes écrites dans les tests |
| Zones protégées (en-tête, code, URL, lien `wyon:`, notes, commentaires) | Intactes |
| Idempotence : exemples, plus 3000 textes aléatoires de caractères piégeux, pour 3 profils | Appliquer deux fois donne le même résultat |
| Aucune lettre ni chiffre perdu ou ajouté (2000 textes aléatoires) | Vérifié |
| Frappe caractère par caractère comparée à l'application sur le texte entier | Identique sur les exemples ; le guillemet s'ouvre dès qu'il est tapé |
| Un paragraphe de 424 caractères | 0,03 ms |
| 100 000 mots (578 Ko), commande « réappliquer le profil » | 71 ms |
| Paquets de langue : trouver les trois langues, **ajouter une langue allemande par simple dossier**, ignorer un paquet cassé avec la raison, dossier absent | Vérifié |
| Transloco avec Angular 22.3.3 : langue par défaut, **changement à chaud sans recréer le composant**, chargement paresseux, pluriels en français (0, 1, 2) et en anglais | Vérifié (tests TestBed) |

**Défauts trouvés et corrigés pendant les tests :** deux règles dont l'une produisait l'entrée de l'autre (non idempotent) ont été réordonnées, et le tiret d'incise gardait les espaces d'origine pour ne pas écraser une espace insécable ; une boucle quadratique faisait 4285 ms sur 100 000 mots, 71 ms après correction.

## Limites et non vérifié

- **Les règles viennent de la recherche** ([../research/typography-and-fonts.md](../research/typography-and-fonts.md), sources de blogs et de guides) : **à confirmer auprès d'une référence typographique** avant livraison (D90). Non tranché : espace insécable ou fine insécable avant `? ! ;` (le profil le permet, la valeur de départ est l'insécable ordinaire).
- **Guillemets imbriqués** : seul le guillemet simple droit en anglais est géré. Les guillemets droits imbriqués dans des guillemets français ne sont pas convertis en `“ ”`.
- **Apostrophes en tête de mot** : `rock 'n' roll` donne une ouverture fausse ; `'tis` en français est correct par hasard.
- **Américain** : la ponctuation placée avant le guillemet fermant est une convention éditoriale, pas appliquée automatiquement.
- **Frappe** : l'ambiguïté est celle du caractère suivant, inconnu à la frappe. `Note:texte` tapé caractère par caractère reçoit l'espace au moment du `:`, contrairement à l'application sur le texte entier.
- **Intégration dans Tiptap** : non faite. La fonction travaille sur du texte ; il reste à l'appeler depuis une règle de saisie et à remplacer le paragraphe sans casser l'historique d'annulation.
- **Texte à l'intérieur de marques en ligne** (gras, italique) : non testé.
- **Mise en page** : seul le Word est relié (sujet 6) ; ePub et PDF ne le sont pas.
- **Langues à écriture non latine, à lecture de droite à gauche** : non étudié.
- **Fichier de langue de l'interface** : le chargeur réel (`ui.json` depuis le disque dans Electron) n'est pas branché ; le test utilise un chargeur en mémoire.
- Licence de `yaml` 2.9.1 : ISC (permissive).
