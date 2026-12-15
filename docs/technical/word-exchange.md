# Échange Word et autres formats

Sujet 6 du [plan technique](README.md). Besoins d'origine : D25, D34, D36, D93, D94 ([../features/word-exchange.md](../features/word-exchange.md), [../features/export.md](../features/export.md)).

**Décisions : T21 à T25.** Prototype : `prototypes/word/` (Node, 20 tests passent, typecheck OK).

## Choix

- **Export Word : `docx` 9.16.2 (MIT)** (T21). Écrit de vrais titres, de vraies notes de bas de page, des signets, des propriétés personnalisées, des commentaires avec réponses et état « résolu ». Vérifié dans ses définitions de types et par le prototype.
- **Import : lecture directe du .docx** avec `jszip` (3.10.2, utilisé sous licence MIT) et `fast-xml-parser` (5.12.1, MIT), code maison pour les ajouts, suppressions et commentaires (T22). `mammoth` écarté : il convertit en HTML, niveau inadapté au rattachement précis des retours ; son traitement des modifications suivies n'a pas été vérifié.
- **Repères invisibles** (T23) :
  - un **signet Word** `wyon_<id du texte>` sur le titre de chaque texte (l'identifiant est encodé de façon réversible : lettres, chiffres, soulignés) ;
  - une **propriété personnalisée** `WyonExportId` qui identifie l'export.
  - Texte masqué écarté (visible à l'impression ou avec « afficher les marques », effaçable par erreur).
- **Instantané de chaque export** (T24) conservé dans `.exports/<id-export>/` (à décider : un fichier JSON ou des fichiers lisibles comme les versions, T10). Contient le texte exact de chaque texte, notes de bas de page comme `[^]`. Supprimable par l'auteur. Sert à détecter les modifications faites sans suivi.
- **Autres formats** (T25), non prototypés : ePub avec `epub-gen-memory` 1.1.2 (MIT, présent sur npm, non testé) ; PDF par l'impression d'une page HTML par Electron (non vérifié) ; Markdown et texte brut sans bibliothèque.

## Ce que fait le prototype

**Export** (`export.ts`) : sections et textes deviennent des titres Word hiérarchiques (niveau selon la profondeur) ; paragraphes avec police, taille, retrait de première ligne et interligne du profil ; notes de bas de page natives ; notes d'auteur jamais écrites (test sur tous les fichiers XML) ; commentaires des tours précédents avec réponses et statut, ancrés sur leur passage cité.

**Import** (`import.ts`) :
1. lit les ajouts, suppressions et commentaires avec auteur et date ; une suppression suivie d'un ajout du même auteur devient un **remplacement** ;
2. liste les **auteurs** et leurs comptes, pour l'association à une personne du projet (D93) ;
3. rattache chaque retour à son texte **par signet** ; un titre de section Word sans signet termine le texte courant ;
4. sans signet (texte copié ailleurs) : rattachement par **paragraphe identique**, puis par **ressemblance de mots** (seuil 0,6) ; sinon le retour va dans la liste **non rattachés** ;
5. avec l'instantané, compare chaque texte au document reçu (mots, `diff` 9.0.0, BSD-3) et sort les différences **non suivies** comme propositions ;
6. relit commentaires, réponses (`commentsExtended.xml`) et état résolu.

Le contrôle de l'identifiant d'export évite de comparer à un instantané d'un autre export.

## Résultats

| Cas | Résultat |
|---|---|
| Remplacement, insertion, suppression suivis de deux auteurs | Retrouvés, bons auteurs, bons textes |
| Changement qui traverse une note de bas de page | Retrouvé |
| Commentaires de deux auteurs | Passage cité, texte et auteur retrouvés |
| Texte modifié sans suivi | « twenty » devient « ten » proposé, rattaché au bon texte |
| Signets perdus, paragraphe identique | Rattaché (`text-match`) |
| Signets perdus et paragraphe modifié | Rattaché par ressemblance |
| Paragraphe nouveau introuvable | Dans « non rattachés » |
| Réexport avec réponses et « résolu », puis relecture | Fil et état retrouvés |
| Livre de 100 000 mots, 300 textes | Export 109 ms, import 106 ms (texte répétitif, qui se compresse : la taille de 24 Ko n'est pas représentative) |
| Ouverture dans LibreOffice (en ligne de commande) | Le fichier relu par un traitement de texte réel affiche le texte, le marqueur de note et le remplacement suivi |

**Défaut trouvé et corrigé pendant les tests :** un titre de section sans signet était avalé par le texte précédent, ce qui produisait de fausses différences. Un titre Word sans signet termine désormais le texte courant.

## Limites et points non vérifiés

- **Aucun test dans Microsoft Word.** Le relecteur est simulé : le XML des modifications suivies et des commentaires est écrit à la main d'après ce que la bibliothèque écrit et ce que LibreOffice relit. Les fichiers produits par Word lui-même (runs découpés autrement, `w:rsid`, plusieurs formats d'identifiant) sont à tester avec de vrais fichiers.
- Modifications suivies **dans les notes de bas de page** : non lues.
- Changements de simple mise en forme (gras, italique) : ignorés, comme prévu par le fonctionnel.
- Les **titres des textes** modifiés sans suivi ne sont pas comparés.
- Longueur maximale d'un nom de signet dans Word : à vérifier ; des identifiants très longs pourraient être refusés.
- Un paragraphe ajouté par le relecteur à la fin du texte est rattaché au dernier texte du document (signet précédent) : pas toujours ce que veut l'auteur.
- Ressemblance de mots : calcul comparant chaque paragraphe porteur de retour à tous les paragraphes exportés ; à mesurer pour des livres très gros avec beaucoup de retours sans signet.
- ePub, PDF et Word « manuscrit standard » : non construits.
- Génération d'identifiants d'export et gestion du dossier `.exports/` : non faites.
