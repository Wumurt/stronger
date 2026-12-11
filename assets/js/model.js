import {
  catalog,
  checks,
  days,
  hasSessionData,
  newSession,
  sessionKeys,
  setLimit,
} from "./workouts.js";

export const schemaVersion = 3;
export const programId = "full-body-12";
export const measureLabels = {
  weight: "Вес, кг",
  waist: "Талия, см",
  shoulders: "Плечи, см",
  arm: "Бицепс, см",
  hips: "Ягодицы, см",
  thigh: "Бедро, см",
  sleep: "Сон, ч",
};
export const views = ["home", "training", "progress", "nutrition", "settings"];
export const activityLevels = ["1.35", "1.45", "1.55", "1.65"];
export const lockPeriods = [0, 1, 5, 15, 30];
export const feelings = [
  "",
  "Отлично",
  "Хорошо",
  "Обычно",
  "Усталость",
  "Плохое",
];
export const maxBackupBytes = 8 * 1024 * 1024;

const emptyNutrition = () => ({
  age: "",
  height: "",
  weight: "",
  activity: "1.35",
  formula: "female",
});
export function defaults() {
  return {
    version: schemaVersion,
    program: programId,
    profile: {
      name: "",
      age: "",
      height: "",
      weight: "",
      experienceMonths: "",
      experience: "",
      activity: "1.35",
      restrictions: "",
      notes: "",
      initialWeights: {},
    },
    onboarded: false,
    start: "",
    week: 1,
    day: "A",
    tab: "home",
    active: "",
    settings: {
      theme: "system",
      deload: false,
      autoRest: false,
      autoLock: 5,
      lastBackup: "",
    },
    timer: { base: 90, remaining: 90, deadline: 0 },
    sessions: {},
    checks: {},
    measures: [],
    nut: emptyNutrition(),
    chart: "squat",
    metric: "weight",
    period: "all",
    measureMetric: "weight",
  };
}

function requireValid(condition) {
  if (!condition)
    throw new Error("В файле есть данные неподдерживаемого формата.");
}

const isRecord = (value) =>
  !!value && typeof value === "object" && !Array.isArray(value);
function object(value) {
  requireValid(isRecord(value));
  return value;
}

function text(value, max) {
  if (value === undefined) return "";
  requireValid(typeof value === "string" && value.length <= max);
  return value;
}

function bool(value, fallback = false) {
  if (value === undefined) return fallback;
  requireValid(typeof value === "boolean");
  return value;
}

function choice(value, options, fallback) {
  if (value === undefined) return fallback;
  requireValid(options.includes(value));
  return value;
}

export function validDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    return false;
  const epoch = Date.parse(value);
  return (
    Number.isFinite(epoch) &&
    new Date(epoch).toISOString().slice(0, 10) === value
  );
}

function date(value) {
  if (!value && (value === undefined || value === "")) return "";
  requireValid(validDate(value));
  return value;
}

export function numberField(value, min, max, integer = false) {
  if (value === undefined || value === "") return "";
  const normalized = String(value).trim().replace(",", ".");
  requireValid(
    (typeof value === "string" || typeof value === "number") &&
      normalized.length <= 20 &&
      /^-?(?:\d+(?:\.\d*)?|\.\d+)$/.test(normalized),
  );
  const number = Number(normalized);
  requireValid(
    number >= min && number <= max && (!integer || Number.isInteger(number)),
  );
  return normalized;
}

function personalNumbers(raw) {
  return {
    age: numberField(raw.age, 18, 100, true),
    height: numberField(raw.height, 100, 230),
    weight: numberField(raw.weight, 30, 250),
    activity: choice(String(raw.activity ?? "1.35"), activityLevels, "1.35"),
  };
}

function readLegacyMonths(experience) {
  const match = experience
    .trim()
    .match(/^(\d+)\s*(мес\.?|месяц(?:а|ев)?|год(?:а)?|лет)$/iu);
  if (!match) return "";
  const months = Number(match[1]) * (/^(?:год|лет)/iu.test(match[2]) ? 12 : 1);
  return months <= 1200 ? String(months) : "";
}

function profile(raw, version) {
  object(raw);
  const initialWeights = {};
  for (const [id, weight] of Object.entries(object(raw.initialWeights ?? {}))) {
    requireValid(catalog.has(id));
    initialWeights[id] = numberField(weight, 0, 500);
  }
  const experience = text(raw.experience, 140);
  return {
    ...personalNumbers(raw),
    name: text(raw.name, 80),
    experienceMonths:
      version === 2
        ? readLegacyMonths(experience)
        : numberField(raw.experienceMonths, 0, 1200, true),
    experience,
    notes: text(raw.notes, 2000),
    restrictions: text(raw.restrictions, 2000),
    initialWeights,
  };
}

function option(raw, slot) {
  object(raw);
  const replacement = text(raw.replacement, 40);
  const custom = text(raw.custom, 100).trim();
  requireValid(
    (!replacement || (catalog.has(replacement) && replacement !== slot)) &&
      !(replacement && custom),
  );
  return {
    replacement,
    custom,
    skip: bool(raw.skip),
    note: text(raw.note, 2000),
    reps: text(raw.reps, 24),
    rest: Number(numberField(raw.rest || "", 15, 600, true)),
  };
}

function set(raw) {
  object(raw);
  return {
    kg: numberField(raw.kg, 0, 500),
    reps: numberField(raw.reps, 0, 200, true),
    rir: numberField(raw.rir, 0, 10, true),
    done: bool(raw.done),
  };
}

function session(raw, key, deload, legacy) {
  object(raw);
  const result = newSession(key, deload);
  const slots = result.order;
  for (const [id, rows] of Object.entries(object(raw.exercises))) {
    requireValid(
      slots.includes(id) &&
        Array.isArray(rows) &&
        rows.length > 0 &&
        rows.length <= setLimit,
    );
    result.exercises[id] = rows.map(set);
  }
  if (!legacy) {
    requireValid(
      Array.isArray(raw.order) &&
        raw.order.length === slots.length &&
        slots.every((id) => raw.order.includes(id)),
    );
    result.order = raw.order.slice();
    for (const [id, rawOption] of Object.entries(object(raw.options))) {
      requireValid(slots.includes(id));
      result.options[id] = option(rawOption, id);
    }
  }
  Object.assign(result, {
    date: date(raw.date),
    feeling: choice(raw.feeling, feelings, ""),
    minutes: numberField(raw.minutes, 0, 300, true),
    notes: text(raw.notes, 20000),
    complete: bool(raw.complete),
    started: bool(raw.started),
  });
  if (legacy) result.started = hasSessionData(result);
  return result;
}

export function validateMeasure(raw) {
  object(raw);
  requireValid(validDate(raw.date));
  const id = text(raw.id, 80);
  const note = text(raw.note, 20000);
  const values = Object.keys(measureLabels).map((field) => [
    field,
    numberField(
      raw[field],
      field === "sleep" ? 0 : 1,
      field === "sleep" ? 24 : ["arm", "thigh"].includes(field) ? 200 : 300,
    ),
  ]);
  return { id, date: raw.date, ...Object.fromEntries(values), note };
}

function uniqueMeasures(raw, legacy) {
  requireValid(Array.isArray(raw) && raw.length <= 1000);
  const ids = new Map();
  const values = new Set();
  for (const [index, item] of raw.entries()) {
    const measure = validateMeasure(item);
    const { id, ...fields } = measure;
    const value = JSON.stringify(fields);
    if (values.has(value)) continue;
    const uniqueId = legacy && (!id || ids.has(id)) ? "legacy-" + index : id;
    requireValid(uniqueId && !ids.has(uniqueId));
    ids.set(uniqueId, { ...measure, id: uniqueId });
    values.add(value);
  }
  return [...ids.values()];
}

export function normalize(raw) {
  object(raw);
  if (![1, 2, schemaVersion].includes(raw.version)) {
    throw new Error("Эта версия резервной копии не поддерживается.");
  }
  const legacy = raw.version === 1;
  const next = defaults();
  if (!legacy) {
    requireValid(raw.program === programId);
    next.profile = profile(raw.profile, raw.version);
    next.onboarded = bool(raw.onboarded);
    const settings = object(raw.settings);
    next.settings = {
      theme: choice(settings.theme, ["system", "light", "dark"], "system"),
      deload: bool(settings.deload),
      autoRest: bool(settings.autoRest),
      autoLock: choice(settings.autoLock, lockPeriods, 5),
      lastBackup: date(settings.lastBackup),
    };
    const timer = object(raw.timer);
    const base = Number(numberField(timer.base, 15, 600, true));
    const remaining = Number(numberField(timer.remaining, 0, base, true));
    const deadline = Number(
      numberField(timer.deadline, 0, Number.MAX_SAFE_INTEGER, true),
    );
    requireValid(base);
    next.timer = { base, remaining, deadline };
    next.metric = choice(raw.metric, ["weight", "reps", "volume"], "weight");
    next.period = choice(raw.period, ["all", "4", "8"], "all");
    next.measureMetric = choice(
      raw.measureMetric,
      Object.keys(measureLabels),
      "weight",
    );
  } else {
    next.settings.deload = bool(raw.deload);
  }
  next.start = date(raw.start);
  next.week = Number(numberField(raw.week ?? 1, 1, 12, true));
  next.day = choice(raw.day, days, "A");
  next.tab =
    legacy && raw.tab === "guide" ? "home" : choice(raw.tab, views, "home");
  const nut = object(raw.nut ?? {});
  next.nut = {
    ...personalNumbers(nut),
    formula: choice(nut.formula, ["female", "male"], "female"),
  };
  next.chart = text(raw.chart, 107) || "squat";
  requireValid(catalog.has(next.chart) || next.chart.startsWith("custom:"));
  for (const [key, value] of Object.entries(object(raw.sessions))) {
    requireValid(sessionKeys.includes(key));
    next.sessions[key] = session(value, key, next.settings.deload, legacy);
  }
  for (const [week, values] of Object.entries(object(raw.checks ?? {}))) {
    requireValid(
      /^(?:[1-9]|1[0-2])$/.test(week) &&
        Array.isArray(values) &&
        values.length <= checks.length,
    );
    next.checks[week] = checks.map((_, index) => bool(values[index]));
  }
  next.measures = uniqueMeasures(raw.measures, legacy);
  const selected = next.week + "-" + next.day;
  const migratedActive =
    legacy &&
    next.sessions[selected]?.started &&
    !next.sessions[selected].complete
      ? selected
      : "";
  next.active = choice(raw.active, ["", ...sessionKeys], migratedActive);
  requireValid(
    !next.active ||
      (next.sessions[next.active] && !next.sessions[next.active].complete),
  );
  return next;
}
