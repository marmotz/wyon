# Synchronisation server and encryption

Topic 11 of the [technical plan](README.md). Functional: D96, D97. Extends [sync.md](sync.md). Prototype: `prototypes/sync/` (44 tests). **Decisions: T44 to T47.**

## Product framework (D97)

**Paid service, operated by WYON**; no self-hosting, protocol not published. Data is **end-to-end encrypted**: the subscription pays for the service, never for access to the manuscripts.

## Encryption (T44)

| Element | Choice |
|---|---|
| Project key | 32 random bytes, created on the author's machine; two working keys are derived from it by HKDF-SHA-256 (content: AES-256-GCM; names: HMAC-SHA-256) |
| Password | Argon2id (`hash-wasm` 4.13.0, MIT): 19,456 KiB, 2 passes, 1 lane (OWASP minimum according to secondary sources, **to be rechecked on the OWASP page**); measured at less than 3 s in the tests |
| Recovery key | 32 random bytes displayed once (52 base32 characters in 13 groups of 4) to be printed; never sent |
| Key ring (`keyring`) | Stored on the server: the project key wrapped twice (password, recovery key), with the Argon2id parameters and a salt |
| Files | Path and content (and deletion) in a sealed payload; the server sees an **opaque identifier** (HMAC of the path) |
| Binding | The opaque name serves as authenticated data (AAD): a blob moved to another identifier is refused on opening |

Web Crypto is used for everything except Argon2id (no added encryption dependency). **Changing the password** rewraps the project key, without re-encrypting any file; the recovery key remains valid (tested). Rotation of the project key: not done.

## Server (T45)

`fastify` 5.12.9 (MIT), four routes: create an account, read or write the key ring, `GET /changes?cursor=`, `PUT /files/:id` (expected revision, `409` if behind). It holds no key and analyses no blob; blob size (`413`) and per-account quota (`507`) limits. `HttpRemote` fulfils the same contract as the in-memory server of T41; `EncryptedRemote` sits on top. **The synchronisation client and the merges of T41 and T42 are unchanged.**

## Verified (tests)

- After synchronising a project of 4 files, the server contains no word of the text, no file or folder name, nor anything in clear in the key ring.
- Two machines merge and meet the same conflict as in memory, through the network and encryption.
- A new machine opens the project with the **recovery key alone**.
- Isolated accounts; a call without a token is refused (`401`).
- A malicious server swapping two blobs is detected. **Validity check:** without the binding to the identifier, this test fails (it passes without error).
- Alteration of one byte, wrong password, invalid recovery key: refused.

## What the server still sees

Number of files, approximate size of each file, times and frequency of changes, network address and account. A verified account (email) and payment are personal data, separate from the manuscripts.

## Limits and open points (T46, T47)

- **Rollback not detected:** a malicious server can return an old version of a file or hide a change; the AAD does not cover freshness. Lead: a signed hash chain per revision. Not handled.
- **Loss of both the password and the recovery key**: project unrecoverable, by construction. The interface must say so clearly at creation.
- **Sharing between co-authors**: not done. The project key must be sent to each co-author, encrypted for them (a key pair per account), and revocation handled (new project key and re-encryption, hence the rotation to be designed).
- **Real accounts**: simple tokens in the prototype. Still to do: sign-up, email verification, authentication that does not reveal the encryption password (two distinct secrets), rate limiting.
- **Storage and operation**: databases, server backups (encrypted blobs, restorable without a key), availability, monitoring.
- **Subscription, pricing, GDPR** (hosting in the Union, data processing agreement, right to erasure, retention period): product and legal decisions, outside the prototype; consult a lawyer before launch.
- **Offline**: the client keeps everything locally; synchronisation resumes when the network returns (tested in T41).
- **Binary files** (images): not handled.
- **Networking**: TLS not covered (prototype over local HTTP); end-to-end encryption does not replace TLS.
