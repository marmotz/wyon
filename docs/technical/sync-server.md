# Serveur de synchronisation et chiffrement

Sujet 11 du [plan technique](README.md). Fonctionnel : D96, D97. Prolonge [sync.md](sync.md). Prototype : `prototypes/sync/` (44 tests). **Décisions : T44 à T47.**

## Cadre produit (D97)

Service **payant, exploité par WYON** ; pas d'auto-hébergement, protocole non publié. Les données sont **chiffrées de bout en bout** : l'abonnement paie le service, jamais un accès aux manuscrits.

## Chiffrement (T44)

| Élément | Choix |
|---|---|
| Clé de projet | 32 octets aléatoires, créée sur le poste de l'auteur ; deux clés de travail en sont dérivées par HKDF-SHA-256 (contenu : AES-256-GCM ; noms : HMAC-SHA-256) |
| Mot de passe | Argon2id (`hash-wasm` 4.13.0, MIT) : 19 456 Kio, 2 passes, 1 voie (minimum OWASP selon des sources secondaires, **à revérifier sur la page OWASP**) ; mesuré à moins de 3 s dans les tests |
| Clé de récupération | 32 octets aléatoires affichés une fois (52 caractères base32 en 13 groupes de 4) à imprimer ; jamais envoyés |
| Trousseau (`keyring`) | Stocké sur le serveur : la clé de projet enveloppée deux fois (mot de passe, clé de récupération), avec les paramètres Argon2id et un sel |
| Fichiers | Chemin et contenu (et suppression) dans une charge utile scellée ; le serveur voit un **identifiant opaque** (HMAC du chemin) |
| Liaison | Le nom opaque sert de donnée authentifiée (AAD) : un blob déplacé vers un autre identifiant est refusé à l'ouverture |

Web Crypto sert à tout sauf Argon2id (aucune dépendance de chiffrement ajoutée). **Changer de mot de passe** réenveloppe la clé de projet, sans rechiffrer un fichier ; la clé de récupération reste valable (testé). Rotation de la clé de projet : non faite.

## Serveur (T45)

`fastify` 5.12.9 (MIT), quatre routes : créer un compte, lire ou écrire le trousseau, `GET /changes?cursor=`, `PUT /files/:id` (révision attendue, `409` en cas de retard). Il ne tient aucune clé et n'analyse aucun blob ; limites de taille de blob (`413`) et de quota par compte (`507`). `HttpRemote` tient le même contrat que le serveur en mémoire de T41 ; `EncryptedRemote` se place par-dessus. **Le client de synchronisation et les fusions de T41 et T42 sont inchangés.**

## Vérifié (tests)

- Le serveur, après synchronisation d'un projet de 4 fichiers, ne contient aucun mot du texte, aucun nom de fichier ni de dossier, ni en clair dans le trousseau.
- Deux postes fusionnent et rencontrent le même conflit qu'en mémoire, à travers le réseau et le chiffrement.
- Un nouveau poste ouvre le projet avec la **clé de récupération seule**.
- Comptes isolés ; appel sans jeton refusé (`401`).
- Un serveur malveillant qui échange deux blobs est détecté. **Contrôle de validité :** sans la liaison à l'identifiant, ce test échoue (il passe sans erreur).
- Altération d'un octet, mauvais mot de passe, clé de récupération invalide : refusés.

## Ce que le serveur voit encore

Nombre de fichiers, taille approximative de chaque fichier, moments et fréquence des modifications, adresse réseau et compte. Un compte vérifié (courriel) et le paiement sont des données personnelles, séparées des manuscrits.

## Limites et points ouverts (T46, T47)

- **Retour en arrière non détecté :** un serveur malveillant peut renvoyer une ancienne version d'un fichier ou masquer une modification ; l'AAD ne couvre pas la fraîcheur. Piste : chaîne de hachage signée par révision. Non traité.
- **Perte du mot de passe et de la clé de récupération** : projet irrécupérable, par construction. L'interface doit le dire clairement à la création.
- **Partage entre co-auteurs** : non fait. Il faut envoyer la clé de projet à chaque co-auteur, chiffrée pour lui (paire de clés par compte), et gérer la révocation (nouvelle clé de projet et rechiffrement, d'où la rotation à concevoir).
- **Comptes réels** : jetons simples dans le prototype. Restent à faire : inscription, vérification du courriel, authentification qui ne révèle pas le mot de passe de chiffrement (deux secrets distincts), limitation de débit.
- **Stockage et exploitation** : bases, sauvegardes du serveur (des blobs chiffrés, restaurables sans clé), disponibilité, supervision.
- **Abonnement, tarifs, RGPD** (hébergement dans l'Union, contrat de sous-traitance, droit à l'effacement, durée de conservation) : décisions produit et juridiques, hors prototype ; consultation d'un juriste avant lancement.
- **Hors ligne** : le client garde tout localement ; la synchronisation reprend au retour du réseau (testé en T41).
- **Fichiers binaires** (images) : non traités.
- **Mise en réseau** : TLS non couvert (prototype en HTTP local) ; le chiffrement de bout en bout ne remplace pas TLS.
