import { $, escapeHTML as esc } from "./ui.js";
import { measureLabels } from "./model.js";
import {
  catalog,
  counts,
  dateText,
  exerciseFor,
  hasSessionData,
  plannedDate,
  sessionKeys,
} from "./workouts.js";

const metrics = {
  weight: ["Максимальный рабочий вес", "кг"],
  reps: ["Повторения за занятие", "повт."],
  volume: ["Тренировочный объём", "кг × повт."],
};

function drawChart(target, points, title, unit, extent) {
  if (!points.length) {
    $(target).innerHTML = '<p class="empty">Пока нет записей для графика.</p>';
    return;
  }
  const low = Math.min(...points.map(({ y }) => y));
  const high = Math.max(...points.map(({ y }) => y));
  const margin = (high - low || Math.max(1, high / 10)) * 0.2;
  const min = Math.max(0, low - margin);
  const max = high + margin;
  const [left, right] = extent;
  const x = (n) => 57 + ((n - left) / (right - left || 1)) * 292;
  const y = (n) => 25 + ((max - n) / (max - min)) * 124;
  const grid = Array.from({ length: 5 }, (_, i) => min + ((max - min) * i) / 4);
  const labelPoints = [points[0], points.at(-1)];
  const labels = labelPoints
    .map((point, index) => {
      if (index && point === points[0]) return "";
      return `<text x="${index ? 349 : 57}" y="174" text-anchor="${index ? "end" : "start"}">${esc(point.label)}</text>`;
    })
    .join("");
  $(target).innerHTML = `<figure class="chart-frame">
    <svg class="chart" viewBox="0 0 360 184" role="img" aria-label="${esc(title)}, ${esc(unit)}">
      <text x="5" y="13">${esc(unit)}</text>
      ${grid
        .map(
          (
            n,
          ) => `<line class="chart-grid" x1="57" x2="349" y1="${y(n)}" y2="${y(n)}"/>
        <text x="51" y="${y(n) + 4}" text-anchor="end">${Math.round(n * 10) / 10}</text>`,
        )
        .join("")}
      <polyline class="chart-line" points="${points.map((point) => x(point.x) + "," + y(point.y)).join(" ")}"/>
      ${points
        .map(
          (
            point,
          ) => `<circle class="chart-dot" cx="${x(point.x)}" cy="${y(point.y)}" r="3.5">
        <title>${esc(point.label)}, ${point.y} ${esc(unit)}</title></circle>`,
        )
        .join("")}
      ${labels}
    </svg>
    <figcaption class="muted">Первая запись ${points[0].y} · Последняя ${points.at(-1).y} · Максимум ${high} ${esc(unit)}</figcaption>
  </figure>`;
}

function metricValue(rows, metric) {
  const relevant = rows.filter(
    (row) =>
      row.done &&
      (metric === "weight" || row.reps !== "") &&
      (metric === "reps" || row.kg !== ""),
  );
  if (!relevant.length) return null;
  if (metric === "weight")
    return Math.max(...relevant.map((row) => Number(row.kg)));
  const total = relevant.reduce(
    (sum, row) =>
      sum + Number(row.reps) * (metric === "volume" ? Number(row.kg) : 1),
    0,
  );
  return Math.round(total * 100) / 100;
}

export function renderProgress(state) {
  $("pSessions").textContent = Object.values(state.sessions).filter(
    (session) => session.complete,
  ).length;
  $("pSets").textContent = Object.values(state.sessions).reduce(
    (sum, session) => sum + counts(session)[0],
    0,
  );
  $("pWeeks").textContent = sessionKeys.filter(
    (key, index) =>
      index % 3 === 0 &&
      sessionKeys
        .slice(index, index + 3)
        .every((item) => state.sessions[item]?.complete),
  ).length;

  const exercises = new Map(
    [...catalog].map(([id, exercise]) => [id, exercise[1]]),
  );
  for (const [key, session] of Object.entries(state.sessions)) {
    for (const slot of session.order) {
      const exercise = exerciseFor(key, session, slot);
      exercises.set(exercise.id, exercise.name);
    }
  }
  $("chartExercise").replaceChildren(
    ...Array.from(exercises, ([id, name]) => new Option(name, id)),
  );
  $("chartExercise").value = exercises.has(state.chart) ? state.chart : "squat";
  $("chartMetric").value = state.metric;
  $("chartPeriod").value = state.period;
  $("measureMetric").value = state.measureMetric;
  const last = state.period === "all" ? 36 : state.week * 3;
  const first =
    state.period === "all" ? 0 : Math.max(0, last - Number(state.period) * 3);
  const points = [];
  const exerciseHistory = [];
  for (let index = first; index < last; index++) {
    const key = sessionKeys[index];
    const session = state.sessions[key];
    if (!session) continue;
    const rows = session.order
      .filter(
        (slot) =>
          exerciseFor(key, session, slot).id === $("chartExercise").value,
      )
      .flatMap((slot) => session.exercises[slot])
      .filter((row) => row.done);
    if (!rows.length) continue;
    const value = metricValue(rows, state.metric);
    const [week, day] = key.split("-");
    const label = "Нед. " + week + " · " + day;
    if (value !== null) points.push({ x: index, y: value, label });
    exerciseHistory.push(`<div class="history-item"><div><strong>${label}</strong>
      <p class="muted">${rows
        .map(
          (row) =>
            esc(row.kg || "Св. вес") +
            " × " +
            esc(row.reps || "—") +
            (row.rir !== "" ? " · RIR " + esc(row.rir) : ""),
        )
        .join("<br>")}</p></div>
      <button class="mini" data-open="${key}">Открыть</button></div>`);
  }
  drawChart("strengthChart", points, ...metrics[state.metric], [
    first,
    last - 1,
  ]);
  $("strengthStats").textContent =
    state.metric === "volume"
      ? "Объём учитывает подходы с записанным весом и повторениями."
      : "";
  $("exerciseHistory").innerHTML =
    exerciseHistory.reverse().join("") ||
    '<p class="empty">Нет подходов за выбранный период.</p>';

  $("progressCalendar").innerHTML = Array.from({ length: 12 }, (_, i) => {
    const keys = sessionKeys.slice(i * 3, i * 3 + 3);
    return `<div class="cycle-week"><span>Нед. ${i + 1}</span>${keys
      .map((key) => {
        const session = state.sessions[key];
        const day = key.at(-1);
        const status = session?.complete
          ? "Завершено"
          : hasSessionData(session)
            ? "Начато"
            : "Запланировано";
        const date = session?.date || plannedDate(state.start, key);
        return `<button class="mini ${session?.complete ? "completed" : ""}" data-open="${key}"
        aria-label="Неделя ${i + 1}, Full Body ${day}, ${status}, ${esc(dateText(date))}">${day}${session?.complete ? " ✓" : ""}
        ${date ? "<small>" + esc(dateText(date)) + "</small>" : ""}</button>`;
      })
      .join("")}</div>`;
  }).join("");

  $("history").innerHTML =
    sessionKeys
      .slice()
      .reverse()
      .filter((key) => hasSessionData(state.sessions[key]))
      .map((key) => {
        const session = state.sessions[key];
        const [week, day] = key.split("-");
        const [done, total] = counts(session);
        return `<div class="history-item"><div><strong>Неделя ${week} · Full Body ${day}</strong>
      <p class="muted">${esc(dateText(session.date || plannedDate(state.start, key)))} · ${done}/${total} подходов
      · ${session.complete ? "завершено" : "в процессе"}${session.feeling ? " · " + esc(session.feeling) : ""}
      ${session.minutes ? " · " + esc(session.minutes) + " мин" : ""}</p></div>
      <button class="mini" data-open="${key}">Открыть</button></div>`;
      })
      .join("") || '<p class="empty">Записей пока нет.</p>';

  renderMeasures(state);
}

export function renderMeasures(state) {
  const measures = [...state.measures].sort((a, b) =>
    a.date.localeCompare(b.date),
  );
  const points = measures
    .filter((item) => item[state.measureMetric] !== "")
    .map((item) => ({
      x: Date.parse(item.date),
      y: Number(item[state.measureMetric]),
      label: dateText(item.date),
    }));
  const [name, unit] = measureLabels[state.measureMetric].split(", ");
  drawChart("measureChart", points, name, unit, [
    points[0]?.x,
    points.at(-1)?.x,
  ]);
  $("measureHistory").innerHTML =
    measures
      .reverse()
      .map(
        (item) =>
          `<div class="history-item"><div><strong>${esc(item.date)}</strong><p class="muted">
      ${Object.entries(measureLabels)
        .filter(([field]) => item[field] !== "")
        .map(([field, label]) => label + " · " + esc(item[field]))
        .join("<br>")}</p>
      ${item.note ? '<p class="muted note">' + esc(item.note) + "</p>" : ""}
      </div><button class="mini danger" data-delete-measure="${esc(item.id)}" aria-label="Удалить замер">×</button></div>`,
      )
      .join("") || '<p class="empty">Замеры пока не добавлены.</p>';
}
