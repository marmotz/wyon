import { argon2id } from 'hash-wasm';

const subtle = globalThis.crypto.subtle;
const enc = new TextEncoder();
const dec = new TextDecoder();

export const toB64 = (bytes: Uint8Array): string => btoa(String.fromCharCode(...bytes));
export const fromB64 = (text: string): Uint8Array => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
const random = (n: number): Uint8Array => globalThis.crypto.getRandomValues(new Uint8Array(n));

/** Argon2id parameters from the OWASP minimum (19 MiB, 2 passes, 1 lane); to be rechecked against the live page. */
export const KDF = { name: 'argon2id', memoryKiB: 19456, iterations: 2, parallelism: 1 } as const;

export interface ProjectKeys {
  readonly content: CryptoKey;
  readonly ids: CryptoKey;
}

/** The two working keys, both derived from the 32-byte project key, so each has one purpose. */
export async function deriveProjectKeys(projectKey: Uint8Array): Promise<ProjectKeys> {
  const base = await subtle.importKey('raw', projectKey as BufferSource, 'HKDF', false, ['deriveKey']);
  const params = (info: string): HkdfParams => ({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(0), info: enc.encode(info) });
  return {
    content: await subtle.deriveKey(params('wyon content v1'), base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']),
    ids: await subtle.deriveKey(params('wyon ids v1'), base, { name: 'HMAC', hash: 'SHA-256', length: 256 }, false, ['sign']),
  };
}

/** AES-256-GCM; output is base64(iv || ciphertext). `aad` binds the ciphertext to its place (a swapped blob fails). */
export async function seal(key: CryptoKey, plaintext: Uint8Array, aad: string): Promise<string> {
  const iv = random(12);
  const ct = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv: iv as BufferSource, additionalData: enc.encode(aad) }, key, plaintext as BufferSource));
  const out = new Uint8Array(iv.length + ct.length);
  out.set(iv);
  out.set(ct, iv.length);
  return toB64(out);
}

export async function open(key: CryptoKey, sealed: string, aad: string): Promise<Uint8Array> {
  const bytes = fromB64(sealed);
  return new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) as BufferSource, additionalData: enc.encode(aad) }, key, bytes.slice(12) as BufferSource));
}

/** The server-visible name of a file: it never sees the real path. */
export async function opaqueId(keys: ProjectKeys, path: string): Promise<string> {
  return toB64(new Uint8Array(await subtle.sign('HMAC', keys.ids, enc.encode(path)))).replace(/[+/=]/g, (c) => ({ '+': '-', '/': '_', '=': '' })[c]!);
}

export const encodeText = (text: string): Uint8Array => enc.encode(text);
export const decodeText = (bytes: Uint8Array): string => dec.decode(bytes);

// --- recovery key: 32 random bytes shown as 52 base32 characters in groups of 4 ---

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function formatRecoveryKey(bytes: Uint8Array): string {
  let bits = '';
  for (const b of bytes) bits += b.toString(2).padStart(8, '0');
  let out = '';
  for (let i = 0; i < bits.length; i += 5) out += ALPHABET[parseInt(bits.slice(i, i + 5).padEnd(5, '0'), 2)];
  return out.match(/.{1,4}/g)!.join('-');
}

export function parseRecoveryKey(text: string): Uint8Array {
  const clean = text.replace(/[\s-]/g, '').toUpperCase();
  let bits = '';
  for (const ch of clean) {
    const v = ALPHABET.indexOf(ch);
    if (v < 0) throw new Error('invalid recovery key');
    bits += v.toString(2).padStart(5, '0');
  }
  const bytes = Uint8Array.from({ length: 32 }, (_, i) => parseInt(bits.slice(i * 8, i * 8 + 8), 2));
  if (clean.length !== 52) throw new Error('invalid recovery key');
  return bytes;
}

// --- keyring: the project key wrapped twice, by the password and by the recovery key ---

export interface Keyring {
  readonly version: 1;
  readonly kdf: typeof KDF & { readonly salt: string };
  readonly byPassword: string;
  readonly byRecovery: string;
}

async function passwordKey(password: string, salt: Uint8Array, kdf: typeof KDF): Promise<CryptoKey> {
  const raw = await argon2id({ password, salt, parallelism: kdf.parallelism, iterations: kdf.iterations, memorySize: kdf.memoryKiB, hashLength: 32, outputType: 'binary' });
  return subtle.importKey('raw', raw as BufferSource, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

const recoveryWrapKey = (bytes: Uint8Array): Promise<CryptoKey> => subtle.importKey('raw', bytes as BufferSource, 'AES-GCM', false, ['encrypt', 'decrypt']);

export interface NewProject {
  readonly keyring: Keyring;
  /** Shown once to the author, to print or store. Never sent anywhere. */
  readonly recoveryKey: string;
  readonly keys: ProjectKeys;
}

export async function createKeyring(password: string): Promise<NewProject> {
  const projectKey = random(32);
  const recovery = random(32);
  const salt = random(16);
  const keyring: Keyring = {
    version: 1,
    kdf: { ...KDF, salt: toB64(salt) },
    byPassword: await seal(await passwordKey(password, salt, KDF), projectKey, 'keyring:password'),
    byRecovery: await seal(await recoveryWrapKey(recovery), projectKey, 'keyring:recovery'),
  };
  return { keyring, recoveryKey: formatRecoveryKey(recovery), keys: await deriveProjectKeys(projectKey) };
}

async function projectKeyFromPassword(keyring: Keyring, password: string): Promise<Uint8Array> {
  return open(await passwordKey(password, fromB64(keyring.kdf.salt), keyring.kdf), keyring.byPassword, 'keyring:password');
}

export async function unlockWithPassword(keyring: Keyring, password: string): Promise<ProjectKeys> {
  return deriveProjectKeys(await projectKeyFromPassword(keyring, password));
}

export async function unlockWithRecoveryKey(keyring: Keyring, recoveryKey: string): Promise<ProjectKeys> {
  return deriveProjectKeys(await open(await recoveryWrapKey(parseRecoveryKey(recoveryKey)), keyring.byRecovery, 'keyring:recovery'));
}

/** New password, same project key and same recovery key; no file is re-encrypted. Needs the recovery key or the old password. */
export async function rewrapPassword(keyring: Keyring, projectKey: Uint8Array, newPassword: string): Promise<Keyring> {
  const salt = random(16);
  return { ...keyring, kdf: { ...KDF, salt: toB64(salt) }, byPassword: await seal(await passwordKey(newPassword, salt, KDF), projectKey, 'keyring:password') };
}

export async function recoverProjectKey(keyring: Keyring, recoveryKey: string): Promise<Uint8Array> {
  return open(await recoveryWrapKey(parseRecoveryKey(recoveryKey)), keyring.byRecovery, 'keyring:recovery');
}

export { projectKeyFromPassword };
