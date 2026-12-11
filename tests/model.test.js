import assert from "node:assert/strict";
import test from "node:test";
import { inspectEnvelope, iterations } from "../assets/js/crypto.js";
import { defaults, normalize, validDate } from "../assets/js/model.js";
import {
  encryptedBackup,
  encryptedBackupFormat,
  JournalStorage,
  legacyKey,
  plainBackup,
  readEncryptedBackup,
  readPlainBackup,
  storageKey,
  vaultFormat,
} from "../assets/js/storage.js";
import { secondsLeft, startRest } from "../assets/js/timer.js";
import {
  currentWeek,
  exerciseFor,
  newSession,
  plannedDate,
  previousSets,
  sessionKeys,
} from "../assets/js/workouts.js";

class MemoryStorage {
  items = new Map();
  getItem(key) {
    return this.items.get(key) ?? null;
  }
  setItem(key, value) {
    this.items.set(key, value);
  }
  removeItem(key) {
    this.items.delete(key);
  }
}

const legacy = {
  version: 1,
  week: 2,
  day: "B",
  tab: "guide",
  start: "2025-01-03",
  deload: true,
  nut: { weight: 71, height: 181, age: 31, activity: "1.45" },
  sessions: {
    "2-B": {
      notes: "Тестовая запись",
      exercises: {
        rdl: [{ kg: "22,5", reps: "11", rir: "2", done: true }],
      },
    },
  },
  checks: { 2: [true, false] },
  measures: [
    { id: "m1", date: "2025-01-03", weight: "71.3" },
    { id: "m2", date: "2025-01-03", weight: "71.3" },
  ],
};

test("перенос v1 сохраняет подходы, настройки, замеры, RIR и незавершённое занятие", () => {
  const state = normalize(legacy);
  assert.equal(state.version, 3);
  assert.equal(state.active, "2-B");
  assert.equal(state.tab, "home");
  assert.equal(state.settings.deload, true);
  assert.equal(state.nut.age, "31");
  assert.equal(state.profile.age, "");
  assert.equal(state.measures.length, 1);
  assert.equal(state.measures[0].weight, "71.3");
  assert.deepEqual(state.sessions["2-B"].exercises.rdl[0], {
    kg: "22.5",
    reps: "11",
    rir: "2",
    done: true,
  });
  assert.equal(state.checks[2][0], true);
  assert.deepEqual(readPlainBackup(JSON.parse(plainBackup(state))), state);
});

test("валидация отклоняет несовместимые версии, неверные даты, типы и изменённый порядок", () => {
  const state = defaults();
  state.sessions["1-A"] = newSession("1-A", false);
  assert.throws(() => normalize({ ...state, version: 34 }), /версия/);
  assert.throws(() => normalize({ ...state, start: "2025-02-31" }));
  assert.throws(() =>
    normalize({ ...state, profile: { ...state.profile, age: [] } }),
  );
  assert.throws(() => normalize({ ...state, active: "3-C" }));
  state.sessions["1-A"].order[0] = state.sessions["1-A"].order[1];
  assert.throws(() => normalize(state));
  assert.equal(validDate("2024-02-29"), true);
});

test("в полном цикле 36 занятий и исходные объёмы по фазам", () => {
  assert.equal(sessionKeys.length, 36);
  assert.equal(newSession("3-A", false).exercises.squat.length, 2);
  assert.equal(newSession("4-A", false).exercises.squat.length, 3);
  assert.equal(newSession("12-A", true).exercises.squat.length, 2);
  assert.equal(newSession("12-A", true).exercises.bench.length, 1);
  assert.equal(plannedDate("2025-12-29", "2-C"), "2026-01-09");
  assert.equal(currentWeek("2025-12-29", "2026-01-09"), 2);
  assert.equal(currentWeek("2025-12-29", "2025-12-20"), 1);
});

test("замены связывают историю с фактическим упражнением", () => {
  const state = defaults();
  const session = newSession("1-A", false);
  state.sessions["1-A"] = session;
  session.options.squat = { replacement: "legpress" };
  session.exercises.squat[0] = { kg: "24", reps: "13", rir: "1", done: true };
  assert.equal(
    exerciseFor("1-A", session, "squat").name,
    "Жим ногами в тренажёре",
  );
  assert.equal(previousSets(state, "1-B", "squat"), null);
  assert.equal(previousSets(state, "1-C", "legpress").rows[0].kg, "24");
});

test("таймер устойчив к приостановке вкладки и восстановлению", () => {
  const start = 1_000_000;
  const timer = JSON.parse(JSON.stringify(startRest(90, start)));
  assert.equal(secondsLeft(timer, start + 75_100), 15);
  assert.equal(secondsLeft(timer, start + 90_000), 0);
});

test("хранилище удаляет прежнюю запись только после успешной миграции", async () => {
  const storage = new MemoryStorage();
  storage.setItem(legacyKey, JSON.stringify(legacy));
  const journal = new JournalStorage(storage);
  const opened = journal.open();
  assert.ok(opened.migrated);
  const write = storage.setItem;
  storage.setItem = () => {
    throw new Error("test quota");
  };
  await assert.rejects(journal.save(opened.state), /quota/);
  assert.equal(storage.getItem(storageKey), null);
  assert.ok(storage.getItem(legacyKey));
  storage.setItem = write;
  await journal.save(opened.state);
  assert.equal(storage.getItem(legacyKey), null);
  assert.equal(JSON.parse(storage.getItem(storageKey)).version, 3);
});

test("шифрование защищает журнал, использует новый IV, отклоняет устаревшие записи вкладок", async () => {
  const storage = new MemoryStorage();
  const journal = new JournalStorage(storage);
  const { state } = journal.open();
  state.profile.name = "Синтетический профиль";
  const password = "Синтетический пароль для теста";
  await journal.save(state);
  const stale = new JournalStorage(storage);
  const staleState = stale.open().state;
  await journal.enable(state, password);
  const original = JSON.parse(storage.getItem(storageKey));
  assert.equal(original.iterations, iterations);
  assert.ok(inspectEnvelope(original, vaultFormat));
  assert.ok(!storage.getItem(storageKey).includes(state.profile.name));
  state.profile.notes = "Изменено в памяти";
  await journal.save(state);
  const saved = JSON.parse(storage.getItem(storageKey));
  assert.notEqual(saved.iv, original.iv);
  assert.equal(saved.salt, original.salt);
  await assert.rejects(stale.save(staleState), /другой вкладке/);
  const reopened = new JournalStorage(storage);
  assert.ok(reopened.open().locked);
  await assert.rejects(
    reopened.unlock("Неверный тестовый пароль"),
    /Неверный пароль/,
  );
  const unlocked = await reopened.unlock(password);
  assert.equal(unlocked.state.profile.notes, "Изменено в памяти");
  await reopened.disable(unlocked.state);
  assert.equal(
    JSON.parse(storage.getItem(storageKey)).profile.name,
    state.profile.name,
  );
});

test("зашифрованная копия проверяет пароль, вид контейнера и целостность", async () => {
  const state = normalize(legacy);
  const pass = "Пароль из тестового сценария";
  const envelope = JSON.parse(await encryptedBackup(state, pass));
  assert.deepEqual(await readEncryptedBackup(envelope, pass), state);
  assert.throws(() => inspectEnvelope(envelope, vaultFormat));
  await assert.rejects(
    readEncryptedBackup(envelope, "Другой пароль для теста"),
    /Неверный пароль/,
  );
  assert.equal(envelope.format, encryptedBackupFormat);
  envelope.ciphertext =
    (envelope.ciphertext[0] === "A" ? "B" : "A") + envelope.ciphertext.slice(1);
  await assert.rejects(readEncryptedBackup(envelope, pass), /повреждён/);
});

test("при ошибке записи незаписанные правки можно удержать в зашифрованном виде до разблокировки", async () => {
  const storage = new MemoryStorage();
  const journal = new JournalStorage(storage);
  const { state } = journal.open();
  const password = "Тестовый пароль незаписанного черновика";
  await journal.enable(state, password);
  const saved = storage.getItem(storageKey);
  state.profile.notes = "Строка для проверки";
  await journal.sealUnsaved(state);
  journal.forget();
  assert.ok(!JSON.stringify(journal.sealed).includes(state.profile.notes));
  assert.equal(storage.getItem(storageKey), saved);
  const restored = await journal.unlock(password);
  assert.equal(restored.state.profile.notes, state.profile.notes);
  assert.equal(restored.unsaved, true);
  await journal.save(restored.state);
  assert.equal(journal.sealed, null);
});

test("миграция v2 переносит явный стаж в месяцы и сохраняет исходное описание", async () => {
  const storage = new MemoryStorage();
  const old = defaults();
  old.version = 2;
  old.onboarded = true;
  delete old.profile.experienceMonths;
  old.profile.experience = "2 года";
  old.sessions["1-A"] = newSession("1-A", false);
  old.sessions["1-A"].exercises.squat[0].kg = "25";
  storage.setItem(storageKey, JSON.stringify(old));

  const journal = new JournalStorage(storage);
  const { migrated, state } = journal.open();
  assert.equal(migrated, true);
  assert.equal(state.profile.experienceMonths, "24");
  assert.equal(state.profile.experience, "2 года");
  assert.equal(state.sessions["1-A"].exercises.squat[0].kg, "25");
  await journal.save(state);
  assert.equal(JSON.parse(storage.getItem(storageKey)).version, 3);

  for (const [description, expected] of [
    ["5 месяцев", "5"],
    ["3", ""],
    ["Силовые несколько лет", ""],
  ]) {
    const imported = normalize({
      ...old,
      profile: { ...old.profile, experience: description },
    });
    assert.equal(imported.profile.experienceMonths, expected);
    assert.equal(imported.profile.experience, description);
  }
  assert.throws(() =>
    normalize({
      ...state,
      profile: { ...state.profile, experienceMonths: "2.5" },
    }),
  );
});

test("зашифрованный журнал v2 открывается и сохраняется в новой схеме", async () => {
  const storage = new MemoryStorage();
  const previous = new JournalStorage(storage);
  previous.open();
  const old = defaults();
  old.version = 2;
  delete old.profile.experienceMonths;
  old.profile.experience = "1 год";
  const password = "Тестовый пароль для версии 2";
  await previous.enable(old, password);

  const current = new JournalStorage(storage);
  assert.equal(current.open().locked, true);
  const { state, migrated } = await current.unlock(password);
  assert.equal(migrated, true);
  assert.equal(state.profile.experienceMonths, "12");
  await current.save(state);
  assert.equal(JSON.parse(storage.getItem(storageKey)).format, vaultFormat);
  assert.equal(
    (await current.unlock(password)).state.profile.experience,
    "1 год",
  );
});
