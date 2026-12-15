# Synchronisation et co-écriture

Sujet 10 du [plan technique](README.md). Fonctionnel : D21, D26, D96. Prototype : `prototypes/sync/` (34 tests). **Décisions : T39 à T43.**

## Modèle (T39)

Fusion **asynchrone à trois voies** : base (version synchronisée la dernière fois), ma version, leur version. Pas de co-écriture en direct. Le serveur de WYON (D96) ne fait que stocker, numéroter et authentifier ; **toute la fusion se fait chez le client**. Cela rend possible un chiffrement de bout en bout plus tard (le serveur ne lit jamais le texte), sans changer le protocole.

## Contrat client-serveur (T41)

Interface `SyncRemote`, deux appels seulement :

- `changesSince(curseur)` : l'état le plus récent de chaque fichier modifié depuis le curseur, et le nouveau curseur.
- `put(chemin, contenu | null, révisionAttendue)` : comparaison et échange. Refusé si le fichier a changé depuis ; `null` = suppression (marqueur).

Un serveur en mémoire (`MemoryRemote`) tient ce contrat, avec injection de pannes. Le client mémorise par fichier la révision et le contenu synchronisés (la base), et le curseur ; cet état est persistant (reprise après redémarrage testée). Boucle : récupérer, fusionner, envoyer ; si le serveur refuse (quelqu'un est passé entre-temps), on recommence (8 tours au plus).

Garanties testées : rien n'est renvoyé si rien n'a changé ; une réponse perdue après acceptation ne duplique rien (même contenu = succès) ; une panne réseau laisse les fichiers locaux intacts ; `.versions/`, `.exports/` et tout dossier caché ne partent jamais.

## Fusion (T42)

| Fichier | Méthode |
|---|---|
| Texte et fiche, corps | `node-diff3` 4.0.0 (MIT) par lignes (un paragraphe par ligne), puis par mots dans les paragraphes touchés des deux côtés ; fausse collision (même changement) ignorée |
| En-tête YAML, `wyon.yaml` | Par clé ; listes d'objets par `id` ou `to` (liens : ajouts des deux côtés conservés) ; listes simples (`plan.yaml`) en trois voies |
| Illisible | Repli sur la fusion de texte (lecture tolérante, T12) |

- **Rien ne se perd en silence.** Un chevauchement réel (même mot changé de deux façons, clé modifiée contre supprimée, paragraphe supprimé contre modifié) devient un **conflit ouvert** portant base, ma version et leur version ; le fichier local et le serveur restent intacts jusqu'à la décision de l'auteur (`resolve`). Un conflit ouvert suit les versions distantes plus récentes.
- **Pas de reformatage :** quand la fusion ne change rien d'un côté, son texte d'origine est conservé (commentaires YAML, espaces).
- Test aléatoire : 300 fusions de paragraphes distincts, résultat identique dans les deux ordres ; 40 tours à 3 clients en ordre aléatoire convergent vers le même fichier sans perte.

## Mesure : tri des notes (corrige T40)

Six paragraphes, chacun avec une note ; deux auteurs ajoutent chacun une note à des paragraphes différents (300 cas, identifiants aléatoires).

| Définitions de notes | `git merge-file` (lignes) | `mergeText` |
|---|---|---|
| Ordre de première référence (T15) | 100 / 300 conflits | **0 / 300** |
| Triées par identifiant | 168 / 300 | 102 / 300 |

**Le tri par identifiant est pire** : il regroupe les insertions des deux auteurs dans les mêmes lignes. On **garde l'ordre de première référence** ; le tri proposé en T40 est abandonné. Le gain vient de la fusion par mots, pas du format.

## Ce que le format doit garantir (T43)

Écriture déterministe et uniquement si le contenu change ; un paragraphe par ligne ; commentaires et notes avec auteur et date ; identifiants de notes et d'éléments **aléatoires** (des compteurs séquentiels collisionneraient entre auteurs) ; liens toujours dans les deux fiches, la convergence finale passant par le contrôle de cohérence (test : liens ajoutés des deux côtés sur trois fiches convergent).

## Limites et non fait

- **Serveur réel** : comptes, hébergement, chiffrement, abonnement, légal : sujet 11.
- **Écrans de conflit** (comparaison, choix par morceau) : non faits ; le moteur de différences par mots de `prototypes/versions` s'y prêtera. `resolve` prend le contenu final.
- **Création simultanée** d'un même chemin : fusion à base vide, en pratique deux copies concaténées ou en conflit ; des chemins contenant l'identifiant évitent le cas.
- **Renommage ou déplacement** de fichier : vu comme suppression plus création ; non traité.
- **Écriture locale atomique** et verrou entre WYON et un outil externe qui modifie le dossier en même temps : non traités.
- **Fichiers volumineux** (images) : le protocole porte du texte ; les binaires demandent un autre transport.
- **Horloges** : aucune dépendance (révisions numérotées par le serveur).
- Fusion de `plan.yaml` : un réordonnancement concurrent donne un conflit ; pas de fusion de position plus fine.
