export const plans = {
  A: {
    focus: "Квадрицепсы · плечи · спина · пресс",
    list: [
      [
        "squat",
        "Приседания со штангой",
        3,
        "10–12",
        "20–25 кг",
        150,
        "Контролируй глубину, стопы устойчивы, колени по направлению носков.",
      ],
      [
        "lat",
        "Тяга верхнего блока к груди",
        3,
        "10–12",
        "15–25 кг",
        120,
        "Тяни локти вниз, без раскачивания корпуса.",
      ],
      [
        "press",
        "Жим гантелей сидя",
        3,
        "8–12",
        "4–6 кг",
        120,
        "Не переразгибай поясницу; движение плавное.",
      ],
      [
        "curlleg",
        "Сгибание ног в тренажёре",
        3,
        "12–15",
        "10–20 кг",
        90,
        "Настрой валик, контролируй возврат.",
      ],
      [
        "bench",
        "Жим гантелей лёжа",
        2,
        "10–12",
        "4–6 кг",
        120,
        "Лопатки устойчивы, стопы на полу.",
      ],
      [
        "lateral",
        "Разведение гантелей в стороны",
        3,
        "12–15",
        "3–4 кг",
        90,
        "Без рывков, не пожимай плечами.",
      ],
      [
        "crunch",
        "Скручивания на верхнем блоке",
        3,
        "12–15",
        "5–15 кг",
        90,
        "Сгибай корпус, не тяни руками.",
      ],
    ],
  },
  B: {
    focus: "Ягодицы · задняя поверхность бедра · грудь · руки",
    list: [
      [
        "rdl",
        "Румынская тяга со штангой",
        3,
        "10–12",
        "15–20 кг",
        150,
        "Таз назад, спина нейтральна, колени мягкие.",
      ],
      [
        "pushup",
        "Отжимания от пола / опоры",
        3,
        "6–10",
        "От опоры / с колен",
        120,
        "Тело прямое; постепенно снижай высоту опоры.",
      ],
      [
        "row",
        "Горизонтальная тяга блока",
        3,
        "10–12",
        "15–25 кг",
        120,
        "Тяни локти назад, не раскачивайся.",
      ],
      [
        "hip",
        "Ягодичный мост со штангой",
        3,
        "10–12",
        "20–30 кг",
        150,
        "Подкручивай таз, без переразгибания поясницы.",
      ],
      [
        "rear",
        "Обратные разведения в тренажёре",
        3,
        "12–15",
        "5–15 кг",
        90,
        "Веди движение плечом, без рывков.",
      ],
      [
        "biceps",
        "Сгибание рук на бицепс",
        2,
        "10–12",
        "4–5 кг",
        90,
        "Локти стабильны, не раскачивай корпус.",
      ],
      [
        "triceps",
        "Разгибание рук на верхнем блоке",
        2,
        "10–15",
        "5–10 кг",
        90,
        "Локти прижаты, плечи неподвижны.",
      ],
      [
        "reverse",
        "Обратные скручивания",
        3,
        "12–15",
        "Свой вес",
        75,
        "Подкручивай таз, не раскачивай ноги.",
      ],
    ],
  },
  C: {
    focus: "Спина · плечи · руки · квадрицепсы",
    list: [
      [
        "legpress",
        "Жим ногами в тренажёре",
        3,
        "10–12",
        "Подобрать по RIR",
        150,
        "Не отрывай таз от спинки; не блокируй колени.",
      ],
      [
        "barrow",
        "Тяга штанги в наклоне",
        3,
        "10–12",
        "Гриф + 10 кг",
        120,
        "Уточни массу грифа; корпус стабилен.",
      ],
      [
        "bulgarian",
        "Болгарские выпады",
        3,
        "10 / ногу",
        "Свой вес / 3–4 кг",
        120,
        "Начни без веса; держись за опору при необходимости.",
      ],
      [
        "incline",
        "Жим гантелей на наклонной скамье",
        2,
        "10–12",
        "4–6 кг",
        120,
        "Контролируй опускание гантелей.",
      ],
      [
        "lateral",
        "Разведение гантелей в стороны",
        3,
        "12–20",
        "3–4 кг",
        90,
        "Без инерции; контролируй опускание.",
      ],
      [
        "hammer",
        "Сгибания рук «молот»",
        2,
        "10–12",
        "4–5 кг",
        90,
        "Нейтральный хват, локти стабильны.",
      ],
      [
        "overhead",
        "Разгибание рук из-за головы на блоке",
        2,
        "12–15",
        "5–10 кг",
        90,
        "Без боли в плечах, сохраняй контроль.",
      ],
      [
        "knees",
        "Подъём коленей в упоре",
        3,
        "10–15",
        "Свой вес",
        90,
        "Подкручивай таз, не раскачивайся.",
      ],
    ],
  },
};
export const days = ["A", "B", "C"],
  labels = ["Пн", "Ср", "Пт"],
  checks = [
    "Записать рабочие веса и повторения",
    "Оценить запас повторений RIR",
    "Обеспечить достаточное питание",
    "Спать 7–9 часов",
    "Оставлять дни восстановления",
    "Отслеживать самочувствие",
  ];

export const muscles = {
  squat: "Квадрицепсы, ягодицы",
  lat: "Широчайшие мышцы спины, бицепсы",
  press: "Передние и средние дельты, трицепсы",
  curlleg: "Задняя поверхность бедра",
  bench: "Грудные мышцы, трицепсы",
  lateral: "Средние дельты",
  crunch: "Прямая мышца живота",
  rdl: "Задняя поверхность бедра, ягодицы",
  pushup: "Грудные мышцы, трицепсы",
  row: "Широчайшие и средняя часть спины",
  hip: "Ягодицы",
  rear: "Задние дельты, верх спины",
  biceps: "Бицепсы",
  triceps: "Трицепсы",
  reverse: "Прямая мышца живота",
  legpress: "Квадрицепсы, ягодицы",
  barrow: "Широчайшие и средняя часть спины",
  bulgarian: "Квадрицепсы, ягодицы",
  incline: "Грудные мышцы, передние дельты, трицепсы",
  hammer: "Сгибатели локтя",
  overhead: "Трицепсы",
  knees: "Мышцы живота и сгибатели бедра",
};

export const catalog = new Map(
  days.flatMap((day) =>
    plans[day].list.map((exercise) => [exercise[0], exercise]),
  ),
);
export const sessionKeys = Array.from({ length: 12 }, (_, i) =>
  days.map((day) => i + 1 + "-" + day),
).flat();

export function localDate(date = new Date()) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part) => String(part).padStart(2, "0"))
    .join("-");
}

export function dateText(value) {
  return value
    ? new Date(value + "T12:00:00").toLocaleDateString("ru-RU", {
        day: "numeric",
        month: "short",
      })
    : "Без даты";
}

export function plannedDate(start, key) {
  if (!start) return "";
  const [week, day] = key.split("-");
  const date = new Date(start + "T12:00:00");
  date.setDate(date.getDate() + (Number(week) - 1) * 7 + days.indexOf(day) * 2);
  return localDate(date);
}

export const setLimit = 12;
export const blankSet = () => ({ kg: "", reps: "", rir: "", done: false });
export const hasSetData = (set) =>
  Boolean(set.done || set.kg !== "" || set.reps !== "" || set.rir !== "");

export function newSession(key, deload) {
  const [week, day] = key.split("-");
  const exercises = Object.fromEntries(
    plans[day].list.map(([id, , sets]) => {
      const count =
        Number(week) <= 3 ? 2 : Number(week) === 12 && deload ? sets - 1 : sets;
      return [id, Array.from({ length: count }, blankSet)];
    }),
  );
  return {
    date: "",
    feeling: "",
    minutes: "",
    notes: "",
    complete: false,
    started: false,
    exercises,
    order: Object.keys(exercises),
    options: {},
  };
}

export function phase(week, deload) {
  if (week <= 2) return ["Адаптация", "2 подхода · RIR 3–4", "3–4"];
  if (week <= 4)
    return ["Освоение рабочих весов", "2–3 подхода · RIR 2–3", "2–3"];
  if (week <= 8) return ["Гипертрофия", "Полный объём · RIR 2", "2"];
  if (week <= 11)
    return ["Прогрессивная перегрузка", "Полный объём · RIR 1–2", "1–2"];
  return deload
    ? ["Разгрузка и оценка", "Уменьшенный объём · RIR 3–4", "3–4"]
    : ["Оценка результатов", "Полный объём · RIR 2–3", "2–3"];
}

export function counts(session) {
  if (!session) return [0, 0];
  const rows = session.order
    .filter((id) => !session.options[id]?.skip)
    .flatMap((id) => session.exercises[id]);
  return [rows.filter((row) => row.done).length, rows.length];
}

export function hasSessionData(session) {
  return Boolean(
    session &&
    (session.started ||
      session.complete ||
      session.date ||
      session.feeling ||
      session.minutes ||
      session.notes ||
      Object.keys(session.options).length ||
      Object.values(session.exercises).flat().some(hasSetData)),
  );
}

export function exerciseFor(key, session, slot) {
  const option = session.options[slot];
  const day = key.split("-")[1];
  const [, name, , reps, weight, rest, tip] = option?.replacement
    ? catalog.get(option.replacement)
    : plans[day].list.find(([id]) => id === slot);
  return {
    id: option?.custom
      ? "custom:" + option.custom
      : option?.replacement || slot,
    name: option?.custom || name,
    reps: option?.reps || reps,
    weight: option?.custom ? "Подобрать по RIR" : weight,
    rest: option?.rest || rest,
    tip: option?.custom
      ? "Используй знакомую технику и комфортную амплитуду."
      : tip,
    muscles: option?.custom ? "" : muscles[option?.replacement || slot],
  };
}

export function previousSets(state, key, exercise) {
  for (const previous of sessionKeys
    .slice(0, sessionKeys.indexOf(key))
    .reverse()) {
    const session = state.sessions[previous];
    if (!session) continue;
    const rows = session.order
      .filter((slot) => exerciseFor(previous, session, slot).id === exercise)
      .flatMap((slot) => session.exercises[slot])
      .filter((row) => row.done && (row.kg !== "" || row.reps !== ""));
    if (rows.length) return { rows, key: previous };
  }
  return null;
}

export function currentWeek(start, today = localDate()) {
  if (!start) return 1;
  const elapsed = (Date.parse(today) - Date.parse(start)) / 86400000;
  return Math.min(12, Math.max(1, Math.floor(elapsed / 7) + 1));
}
