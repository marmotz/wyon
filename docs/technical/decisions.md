# Décisions techniques

| # | Décision | Source |
|---|---|---|
| T1 | Plateformes visées dès le départ : Linux, Windows, macOS | Technique 1 |
| T2 | Pas de préférence technologique imposée : recommandation à partir des besoins | Technique 1 |
| T3 | Technologie web, dans une coque desktop **Electron** | Technique 2 |
| T4 | Langage : **TypeScript** | Technique 2 |
| T5 | La logique métier est séparée de l'interface et de la coque, pour pouvoir changer plus tard | Technique 2 |
| T6 | Framework d'interface : **Angular** (maîtrisé par l'auteur) ; carte de liens avec Foblex Flow ou ng-diagram, départagés par un prototype | Technique 2 bis |
| T7 | Carte de liens : **Foblex Flow** (prototype `prototypes/link-map/` : liens depuis toute la carte, 200 cartes fluides, filtres et positions mémorisées validés ; ng-diagram en plan B) | Technique 2 bis |
| T8 | Format du projet : **dossier de fichiers Markdown (en-tête YAML) et YAML**, un fichier par entité ; types de fichiers connus uniquement, aucune extension propre à WYON | Technique 3 |
| T9 | Le projet est reconnu par un fichier `wyon.yaml` à la racine (titre, langue, version du format, profils) | Technique 3 |
| T10 | Versions : instantanés lisibles dans `.versions/<id du texte>/` à côté du fichier versionné, sans Git ; dix conservées | Technique 3 |
| T11 | L'ordre et la hiérarchie des textes sont dans `plan.yaml`, isolés pour pouvoir être répartis plus tard | Technique 3 |
| T12 | Identifiants stables dans chaque en-tête ; liens par identifiant ; lecture tolérante (clés inconnues conservées, lien cassé = alerte) | Technique 3 |
| T13 | Éditeur : **Tiptap** (ProseMirror) avec ngx-tiptap et `@tiptap/markdown`, prototype validé (aller-retour identique, 100 000 mots fluides) | Technique 4 |
| T14 | Typographie : les **vrais caractères** sont écrits dans le fichier ; retraits, interligne et justification dans le profil ; commande « réappliquer le profil » pour le texte collé | Technique 4 |
| T15 | Syntaxes du fichier (provisoires) : lien de fiche `[x](wyon:fiche/ID)`, notes `[^id]` avec définitions `[^id]: {drapeaux} texte`, commentaires `{==passage==}{>>commentaire<<}` | Technique 4 |
| T16 | Liens de la carte : **écrits dans les deux fiches**, libellé propre à chaque fiche, facultatif ; divergences détectées et réparables au contrôle de cohérence ; lecture tolérante (union des deux sens) | Technique 5 |
| T17 | Frise chronologique : ordre issu de **relations** (écrites dans les deux entités) et de **dates facultatives** (`YYYY`, `YYYY-MM`, `YYYY-MM-DD`, lues comme intervalles) ; précise D43 | Technique 5 |
| T18 | Frise narrative : ordre total porté par `plan.yaml` (T11) | Technique 5 |
| T19 | Colonnes de la frise calculées par une fonction pure qui ne plante jamais : cycles et contradictions signalés, tous les éléments placés | Technique 5 |
| T20 | Pas de calendrier inventé : une date fictive s'écrit dans le titre de l'événement et l'ordre passe par « avant » / « après » ; le champ `date` reste grégorien et facultatif | Technique 5 |
| T21 | Export Word avec la bibliothèque `docx` : vrais titres, vraies notes de bas de page, notes d'auteur jamais exportées, commentaires précédents avec réponses et état | Technique 6 |
| T22 | Import Word par lecture directe du .docx (`jszip`, `fast-xml-parser`, code maison) ; pas de conversion en HTML | Technique 6 |
| T23 | Repères d'export : un signet Word `wyon_<id>` sur le titre de chaque texte et une propriété personnalisée `WyonExportId` ; pas de texte masqué | Technique 6 |
| T24 | Instantané de chaque export gardé dans `.exports/`, supprimable, pour comparer un texte modifié sans suivi ; sans signet, rattachement par paragraphe identique puis par ressemblance, sinon « non rattachés » | Technique 6 |
| T25 | Autres formats : ePub (`epub-gen-memory`), PDF (impression HTML par Electron), Markdown et texte brut ; à prototyper lors de la construction | Technique 6 |
| T26 | Différence entre versions : bibliothèque `diff`, calcul en deux niveaux (lignes puis mots) sur le texte Markdown du fichier | Technique 7 |
| T27 | Blocs lisibles : fusion des changements séparés par au plus 3 mots inchangés (réglable) et jamais à travers une ligne vide ; compteurs d'ajouts et de suppressions en mots, calculés à la lecture | Technique 7 |
| T28 | Restauration fine : prendre un bloc remplace le passage courant par l'ancien, différence recalculée après chaque prise ; prendre tous les blocs restitue l'ancien texte exactement | Technique 7 |
| T29 | Côte à côte et intégré sortent des mêmes blocs, rendus en HTML en lecture seule ; le Markdown est rechargé dans l'éditeur après une prise de bloc | Technique 7 |
| T30 | Langue de l'interface : Transloco avec fichiers JSON par langue et pluriels ICU, changement sans rechargement ; Angular `$localize` écarté | Technique 8 |
| T31 | Paquet de langue : dossier `languages/<code>/` (`language.yaml`, `ui.json`, `profile.yaml`) ; ajouter une langue ne demande aucun code ; codes de départ `fr`, `en-GB`, `en-US` | Technique 8 |
| T32 | Profil de typographie : fichier YAML (règles de texte et mise en page), profils globaux dans la configuration de l'application, **copie embarquée dans le projet** ; lecture tolérante | Technique 8 |
| T33 | Règles de texte : fonction pure et idempotente `applyTextRules`, zones protégées, un tiret simple de début de ligne jamais converti ; sert à « réappliquer le profil » et à la frappe | Technique 8 |
| T34 | Dépôt unique en espaces de travail npm : `packages/core` (TypeScript pur), `packages/exchange` (Word, ePub, PDF), `apps/shell` (Electron), `apps/ui` (Angular) | Technique 9 |
| T35 | `core` n'accède jamais au disque (ports) ; le processus principal possède disque, export et import ; l'interface passe par une API étroite et typée via `contextBridge` ; isolation et bac à sable actifs ; frontières imposées par la compilation (sans types DOM ni Node) et par `dependency-cruiser` | Technique 9 |
| T36 | Tests en trois couches : Vitest (logique), tests de composants Angular, Playwright sur Electron pour quelques parcours critiques | Technique 9 |
| T37 | Distribution avec electron-builder : AppImage, deb, rpm, NSIS, DMG ; mises à jour automatiques hors première version | Technique 9 |
| T38 | Contraintes d'outillage : une seule version de TypeScript (6.0, imposée par Angular), Electron en version exacte, scripts d'installation npm approuvés explicitement | Technique 9 |
| T39 | Phase 2 : fusion **asynchrone à trois voies** (base, ma version, leur version), sans co-écriture en direct ; transport par un **serveur géré par WYON** (D96), optionnel, la synchronisation par les outils de l'auteur restant possible | Technique 10 |
| T40 | Règles de format pour la fusion : écriture déterministe et seulement si modifié ; un paragraphe par ligne ; auteur et date sur commentaires et notes ; identifiants aléatoires ; `.versions/` et `.exports/` propres à chaque poste ; définitions de notes **en ordre de première référence** (le tri par identifiant est pire, mesuré) | Technique 10 |
| T41 | Contrat de synchronisation à deux appels (`changesSince`, `put` avec révision attendue) ; la fusion se fait chez le client ; état local : curseur et base par fichier | Technique 10 |
| T42 | Fusion : texte par paragraphes puis par mots (`node-diff3`), YAML par clé et listes par identifiant ; un chevauchement réel est un conflit ouvert qui ne détruit rien ; texte d'origine conservé quand rien ne change | Technique 10 |
| T43 | Pas de dépendance aux horloges ; conflits résolus par l'auteur ; liens convergents via le contrôle de cohérence | Technique 10 |
| T44 | Chiffrement de bout en bout : clé de projet aléatoire, clés de travail par HKDF (AES-256-GCM et HMAC-SHA-256), mot de passe par Argon2id, **clé de récupération** remise à l'auteur ; chemins et contenus scellés, identifiants opaques, liaison identifiant et blob par AAD | Technique 11 |
| T45 | Serveur minimal (fastify) : comptes, trousseau, `changes`, `put` avec révision, limites de taille et de quota ; il ne tient aucune clé ; mêmes fusions et client qu'en T41, chiffrement en couche | Technique 11 |
| T46 | Service SaaS payant non auto-hébergeable (D97) ; les secrets de connexion et de chiffrement sont distincts ; TLS obligatoire en production | Technique 11 |
| T47 | Points ouverts : partage et révocation entre co-auteurs, fraîcheur des données (retour en arrière), comptes réels, exploitation, tarifs et RGPD | Technique 11 |
