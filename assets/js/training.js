import { $, ask, escapeHTML as esc, notify } from "./ui.js";
import {
  blankSet,
  catalog,
  checks,
  counts,
  dateText,
  days,
  exerciseFor,
  hasSessionData,
  hasSetData,
  localDate,
  newSession,
  phase,
  plannedDate,
  previousSets,
  sessionKeys,
  setLimit,
} from "./workouts.js";
import { numberField } from "./model.js";
import { secondsLeft, startRest } from "./timer.js";

const numberColumns = [
  ["kg", "кг", "decimal", 500, "0.01"],
  ["reps", "повторы", "numeric", 200, "1"],
  ["rir", "RIR", "numeric", 10, "1"],
];
const dayLabels = ["День A", "День B", "День C"];

function renderSets(slot, exercise, rows) {
  return `<div class="set-grid headings" aria-hidden="true"><span>№</span><span>кг</span>
    <span>повт.</span><span>RIR</span><span>готово</span></div>
    ${rows
      .map(
        (row, i) => `<div class="set-grid ${row.done ? "done" : ""}">
      <span class="set-label">${i + 1}</span>
      ${numberColumns
        .map(
          ([
            field,
            label,
            mode,
            max,
            step,
          ]) => `<input type="number" inputmode="${mode}"
        min="0" max="${max}" step="${step}" data-field="${field}" data-index="${i}"
        aria-label="${esc(exercise.name)}, подход ${i + 1}, ${label}" value="${esc(row[field])}" placeholder="—">`,
        )
        .join("")}
      <label class="set-check"><input type="checkbox" data-field="done" data-index="${i}"
        aria-label="${esc(exercise.name)}, подход ${i + 1} выполнен" ${row.done ? "checked" : ""}></label>
    </div>`,
      )
      .join("")}`;
}

export function bindTraining({ getState, save, select, updateHome }) {
  let timerHandle;
  const currentKey = () => {
    const { week, day } = getState();
    return week + "-" + day;
  };

  function nextKey() {
    const state = getState();
    return (
      state.active || sessionKeys.find((key) => !state.sessions[key]?.complete)
    );
  }

  function editSession() {
    const state = getState();
    const key = currentKey();
    const session = (state.sessions[key] ??= newSession(
      key,
      state.settings.deload,
    ));
    if (!session.complete) {
      session.started = true;
      state.active = key;
    }
    return session;
  }

  function renderCalendar() {
    const { day, week, sessions, start, settings } = getState();
    const focus = document.activeElement?.dataset;
    $("weeks").innerHTML = Array.from({ length: 12 }, (_, i) => {
      const completed = days.filter(
        (letter) => sessions[i + 1 + "-" + letter]?.complete,
      ).length;
      return `<button class="week-btn ${i + 1 === week ? "active" : ""} ${completed === 3 ? "complete" : ""}"
        data-week="${i + 1}" aria-pressed="${i + 1 === week}">${i + 1} нед.<small>${completed}/3 ${completed === 3 ? "✓" : ""}</small></button>`;
    }).join("");
    const [stage, detail] = phase(week, settings.deload);
    $("phase").textContent = stage + " · " + detail;
    $("days").innerHTML = days
      .map((letter, i) => {
        const key = week + "-" + letter;
        const session = sessions[key];
        const [done, total] = counts(session);
        const date = session?.date || plannedDate(start, key);
        const status = session?.complete
          ? "✓ Завершено"
          : hasSessionData(session)
            ? done + "/" + total + " подходов"
            : "Не начато";
        return `<button class="day-btn ${letter === day ? "active" : ""} ${session?.complete ? "complete" : ""}"
        data-day="${letter}" aria-pressed="${letter === day}">
        <small>${date ? esc(dateText(date)) : dayLabels[i]}</small>
        <strong>Full Body ${letter}</strong><span class="daystate">${status}</span></button>`;
      })
      .join("");
    if (focus?.week)
      $("weeks")
        .querySelector('[data-week="' + focus.week + '"]')
        ?.focus({ preventScroll: true });
    if (focus?.day)
      $("days")
        .querySelector('[data-day="' + focus.day + '"]')
        ?.focus({ preventScroll: true });
  }

  function renderWorkout() {
    const state = getState();
    const key = currentKey();
    const session =
      state.sessions[key] ?? newSession(key, state.settings.deload);
    const open = new Set(
      [...$("exerciseList").querySelectorAll("details[open]")].map(
        (item) => item.closest("[data-ex]").dataset.ex,
      ),
    );
    const selected = document.activeElement?.closest("[data-ex]");
    const selectedAction = document.activeElement?.dataset.action;
    $("workLabel").textContent = "Неделя " + state.week;
    $("workTitle").textContent = "Full Body " + state.day;
    $("workSub").textContent = session.order
      .map((slot) => exerciseFor(key, session, slot).muscles)
      .filter(Boolean)
      .flatMap((value) => value.split(", "))
      .filter((value, i, all) => all.indexOf(value) === i)
      .join(" · ");
    $("rirTarget").textContent = phase(state.week, state.settings.deload)[2];
    $("sessionDate").value = session.date || plannedDate(state.start, key);
    $("sessionFeeling").value = session.feeling;
    $("sessionMinutes").value = session.minutes;
    $("sessionNotes").value = session.notes;
    $("exerciseList").innerHTML = session.order
      .map((slot, i) => {
        const exercise = exerciseFor(key, session, slot);
        const rows = session.exercises[slot];
        const options = session.options[slot];
        const previous = previousSets(state, key, exercise.id);
        const initial = state.profile.initialWeights[exercise.id];
        const starting = initial ? initial + " кг" : exercise.weight;
        const last = previous
          ? previous.rows
              .map(
                (row) =>
                  esc(row.kg || "Св. вес") + " × " + esc(row.reps || "—"),
              )
              .join(" / ")
          : "Нет записанных подходов";
        return `<article class="exercise" data-ex="${slot}"><div class="ex-top">
        <div class="ex-title"><h3>${esc(exercise.name)}</h3>
        <p class="muted">${rows.length} × ${esc(exercise.reps)} · старт ${esc(starting)} · отдых ${exercise.rest} с</p></div>
        <span class="ex-complete" id="ex-${slot}"></span></div>
        <p class="muted">${esc(exercise.tip)}</p>
        ${exercise.muscles ? '<p class="muted">' + esc(exercise.muscles) + "</p>" : ""}
        <p class="muted spaced-small">Прошлый раз · ${last}</p>
        ${
          options?.skip
            ? '<p class="pill spaced-small">Пропущено</p>'
            : `<div class="actions spaced-small">
           <button class="mini" data-action="rest">Отдых ${exercise.rest} с</button>
           <button class="mini" data-action="add" ${rows.length >= setLimit ? "disabled" : ""}>+ подход</button>
           <button class="mini" data-action="remove" ${rows.length <= 1 ? "disabled" : ""}>− подход</button></div>
           ${renderSets(slot, exercise, rows)}`
        }
        <details ${open.has(slot) ? "open" : ""}><summary>Настроить упражнение</summary>
          <div class="grid spaced-small">
            <label class="field">Повторения по плану<input data-option="reps" maxlength="24" placeholder="${esc(exercise.reps)}" value="${esc(options?.reps)}"></label>
            <label class="field">Отдых, с<input data-option="rest" type="number" inputmode="numeric" min="15" max="600"
              placeholder="${exercise.rest}" value="${options?.rest || ""}"></label>
          </div>
          <label class="field spaced-small">Заметки к упражнению<textarea data-option="note" maxlength="2000">${esc(options?.note)}</textarea></label>
          <div class="actions spaced-small">
            <button class="mini" data-action="skip">${options?.skip ? "Вернуть" : "Пропустить"}</button>
            <button class="mini" data-action="replace">Заменить</button>
            <button class="mini" data-action="up" ${i === 0 ? "disabled" : ""}>Выше</button>
            <button class="mini" data-action="down" ${i === session.order.length - 1 ? "disabled" : ""}>Ниже</button>
          </div>
        </details></article>`;
      })
      .join("");
    updateWorkout();
    if (selected && selectedAction) {
      const next = $("exerciseList").querySelector(
        '[data-ex="' + selected.dataset.ex + '"]',
      );
      const action = next?.querySelector(
        '[data-action="' + selectedAction + '"]:not(:disabled)',
      );
      (action ?? next?.querySelector("summary"))?.focus({
        preventScroll: true,
      });
    }
  }

  function updateWorkout() {
    const state = getState();
    const session =
      state.sessions[currentKey()] ??
      newSession(currentKey(), state.settings.deload);
    const [done, total] = counts(session);
    $("setsCount").textContent = done + "/" + total;
    $("workBar").max = total || 1;
    $("workBar").value = done;
    $("workStatus").textContent = session.complete
      ? "✓ Завершено"
      : session.started
        ? "В процессе"
        : "Запланировано";
    $("completeSession").disabled = session.complete;
    $("completeSession").textContent = session.complete
      ? "Тренировка завершена ✓"
      : "Завершить тренировку";
    $("undoComplete").hidden = !session.complete;
    $("finishHint").textContent = session.complete
      ? "Записи можно редактировать. Снятие отметки с подхода откроет тренировку."
      : "Можно завершить тренировку досрочно.";
    for (const slot of session.order) {
      const rows = session.exercises[slot];
      $("ex-" + slot).textContent =
        rows.filter((row) => row.done).length + "/" + rows.length;
    }
    renderCalendar();
    updateHome();
  }

  function renderCheck() {
    const { week, checks: weeks } = getState();
    $("checkWeek").textContent = "Неделя " + week;
    const values = weeks[week] ?? [];
    $("checkCount").textContent =
      values.filter(Boolean).length + "/" + checks.length;
    $("weeklyCheck").innerHTML = checks
      .map(
        (name, i) => `<label class="checkline">
      <input type="checkbox" data-weekcheck="${i}" ${values[i] ? "checked" : ""}><span>${name}</span></label>`,
      )
      .join("");
  }

  function paintTimer() {
    const state = getState();
    if (!state) return;
    const timer = state.timer;
    const seconds = secondsLeft(timer);
    $("timerDisplay").textContent =
      String(Math.floor(seconds / 60)).padStart(2, "0") +
      ":" +
      String(seconds % 60).padStart(2, "0");
    $("timerToggle").textContent =
      timer.deadline && seconds ? "Пауза" : "Старт";
    $("timerState").textContent =
      seconds === 0
        ? "готово"
        : timer.deadline
          ? "идёт"
          : seconds === timer.base
            ? "готов"
            : "пауза";
    $("timer").classList.toggle("running", Boolean(timer.deadline && seconds));
    if (timer.deadline && seconds === 0) {
      state.timer = { ...timer, remaining: 0, deadline: 0 };
      void save();
      if (!document.hidden) {
        notify("Отдых завершён");
        navigator.vibrate?.(150);
      }
    }
  }

  function setTimer(seconds, run) {
    getState().timer = run
      ? startRest(seconds)
      : { base: seconds, remaining: seconds, deadline: 0 };
    void save();
    paintTimer();
  }

  $("timerToggle").onclick = () => {
    const state = getState();
    const timer = state.timer;
    const remaining = secondsLeft(timer);
    state.timer = {
      ...timer,
      remaining: remaining || timer.base,
      deadline:
        timer.deadline && remaining > 0
          ? 0
          : Date.now() + (remaining || timer.base) * 1000,
    };
    void save();
    paintTimer();
  };
  $("timerReset").onclick = () => setTimer(getState().timer.base, false);
  $("timer").addEventListener("click", (event) => {
    const seconds = Number(event.target.closest("[data-time]")?.dataset.time);
    if (seconds) setTimer(seconds, true);
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) paintTimer();
  });

  $("exerciseList").addEventListener("input", (event) => {
    const input = event.target;
    const field = input.dataset.field;
    const option = input.dataset.option;
    if (!field && !option) return;
    if (
      input.validity.badInput ||
      input.validity.rangeOverflow ||
      input.validity.rangeUnderflow ||
      input.validity.stepMismatch
    )
      return;
    const state = getState();
    const slot = input.closest("[data-ex]").dataset.ex;
    let value = input.value;
    if ((field && field !== "done") || option === "rest") {
      const column = numberColumns.find(([name]) => name === field);
      try {
        value = numberField(
          value === "" ? "" : input.valueAsNumber,
          option === "rest" ? 15 : 0,
          column?.[3] ?? 600,
          field !== "kg",
        );
      } catch {
        return;
      }
    }
    const session = editSession();
    if (option)
      (session.options[slot] ??= {})[option] =
        option === "rest" ? Number(value) : value;
    else {
      const row = session.exercises[slot][Number(input.dataset.index)];
      if (field === "done") {
        row.done = input.checked;
        input.closest(".set-grid").classList.toggle("done", row.done);
        if (!row.done && session.complete) {
          session.complete = false;
          state.active = currentKey();
        }
        if (row.done && !session.complete) {
          const rest = exerciseFor(currentKey(), session, slot).rest;
          if (state.settings.autoRest) setTimer(rest, true);
          else if (!state.timer.deadline) {
            setTimer(rest, false);
            notify("Подход отмечен. Можно запустить отдых на " + rest + " с.");
          }
        }
      } else row[field] = value;
    }
    void save();
    updateWorkout();
  });

  $("exerciseList").addEventListener("change", (event) => {
    if (
      ["reps", "rest"].includes(event.target.dataset.option) &&
      event.target.validity.valid
    )
      renderWorkout();
  });

  async function replace(slot, key, prior) {
    const previous = prior.options[slot];
    const answer = await ask({
      title: "Замена упражнения",
      message: "Выбери упражнение или введи своё название.",
      input: { name: "Своё упражнение", max: 100, value: previous?.custom },
      options: [
        ["", "Исходное упражнение"],
        ...[...catalog]
          .filter(([id]) => id !== slot)
          .map(([id, exercise]) => [id, exercise[1]]),
      ],
    });
    if (!answer || !getState()) return;
    const custom = answer.value.trim();
    const replacement = custom ? "" : answer.selected;
    if (
      custom === (previous?.custom || "") &&
      replacement === (previous?.replacement || "")
    )
      return;
    const rows = prior.exercises[slot];
    if (
      rows.some(hasSetData) &&
      !(await ask({
        title: "Заменить упражнение и очистить его подходы?",
        message: "Записи других упражнений сохранятся.",
        confirm: "Заменить",
      }))
    )
      return;
    if (!getState() || currentKey() !== key) return;
    const session = editSession();
    Object.assign((session.options[slot] ??= {}), { custom, replacement });
    session.exercises[slot] = rows.map(blankSet);
    reopen(session);
    void save();
    renderWorkout();
  }

  function reopen(session) {
    session.complete = false;
    getState().active = currentKey();
  }

  $("exerciseList").addEventListener("click", async (event) => {
    const button = event.target.closest("[data-action]");
    if (!button) return;
    const slot = button.closest("[data-ex]").dataset.ex;
    const key = currentKey();
    const state = getState();
    const prior = state.sessions[key] ?? newSession(key, state.settings.deload);
    const action = button.dataset.action;
    const rows = prior.exercises[slot];
    if (action === "rest")
      return setTimer(exerciseFor(key, prior, slot).rest, true);
    if (action === "replace") return replace(slot, key, prior);
    if (
      action === "remove" &&
      hasSetData(rows.at(-1)) &&
      !(await ask({
        title: "Удалить последний подход?",
        message: "Записанные в нём значения будут удалены.",
        confirm: "Удалить",
      }))
    )
      return;
    if (!getState() || currentKey() !== key) return;
    const session = editSession();
    const option = session.options[slot];
    if (action === "add" && rows.length < setLimit) {
      session.exercises[slot].push(blankSet());
      reopen(session);
    } else if (action === "remove" && rows.length > 1) {
      session.exercises[slot].pop();
      reopen(session);
    } else if (action === "skip") {
      (session.options[slot] ??= {}).skip = !option?.skip;
      if (session.complete) reopen(session);
    } else if (["up", "down"].includes(action)) {
      const index = session.order.indexOf(slot);
      const target = index + (action === "up" ? -1 : 1);
      if (target >= 0 && target < session.order.length) {
        [session.order[index], session.order[target]] = [
          session.order[target],
          session.order[index],
        ];
      }
    }
    void save();
    renderWorkout();
  });

  $("weeks").onclick = (event) => {
    const week = event.target.closest("[data-week]")?.dataset.week;
    if (week) select(week + "-" + getState().day);
  };
  $("days").onclick = (event) => {
    const day = event.target.closest("[data-day]")?.dataset.day;
    if (day) select(getState().week + "-" + day);
  };
  $("nextSession").onclick = () => {
    const next = nextKey();
    if (next) select(next);
    else notify("Все 36 тренировок завершены.");
  };

  $("weeklyCheck").onchange = (event) => {
    const index = event.target.dataset.weekcheck;
    if (index === undefined) return;
    const state = getState();
    const values = (state.checks[state.week] ??= checks.map(() => false));
    values[Number(index)] = event.target.checked;
    $("checkCount").textContent =
      values.filter(Boolean).length + "/" + checks.length;
    void save();
  };

  for (const [id, field] of [
    ["sessionDate", "date"],
    ["sessionFeeling", "feeling"],
    ["sessionMinutes", "minutes"],
    ["sessionNotes", "notes"],
  ])
    $(id).oninput = (event) => {
      const input = event.target;
      if (
        !input.validity.valid ||
        (field === "date" && input.value.length > 10)
      )
        return;
      editSession()[field] =
        field === "minutes" && input.value
          ? String(input.valueAsNumber)
          : input.value;
      void save();
      updateWorkout();
    };

  $("fillPrevious").onclick = () => {
    const state = getState();
    const key = currentKey();
    const session =
      state.sessions[key] ?? newSession(key, state.settings.deload);
    let count = 0;
    for (const slot of session.order) {
      if (session.options[slot]?.skip) continue;
      const previous = previousSets(
        state,
        key,
        exerciseFor(key, session, slot).id,
      );
      if (!previous) continue;
      for (const [index, row] of session.exercises[slot].entries()) {
        const last = previous.rows[Math.min(index, previous.rows.length - 1)];
        if (row.done) continue;
        for (const field of ["kg", "reps", "rir"]) {
          if (row[field] === "" && last[field] !== "") {
            row[field] = last[field];
            count++;
          }
        }
      }
    }
    if (!count) return notify("Нет предыдущих значений для пустых полей.");
    state.sessions[key] = session;
    editSession();
    void save();
    renderWorkout();
    notify("Подставлено значений · " + count);
  };

  $("completeSession").onclick = async () => {
    const state = getState();
    const key = currentKey();
    const [done, total] = counts(
      state.sessions[key] ?? newSession(key, state.settings.deload),
    );
    if (
      (done < total || !done) &&
      !(await ask({
        title: "Завершить тренировку досрочно?",
        message: "Отмечено " + done + " из " + total + " подходов.",
        confirm: "Завершить",
      }))
    )
      return;
    if (!getState() || currentKey() !== key) return;
    const session = state.sessions[key] ?? editSession();
    session.complete = true;
    session.date ||= localDate();
    if (state.active === key) state.active = "";
    if (await save()) notify("Тренировка сохранена.");
    if (getState()) renderWorkout();
  };
  $("undoComplete").onclick = () => {
    reopen(editSession());
    void save();
    updateWorkout();
  };

  return {
    nextKey,
    begin() {
      const key = nextKey();
      if (!key) return;
      select(key);
      const session = editSession();
      session.date ||=
        plannedDate(getState().start, key) === localDate() ? localDate() : "";
      void save();
      renderWorkout();
      $("workout").scrollIntoView();
    },
    render() {
      renderWorkout();
      renderCheck();
    },
    resumeTimer() {
      paintTimer();
      clearInterval(timerHandle);
      timerHandle = setInterval(paintTimer, 250);
    },
    stopTimer() {
      clearInterval(timerHandle);
      $("timerDisplay").textContent = "";
    },
  };
}
