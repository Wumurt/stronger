import {
  $,
  ask,
  clearDownload,
  clearToast,
  escapeHTML as esc,
  notify,
  offerFile,
} from "./ui.js";
import {
  dateText,
  currentWeek,
  catalog,
  localDate,
  phase,
  plannedDate,
  sessionKeys,
  hasSessionData,
  exerciseFor,
} from "./workouts.js";
import {
  defaults,
  maxBackupBytes,
  measureLabels,
  numberField,
  normalize,
  validateMeasure,
  validDate,
} from "./model.js";
import { bindTraining } from "./training.js";
import { renderMeasures, renderProgress } from "./charts.js";
import {
  nutritionFields,
  paintNutrition,
  renderNutrition,
} from "./nutrition.js";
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
} from "./storage.js";
import { checkNewPassword, inspectEnvelope } from "./crypto.js";
import { initPwa } from "./pwa.js";

let journal;
let state = null;
let working = false;
let locking = false;
let lockTimeout;
let lastActivity;
let externalChange = false;
let saveGeneration = 0;
const diary = $("diary");
const profileForm = $("profileForm");
const mediaTheme = matchMedia("(prefers-color-scheme: dark)");

function storageError(error) {
  const warning = $("storageWarning");
  warning.textContent =
    error.name === "QuotaExceededError"
      ? "Хранилище переполнено. Скачай резервную копию текущего журнала."
      : error.name === "SecurityError"
        ? "Браузер заблокировал сохранение. Скачай резервную копию текущего журнала."
        : "Не удалось сохранить журнал. " + error.message;
  warning.hidden = false;
  $("storageStatus").textContent = "Изменения не сохранены";
}

async function save() {
  if (!state) return true;
  if (working) return false;
  const generation = ++saveGeneration;
  $("storageStatus").textContent = "Сохраняем…";
  try {
    await journal.save(state);
    if (generation === saveGeneration && state) {
      $("storageWarning").hidden = true;
      $("storageStatus").textContent = "Сохранено на устройстве";
    }
    return true;
  } catch (error) {
    storageError(error);
    return false;
  }
}

async function exclusive(operation, showError = storageError) {
  if (working || locking) return;
  working = true;
  diary.inert = true;
  try {
    if (journal.inFlight) await journal.inFlight.catch(() => {});
    await operation();
  } catch (error) {
    showError(error);
  } finally {
    working = false;
    diary.inert = false;
    scheduleLock();
  }
}

function updateTheme() {
  const theme = state?.settings.theme || "system";
  document.documentElement.dataset.theme = theme;
  const dark = theme === "dark" || (theme === "system" && mediaTheme.matches);
  document.querySelector("meta[name=theme-color]").content = dark
    ? "#151c19"
    : "#f6f5f0";
}
mediaTheme.addEventListener("change", updateTheme);

function renderHome() {
  const completed = Object.values(state.sessions).filter(
    (session) => session.complete,
  ).length;
  const week = currentWeek(state.start);
  const next = training.nextKey();
  const nextWorkout = next ? state.sessions[next] : undefined;
  const [stage, detail] = phase(week, state.settings.deload);
  $("totalDone").textContent = completed + " / 36";
  $("totalBar").value = completed;
  $("heroDetail").textContent =
    "Пройдено " + Math.round((completed / 36) * 100) + "% цикла";
  $("homeWeek").textContent = "Неделя программы " + week + " из 12";
  $("homePhase").textContent = stage;
  $("homeTip").textContent =
    detail +
    ". Добавляй вес после достижения верхней границы повторений с нужным запасом.";
  $("homeStart").disabled = !next;
  $("homeStart").textContent = nextWorkout?.started
    ? "Продолжить тренировку"
    : "Начать тренировку";
  if (!next) $("homeNext").textContent = "Все 36 тренировок завершены.";
  else {
    const [nextWeek, letter] = next.split("-");
    const date = nextWorkout?.date || plannedDate(state.start, next);
    $("homeNext").textContent =
      (nextWorkout?.started ? "Начата" : "Следующая") +
      " · Full Body " +
      letter +
      " · неделя " +
      nextWeek +
      (date ? " · " + dateText(date) : "");
  }
  const last = state.settings.lastBackup;
  const hasData =
    state.onboarded ||
    Object.values(state.sessions).some(hasSessionData) ||
    state.measures.length > 0;
  $("backupReminder").hidden =
    !hasData || Boolean(last && Date.now() - Date.parse(last) < 14 * 86400000);
  paintUpdate();
}

function renderProfile() {
  const { profile, settings } = state;
  $("profileHeading").textContent = state.onboarded
    ? "Профиль"
    : "Создай профиль";
  $("skipProfile").hidden = state.onboarded;
  for (const [field, value] of Object.entries(profile)) {
    if (field !== "initialWeights")
      profileForm.elements.namedItem(field).value = value;
  }
  $("startDate").value = state.start;
  $("initialWeights").innerHTML = [...catalog]
    .map(
      ([id, exercise]) =>
        `<label class="field">${esc(exercise[1])}, кг<input type="number" inputmode="decimal" min="0" max="500"
      step="0.01" name="weight-${id}" value="${esc(profile.initialWeights[id])}"></label>`,
    )
    .join("");
  $("theme").value = settings.theme;
  $("deload").checked = settings.deload;
  $("autoRest").checked = settings.autoRest;
  $("autoLock").value = settings.autoLock;
  $("autoLock").disabled = !journal.protected;
  $("enableLock").hidden = journal.protected;
  $("disableLock").hidden = !journal.protected;
  $("quickLock").hidden = !journal.protected;
  $("protectionStatus").textContent = journal.protected
    ? "Шифрование включено."
    : "Можно включить шифрование журнала и блокировку паролем.";
  const installed =
    matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  $("installedMode").textContent = installed
    ? "Дневник открыт как установленное приложение."
    : "";
}

function paintTab() {
  document.querySelectorAll("[data-tab]").forEach((button) => {
    if (button.dataset.tab === state.tab)
      button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  });
  document
    .querySelectorAll(".view")
    .forEach((view) => (view.hidden = view.id !== state.tab));
  if (state.tab === "home") renderHome();
  if (state.tab === "training") training.render();
  if (state.tab === "progress") renderProgress(state);
  if (state.tab === "nutrition") renderNutrition(state.nut);
  if (state.tab === "settings") renderProfile();
  paintUpdate();
}

function switchTab(tab, scroll = true) {
  state.tab = tab;
  paintTab();
  if (scroll) window.scrollTo(0, 0);
  void save();
}

function select(key, scroll = false) {
  const [week, day] = key.split("-");
  state.week = Number(week);
  state.day = day;
  switchTab("training", scroll);
}

const training = bindTraining({
  getState: () => state,
  save,
  select,
  updateHome: renderHome,
});
const paintUpdate = initPwa({
  trainingActive: () => Boolean(state?.active && state.tab === "training"),
  beforeUpdate: async () =>
    !working && !locking && !journal?.sealed && (await save()),
});

function showState(next) {
  state = next;
  if (!state.onboarded) state.tab = "settings";
  $("locked").hidden = true;
  $("recovery").hidden = true;
  $("quickLock").hidden = !journal.protected;
  diary.hidden = false;
  $("storageStatus").textContent = "Данные на устройстве";
  $("measureForm").elements.date.value ||= localDate();
  $("measureMetric").replaceChildren(
    ...Object.entries(measureLabels).map(
      ([field, name]) => new Option(name, field),
    ),
  );
  updateTheme();
  paintTab();
  training.resumeTimer();
  touch();
}

function wipeScreen() {
  training.stopTimer();
  clearDownload();
  clearToast();
  if ($("actionDialog").open) $("actionDialog").close();
  for (const id of [
    "exerciseList",
    "weeks",
    "days",
    "weeklyCheck",
    "history",
    "exerciseHistory",
    "progressCalendar",
    "measureHistory",
    "strengthChart",
    "measureChart",
    "initialWeights",
    "chartExercise",
    "macroBar",
  ])
    $(id).replaceChildren();
  for (const form of diary.querySelectorAll("form")) form.reset();
  for (const id of [
    "sessionDate",
    "sessionFeeling",
    "sessionMinutes",
    "sessionNotes",
    ...Object.keys(nutritionFields),
  ])
    $(id).value = "";
  for (const id of [
    "homeNext",
    "homeWeek",
    "heroDetail",
    "totalDone",
    "setsCount",
    "workLabel",
    "workSub",
    "workStatus",
    "pSessions",
    "pSets",
    "pWeeks",
    "bmr",
    "kcal",
    "bmi",
    "protein",
    "fat",
    "carbs",
    "proteinRange",
  ])
    $(id).textContent = "";
  for (const id of ["totalBar", "workBar"]) $(id).value = 0;
  $("importFile").value = "";
  $("unlockPassword").value = "";
  $("profilePanel").querySelector("details").open = false;
  state = null;
  saveGeneration++;
  updateTheme();
}

function showLocked() {
  diary.hidden = true;
  $("locked").hidden = false;
  $("quickLock").hidden = true;
  $("unlockError").textContent = "";
  $("storageWarning").hidden = true;
  $("storageStatus").textContent = "Защищённый журнал";
  $("lockedNote").hidden = !journal.sealed;
  paintUpdate();
}

async function lock() {
  if (!state || !journal.protected || working || locking) return;
  locking = true;
  diary.inert = true;
  if ($("actionDialog").open) $("actionDialog").close();
  try {
    if (!(await save())) await journal.sealUnsaved(state);
  } catch {
    // The persistent encrypted snapshot remains available if Web Crypto fails.
  } finally {
    journal.forget();
    wipeScreen();
    showLocked();
    diary.inert = false;
    locking = false;
  }
  $("unlockPassword").focus();
}

function scheduleLock() {
  clearTimeout(lockTimeout);
  if (
    !state ||
    !journal?.protected ||
    !state.settings.autoLock ||
    working ||
    locking
  )
    return;
  const remaining = lastActivity + state.settings.autoLock * 60000 - Date.now();
  if (remaining <= 0) void lock();
  else lockTimeout = setTimeout(scheduleLock, remaining);
}

function touch() {
  if (!state) return;
  const now = Date.now();
  if (
    journal.protected &&
    state.settings.autoLock &&
    now - lastActivity >= state.settings.autoLock * 60000
  ) {
    void lock();
    return;
  }
  lastActivity = now;
  scheduleLock();
}
for (const name of ["pointerdown", "keydown", "input"])
  window.addEventListener(name, touch, { capture: true, passive: true });
document.addEventListener("visibilitychange", () => {
  if (document.hidden && state && !working && !locking) void save();
  scheduleLock();
});

$("quickLock").onclick = () => void lock();
$("unlockForm").onsubmit = (event) => {
  event.preventDefault();
  if (working || (externalChange && !journal.sealed)) return;
  const password = $("unlockPassword").value;
  $("unlockPassword").value = "";
  $("unlockError").textContent = "";
  const unlockForm = $("unlockForm");
  unlockForm.inert = true;
  void exclusive(
    async () => {
      try {
        const opened = await journal.unlock(password);
        if (opened.migrated) await journal.save(opened.state);
        lastActivity = Date.now();
        showState(opened.state);
        if (opened.unsaved)
          storageError(
            new Error(
              "Часть записей пока хранится только в этой вкладке. Скачай резервную копию.",
            ),
          );
      } finally {
        unlockForm.inert = false;
      }
    },
    (error) => {
      $("unlockError").textContent = error.message;
      $("unlockPassword").focus();
    },
  );
};

async function askPassword(title, creating = false) {
  const answer = await ask({
    title,
    message: creating
      ? "Используй пароль или фразу от 12 символов. Сохрани пароль для восстановления данных."
      : "",
    confirm: creating ? "Продолжить" : "Открыть",
    input: {
      name: "Пароль",
      type: "password",
      required: true,
      autocomplete: creating ? "new-password" : "current-password",
    },
  });
  if (!answer?.value || !creating) return answer?.value;
  checkNewPassword(answer.value);
  const again = await ask({
    title: "Повтори пароль",
    confirm: "Подтвердить",
    input: {
      name: "Пароль",
      type: "password",
      required: true,
      autocomplete: "new-password",
    },
  });
  if (!again) return undefined;
  if (answer.value !== again.value) throw new Error("Пароли различаются.");
  return answer.value;
}

$("enableLock").onclick = async () => {
  try {
    const password = await askPassword("Включить шифрование журнала", true);
    if (!password || !state) return;
    await exclusive(async () => {
      await journal.enable(state, password);
      renderProfile();
      $("storageStatus").textContent = "Журнал зашифрован";
      $("storageWarning").hidden = true;
      clearDownload();
      notify("Шифрование включено.");
    });
  } catch (error) {
    notify(error.message);
  }
};

$("disableLock").onclick = async () => {
  if (
    !(await ask({
      title: "Отключить шифрование?",
      message: "Журнал будет храниться открытым в браузере этого устройства.",
      confirm: "Отключить",
    })) ||
    !state
  )
    return;
  await exclusive(async () => {
    await journal.disable(state);
    renderProfile();
    $("storageStatus").textContent = "Сохранено на устройстве";
    notify("Шифрование отключено.");
  });
};

$("resetAll").onclick = async () => {
  const answer = await ask({
    title: "Очистить дневник?",
    message:
      "Будут удалены профиль, настройки и весь прогресс. Для подтверждения введи УДАЛИТЬ.",
    input: { name: "Подтверждение", required: true, max: 20 },
    confirm: "Очистить",
  });
  if (!answer || !state) return;
  if (answer.value.trim() !== "УДАЛИТЬ")
    return notify("Журнал сохранён. Подтверждение не совпало.");
  await exclusive(async () => {
    const next = defaults();
    await journal.save(next);
    wipeScreen();
    showState(next);
    notify("Журнал очищен.");
  });
};

function renderRecovery(error) {
  diary.hidden = true;
  $("locked").hidden = true;
  $("recovery").hidden = false;
  $("recoveryError").textContent = error.message;
  $("storageStatus").textContent = "Хранилище недоступно";
  const hasRaw = Boolean(
    journal && (journal.raw !== null || journal.legacy !== null),
  );
  $("downloadRaw").hidden = !hasRaw;
  $("clearDamaged").hidden = !hasRaw;
}

async function boot() {
  try {
    journal ??= new JournalStorage(localStorage);
    const opened = journal.open();
    externalChange = false;
    if (opened.locked) {
      $("recovery").hidden = true;
      showLocked();
      return;
    }
    showState(opened.state);
    if (opened.migrated) {
      if (await save()) notify("Данные прежнего журнала перенесены.");
    } else if (journal.raw === null) {
      $("storageStatus").textContent = "Локальный дневник";
    }
  } catch (error) {
    renderRecovery(error);
  }
}

$("retryStorage").onclick = () => void boot();
$("backupLocked").onclick = () =>
  offerFile(
    "stronger-encrypted-recovery.json",
    JSON.stringify(journal.sealed ?? journal.envelope),
    "application/json",
    { immediate: true },
  );
$("resetLocked").onclick = async () => {
  const answer = await ask({
    title: "Начать с пустого журнала?",
    message:
      "Текущий зашифрованный журнал будет удалён. Для подтверждения введи УДАЛИТЬ.",
    input: { name: "Подтверждение", required: true, max: 20 },
    confirm: "Очистить",
  });
  if (!answer) return;
  if (answer.value.trim() !== "УДАЛИТЬ")
    return notify("Журнал сохранён. Подтверждение не совпало.");
  await exclusive(async () => {
    await journal.clearRecord();
    await boot();
  }, renderRecovery);
};
$("downloadRaw").onclick = () =>
  offerFile(
    "stronger-recovery.json",
    journal.raw ?? journal.legacy,
    "application/json",
    { immediate: true },
  );
$("clearDamaged").onclick = async () => {
  if (
    !(await ask({
      title: "Очистить повреждённую запись?",
      message: "Сначала скачай её. После удаления откроется пустой журнал.",
      confirm: "Очистить",
    }))
  )
    return;
  await exclusive(async () => {
    await journal.clearRecord();
    await boot();
  }, renderRecovery);
};

window.addEventListener("storage", (event) => {
  if (![storageKey, legacyKey, null].includes(event.key)) return;
  externalChange = true;
  if (state)
    storageError(
      new Error(
        "Журнал изменён в другой вкладке. Скачай текущую копию и открой страницу заново.",
      ),
    );
  if (!$("locked").hidden && !journal.sealed)
    $("unlockError").textContent =
      "Журнал изменён в другой вкладке. Открой страницу заново.";
});

profileForm.onsubmit = (event) => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(profileForm));
  const { start, ...fields } = data;
  if (start && !validDate(start))
    return notify("Проверь дату начала программы.");
  const initialWeights = Object.fromEntries(
    [...catalog.keys()].map((id) => {
      const input = profileForm.elements.namedItem("weight-" + id);
      return [id, input.value ? String(input.valueAsNumber) : ""];
    }),
  );
  const profile = Object.fromEntries(
    Object.keys(state.profile)
      .filter((key) => key !== "initialWeights")
      .map((key) => {
        if (key === "experienceMonths") {
          const input = profileForm.elements.namedItem(key);
          return [key, input.value ? String(input.valueAsNumber) : ""];
        }
        return [key, fields[key].trim()];
      }),
  );
  const nut = { ...state.nut };
  for (const key of ["age", "weight", "height", "activity"]) {
    if (profile[key] || state.onboarded) nut[key] = profile[key];
  }
  try {
    const next = normalize({
      ...state,
      start,
      profile: { ...profile, initialWeights },
      onboarded: true,
      nut,
      tab: "home",
    });
    state = next;
    paintTab();
    window.scrollTo(0, 0);
    void save().then((saved) => {
      if (saved) notify("Профиль сохранён.");
    });
  } catch (error) {
    notify(error.message);
  }
};

$("skipProfile").onclick = () => {
  state.onboarded = true;
  switchTab("home");
};
$("theme").onchange = (event) => {
  state.settings.theme = event.target.value;
  updateTheme();
  void save();
};
$("deload").onchange = (event) => {
  state.settings.deload = event.target.checked;
  for (const key of sessionKeys.slice(-3)) {
    if (!hasSessionData(state.sessions[key])) delete state.sessions[key];
  }
  void save();
};
$("autoRest").onchange = (event) => {
  state.settings.autoRest = event.target.checked;
  void save();
};
$("autoLock").onchange = (event) => {
  state.settings.autoLock = Number(event.target.value);
  void save();
  touch();
};

for (const [id, field] of Object.entries(nutritionFields))
  $(id).oninput = (event) => {
    const input = event.target;
    const value =
      input.type === "number" && input.value
        ? String(input.valueAsNumber)
        : input.value;
    state.nut[field] = input.validity.valid ? value : "";
    paintNutrition(state.nut);
    void save();
  };

$("importBtn").onclick = () => $("importFile").click();
$("importFile").onchange = async (event) => {
  const input = event.target;
  const file = input.files[0];
  input.value = "";
  if (!file || !state) return;
  const original = state;
  try {
    if (file.size > maxBackupBytes) throw new Error("Файл превышает 8 МБ.");
    const raw = JSON.parse((await file.text()).replace(/^\ufeff/, ""));
    let next;
    if ([encryptedBackupFormat, vaultFormat].includes(raw?.format)) {
      inspectEnvelope(raw, raw.format);
      const password = await askPassword("Пароль резервной копии");
      if (!password || state !== original) return;
      next = await readEncryptedBackup(raw, password);
    } else {
      next = readPlainBackup(raw);
    }
    if (
      state !== original ||
      !(await ask({
        title: "Восстановить резервную копию?",
        message: "Файл проверен. Он заменит текущий профиль и журнал целиком.",
        confirm: "Заменить журнал",
      })) ||
      state !== original
    )
      return;
    await exclusive(async () => {
      await journal.save(next);
      wipeScreen();
      lastActivity = Date.now();
      showState(next);
      notify("Резервная копия восстановлена.");
    });
  } catch (error) {
    if (state === original)
      notify(
        "Не удалось импортировать. " +
          (error instanceof SyntaxError
            ? "Файл не является корректным JSON."
            : error.message),
      );
  }
};

function markBackup() {
  if (state) {
    state.settings.lastBackup = localDate();
    void save();
  }
}

$("exportJson").onclick = async () => {
  if (
    !(await ask({
      title: "Скачать открытый JSON?",
      message:
        "Файл содержит личные данные и доступен любому, кто его получит.",
      confirm: "Подготовить файл",
    })) ||
    !state
  )
    return;
  offerFile(
    "stronger-backup-" + localDate() + ".json",
    plainBackup(state),
    "application/json",
    { container: $("backupPanel"), onSaved: markBackup },
  );
  $("downloadFile").focus();
};

$("exportEncrypted").onclick = async () => {
  try {
    const password = await askPassword("Пароль зашифрованной копии", true);
    if (!password || !state) return;
    const original = state;
    clearDownload();
    const data = await encryptedBackup(original, password);
    if (state !== original) return;
    offerFile(
      "stronger-encrypted-backup-" + localDate() + ".json",
      data,
      "application/json",
      { container: $("backupPanel"), onSaved: markBackup },
    );
    $("downloadFile").focus();
  } catch (error) {
    notify(error.message);
  }
};

function csvCell(value) {
  const text = String(value ?? "");
  const safe = /^[\s]*[=+\-@＝＋－＠]|^[\t\r\n]/u.test(text)
    ? "'" + text
    : text;
  return '"' + safe.replaceAll('"', '""') + '"';
}

async function exportCsv(profile) {
  if (
    !(await ask({
      title: "Скачать CSV подходов?",
      message: "Записанные веса и даты будут доступны в открытом файле.",
      confirm: "Подготовить CSV",
    })) ||
    !state
  )
    return;
  const rows = [
    [
      "Неделя",
      "Тренировка",
      "Дата",
      "Упражнение",
      "Подход",
      "Кг",
      "Повторы",
      "RIR",
      "Подход выполнен",
      "Занятие завершено",
    ],
  ];
  for (const key of sessionKeys) {
    const session = state.sessions[key];
    if (!session) continue;
    const [week, day] = key.split("-");
    for (const slot of session.order) {
      const exercise = exerciseFor(key, session, slot);
      session.exercises[slot].forEach((row, i) => {
        if (row.done || row.kg || row.reps || row.rir)
          rows.push([
            week,
            day,
            session.date || plannedDate(state.start, key),
            exercise.name,
            i + 1,
            row.kg,
            row.reps,
            row.rir,
            row.done ? "Да" : "Нет",
            session.complete ? "Да" : "Нет",
          ]);
      });
    }
  }
  offerFile(
    "stronger-sets-" + localDate() + ".csv",
    "\ufeff" + rows.map((row) => row.map(csvCell).join(";")).join("\r\n"),
    "text/csv;charset=utf-8",
    { container: profile ? $("backupPanel") : $("historyPanel") },
  );
  $("downloadFile").focus();
}
$("exportCsv").onclick = () => void exportCsv(false);
$("exportCsv2").onclick = () => void exportCsv(true);

$("measureForm").onsubmit = (event) => {
  event.preventDefault();
  if (state.measures.length >= 1000) return notify("Журнал замеров заполнен.");
  try {
    const form = event.target;
    const values = Object.fromEntries(new FormData(form));
    const measure = validateMeasure({ ...values, id: crypto.randomUUID() });
    if (
      !Object.keys(measureLabels).some((field) => measure[field] !== "") &&
      !measure.note.trim()
    ) {
      return notify("Добавь показатель или заметку.");
    }
    state.measures.push(measure);
    void save();
    form.reset();
    form.elements.date.value = localDate();
    renderMeasures(state);
  } catch (error) {
    notify(error.message);
  }
};

$("measureHistory").onclick = async (event) => {
  const id = event.target.closest("[data-delete-measure]")?.dataset
    .deleteMeasure;
  if (
    !id ||
    !(await ask({ title: "Удалить замер?", confirm: "Удалить" })) ||
    !state
  )
    return;
  state.measures = state.measures.filter((measure) => measure.id !== id);
  void save();
  renderMeasures(state);
};

for (const [id, field] of [
  ["chartExercise", "chart"],
  ["chartMetric", "metric"],
  ["chartPeriod", "period"],
  ["measureMetric", "measureMetric"],
])
  $(id).onchange = (event) => {
    state[field] = event.target.value;
    void save();
    renderProgress(state);
  };
for (const id of ["history", "exerciseHistory", "progressCalendar"])
  $(id).onclick = (event) => {
    const key = event.target.closest("[data-open]")?.dataset.open;
    if (key) select(key, true);
  };

$("openBackup").onclick = () => {
  switchTab("settings", false);
  $("backupPanel").scrollIntoView();
  $("exportEncrypted").focus({ preventScroll: true });
};
$("homeStart").onclick = () => training.begin();
for (const button of document.querySelectorAll("[data-tab]"))
  button.onclick = () => switchTab(button.dataset.tab);

void boot();
