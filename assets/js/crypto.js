export const algorithm = "AES-GCM";
export const iterations = 600000;
const kdf = "PBKDF2-SHA256";
const version = 1;
const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true });
const formats = new Set(["silnee-vault", "silnee-encrypted-backup"]);

function encode(bytes) {
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 16384) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 16384));
  }
  return btoa(binary);
}

function decode(value, length) {
  if (
    typeof value !== "string" ||
    value.length > 8 * 1024 * 1024 ||
    !/^[A-Za-z0-9+/]+={0,2}$/.test(value) ||
    value.length % 4
  ) {
    throw new Error("Некорректный формат зашифрованных данных.");
  }
  const bytes = Uint8Array.from(atob(value), (char) => char.charCodeAt(0));
  if (length !== undefined && bytes.length !== length) {
    throw new Error("Некорректные параметры шифрования.");
  }
  return bytes;
}

export function inspectEnvelope(data, format) {
  if (
    !formats.has(format) ||
    !data ||
    data.format !== format ||
    data.version !== version ||
    data.algorithm !== algorithm ||
    data.kdf !== kdf ||
    data.iterations !== iterations
  ) {
    throw new Error("Формат или версия шифрования не поддерживается.");
  }
  const salt = decode(data.salt, 16);
  const iv = decode(data.iv, 12);
  const ciphertext = decode(data.ciphertext);
  if (ciphertext.length <= 16)
    throw new Error("Зашифрованные данные повреждены.");
  return { salt, iv, ciphertext };
}

export function checkNewPassword(password) {
  if (Array.from(password).length < 12 || password.length > 1024) {
    throw new Error("Придумай пароль или фразу длиной от 12 символов.");
  }
}

export function newSalt() {
  return crypto.getRandomValues(new Uint8Array(16));
}

export async function deriveKey(password, salt) {
  if (!globalThis.crypto?.subtle)
    throw new Error("Для шифрования нужен защищённый адрес HTTPS.");
  const material = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations },
    material,
    { name: algorithm, length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

function parameters(format, iv) {
  return {
    name: algorithm,
    iv,
    additionalData: encoder.encode(format + ":" + version),
    tagLength: 128,
  };
}

export async function encrypt(serialized, key, salt, format) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt(
    parameters(format, iv),
    key,
    encoder.encode(serialized),
  );
  return {
    format,
    version,
    algorithm,
    kdf,
    iterations,
    salt: encode(salt),
    iv: encode(iv),
    ciphertext: encode(new Uint8Array(ciphertext)),
  };
}

export async function decrypt(envelope, key, format) {
  const { iv, ciphertext } = inspectEnvelope(envelope, format);
  let plain;
  try {
    plain = await crypto.subtle.decrypt(
      parameters(format, iv),
      key,
      ciphertext,
    );
  } catch {
    throw new Error("Неверный пароль или файл повреждён.");
  }
  return decoder.decode(plain);
}
