import {
  decrypt,
  deriveKey,
  encrypt,
  inspectEnvelope,
  newSalt,
} from "./crypto.js";
import { defaults, normalize, schemaVersion } from "./model.js";

export const storageKey = "silnee_diary_v2";
export const legacyKey = "silnee_diary_v1";
export const vaultFormat = "silnee-vault";
export const backupFormat = "silnee-backup";
export const encryptedBackupFormat = "silnee-encrypted-backup";

function storageChanged() {
  return new Error(
    "Журнал изменён в другой вкладке. Скачай копию текущего журнала и открой страницу заново.",
  );
}

export class JournalStorage {
  constructor(storage, locks = globalThis.navigator?.locks) {
    this.storage = storage;
    this.locks = locks;
    this.raw = null;
    this.legacy = null;
    this.key = null;
    this.salt = null;
    this.envelope = null;
    this.sealed = null;
    this.inFlight = null;
    this.pending = null;
  }

  open() {
    this.raw = this.storage.getItem(storageKey);
    this.legacy = this.storage.getItem(legacyKey);
    this.forget();
    this.envelope = null;
    this.sealed = null;
    if (this.raw === null) {
      return this.legacy === null
        ? { state: defaults() }
        : { state: normalize(JSON.parse(this.legacy)), migrated: true };
    }
    const record = JSON.parse(this.raw);
    if (record?.format === vaultFormat) {
      inspectEnvelope(record, vaultFormat);
      this.envelope = record;
      return { locked: true };
    }
    return {
      state: normalize(record),
      migrated: record.version !== schemaVersion,
    };
  }

  get protected() {
    return this.envelope !== null;
  }

  async unlock(password) {
    const envelope = this.sealed ?? this.envelope;
    if (!envelope) throw new Error("Зашифрованный журнал не найден.");
    const { salt } = inspectEnvelope(envelope, vaultFormat);
    const key = await deriveKey(password, salt);
    const raw = JSON.parse(await decrypt(envelope, key, vaultFormat));
    const state = normalize(raw);
    if (!this.sealed && this.storage.getItem(storageKey) !== this.raw)
      throw storageChanged();
    this.key = key;
    this.salt = salt;
    return {
      state,
      migrated: raw.version !== state.version,
      unsaved: Boolean(this.sealed),
    };
  }

  write(record, expectedLegacy = this.legacy) {
    const raw = typeof record === "string" ? record : JSON.stringify(record);
    const commit = () => {
      if (
        this.storage.getItem(storageKey) !== this.raw ||
        this.storage.getItem(legacyKey) !== expectedLegacy
      )
        throw storageChanged();
      this.storage.setItem(storageKey, raw);
      this.raw = raw;
      if (expectedLegacy !== null) {
        this.storage.removeItem(legacyKey);
        this.legacy = null;
      }
    };
    return this.locks?.request
      ? this.locks.request(storageKey, commit)
      : commit();
  }

  async save(state) {
    if (this.protected && !this.key)
      throw new Error("Сначала разблокируй журнал.");
    this.pending = JSON.stringify(state);
    if (!this.inFlight)
      this.inFlight = Promise.resolve().then(() => this.drain());
    return this.inFlight;
  }

  async drain() {
    try {
      while (this.pending !== null) {
        const snapshot = this.pending;
        this.pending = null;
        const envelope = this.key
          ? await encrypt(snapshot, this.key, this.salt, vaultFormat)
          : null;
        await this.write(envelope || snapshot);
        if (envelope) this.envelope = envelope;
        this.sealed = null;
      }
    } finally {
      this.inFlight = null;
      this.pending = null;
    }
  }

  async enable(state, password) {
    const salt = newSalt();
    const key = await deriveKey(password, salt);
    const envelope = await encrypt(
      JSON.stringify(state),
      key,
      salt,
      vaultFormat,
    );
    await this.write(envelope);
    this.key = key;
    this.salt = salt;
    this.envelope = envelope;
    this.sealed = null;
  }

  async disable(state) {
    await this.write(state);
    this.envelope = null;
    this.sealed = null;
    this.forget();
  }

  async sealUnsaved(state) {
    this.sealed = await encrypt(
      JSON.stringify(state),
      this.key,
      this.salt,
      vaultFormat,
    );
  }

  forget() {
    this.key = null;
    this.salt = null;
  }

  async clearRecord() {
    const clear = () => {
      if (
        this.storage.getItem(storageKey) !== this.raw ||
        this.storage.getItem(legacyKey) !== this.legacy
      )
        throw storageChanged();
      this.storage.removeItem(legacyKey);
      this.storage.removeItem(storageKey);
    };
    if (this.locks?.request) await this.locks.request(storageKey, clear);
    else clear();
  }
}

export function plainBackup(state) {
  return JSON.stringify({ format: backupFormat, version: 1, state }, null, 2);
}

export async function encryptedBackup(state, password) {
  const salt = newSalt();
  const key = await deriveKey(password, salt);
  const envelope = await encrypt(
    JSON.stringify(state),
    key,
    salt,
    encryptedBackupFormat,
  );
  return JSON.stringify(envelope, null, 2);
}

export function readPlainBackup(raw) {
  if (raw?.format === backupFormat) {
    if (raw.version !== 1)
      throw new Error("Версия формата резервной копии не поддерживается.");
    return normalize(raw.state);
  }
  return normalize(raw);
}

export async function readEncryptedBackup(raw, password) {
  const format =
    raw?.format === vaultFormat ? vaultFormat : encryptedBackupFormat;
  const { salt } = inspectEnvelope(raw, format);
  const key = await deriveKey(password, salt);
  return normalize(JSON.parse(await decrypt(raw, key, format)));
}
