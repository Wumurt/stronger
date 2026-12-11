import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";

const base = "/stronger/";
const localKey = "silnee_diary_v2";
const pass = "Пароль для браузерного теста";
const set = (slot, page, index, field) =>
  page.locator(
    '[data-ex="' +
      slot +
      '"] [data-index="' +
      index +
      '"][data-field="' +
      field +
      '"]',
  );
const nav = (page, name) =>
  page.getByRole("navigation").getByRole("button", { name, exact: true });

async function ready(page, path = base) {
  await page.goto(path);
  return expect(
    page.getByRole("heading", { name: "Создай профиль" }),
  ).toBeVisible();
}

async function skip(page) {
  await page.getByRole("button", { name: "Заполнить позже" }).click();
}

async function saved(page) {
  await expect(page.locator("#storageStatus")).toHaveText(
    "Сохранено на устройстве",
  );
}

async function download(page) {
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("link", { name: "Скачать файл" }).click(),
  ]);
  return {
    name: file.suggestedFilename(),
    content: await readFile(await file.path(), "utf8"),
  };
}

async function passwordDialog(page, creating = false, password = pass) {
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Пароль", { exact: true }).fill(password);
  await dialog
    .getByRole("button", { name: creating ? "Продолжить" : "Открыть" })
    .click();
  if (creating) {
    await expect(
      dialog.getByRole("heading", { name: "Повтори пароль" }),
    ).toBeVisible();
    await dialog.getByLabel("Пароль", { exact: true }).fill(password);
    await dialog.getByRole("button", { name: "Подтвердить" }).click();
  }
}

test("профиль, цикл, фактические подходы, графики, история, замеры и питание", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await ready(page);
  await page.locator("[name=name]").fill("Тестовый профиль");
  await page.locator("[name=age]").fill("32");
  await page.locator("[name=height]").fill("175");
  await page.locator("#profileForm [name=weight]").fill("73");
  const experience = page.getByRole("spinbutton", {
    name: "Тренировочный стаж, мес.",
    exact: true,
  });
  await expect(experience).toHaveAttribute("inputmode", "numeric");
  await expect(experience).toHaveAccessibleDescription(
    "Целое число месяцев. Один год — 12, без стажа — 0.",
  );
  await experience.fill("18");
  await page
    .getByLabel("Уточнение стажа")
    .fill("Демонстрационные силовые занятия");
  await page.locator("#startDate").fill("2025-01-06");
  await page.getByRole("button", { name: "Сохранить профиль" }).click();
  await expect(page.locator("#offlineStatus")).toHaveText(
    "Дневник готов к работе без интернета.",
  );
  await expect(page.locator("#homeNext")).toContainText("6 янв");
  await page.locator("#homeStart").click();
  await expect(page.locator("#workTitle")).toHaveText("Full Body A");
  await expect(
    page.locator("[data-ex=squat] input[data-field=done]"),
  ).toHaveCount(2);
  await set("squat", page, 0, "kg").fill("30.5");
  await set("squat", page, 0, "reps").fill("10");
  await set("squat", page, 0, "rir").fill("3");
  await set("squat", page, 0, "done").check();
  await set("squat", page, 1, "kg").fill("30.5");
  await set("squat", page, 1, "reps").fill("11");
  await set("squat", page, 1, "done").check();
  await page
    .getByRole("checkbox", { name: "Записать рабочие веса и повторения" })
    .check();
  await page
    .getByRole("button", { name: "Завершить тренировку", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Завершить", exact: true })
    .click();
  await expect(page.locator("#workStatus")).toHaveText("✓ Завершено");

  await nav(page, "Прогресс").click();
  await expect(page.locator("#progressCalendar button")).toHaveCount(36);
  await expect(
    page.locator('#progressCalendar [data-open="1-A"]'),
  ).toContainText("✓");
  await expect(
    page.getByRole("img", { name: /Максимальный рабочий вес/ }),
  ).toBeVisible();
  await page.locator("#chartMetric").selectOption("reps");
  await expect(page.locator("#strengthChart figcaption")).toContainText("21");
  await page.locator("#chartMetric").selectOption("volume");
  await expect(page.locator("#strengthChart figcaption")).toContainText(
    "640.5",
  );
  await page.locator("#chartPeriod").selectOption("4");
  await expect(page.locator("#exerciseHistory")).toContainText("RIR 3");
  await expect(page.locator("#history")).toContainText("завершено");
  await page.locator("#measureForm [name=weight]").fill("72.3");
  await page.getByRole("button", { name: "Сохранить замер" }).click();
  await expect(page.locator("#measureChart svg")).toBeVisible();
  await expect(page.locator("#measureHistory")).toContainText("72.3");

  await nav(page, "Питание").click();
  await expect(page.locator("#bmr")).toHaveText("1503");
  await page.locator("#nutFormula").selectOption("male");
  await expect(page.locator("#bmr")).toHaveText("1669");
  await nav(page, "Тренировка").click();
  await page.locator('[data-week="2"]').click();
  await page
    .getByRole("button", { name: "Подставить прошлые результаты" })
    .click();
  await expect(set("squat", page, 0, "kg")).toHaveValue("30.5");
  await expect(set("squat", page, 0, "reps")).toHaveValue("10");
  await expect(set("squat", page, 0, "rir")).toHaveValue("3");
  await saved(page);
  await page.reload();
  await expect(set("squat", page, 0, "kg")).toHaveValue("30.5");
  await expect(page.locator("#workStatus")).toHaveText("В процессе");
  await nav(page, "Профиль").click();
  await expect(experience).toHaveValue("18");
  await expect(page.getByLabel("Уточнение стажа")).toHaveValue(
    "Демонстрационные силовые занятия",
  );
  expect(errors).toEqual([]);
});

test("режим зала: изменение порядка, замена, пропуск, таймер и восстановление офлайн", async ({
  page,
  context,
  baseURL,
}) => {
  await page.clock.install();
  const requests = [];
  const failures = [];
  context.on("request", (request) =>
    requests.push(new URL(request.url()).origin),
  );
  page.on("pageerror", (error) => failures.push(error.message));
  await ready(page);
  await page.locator("#autoRest").check();
  await skip(page);
  await expect(page.locator("#offlineStatus")).toHaveText(
    "Дневник готов к работе без интернета.",
  );
  await expect
    .poll(() =>
      page.evaluate(() => Boolean(navigator.serviceWorker.controller)),
    )
    .toBe(true);
  await page.locator("#homeStart").click();
  await set("squat", page, 0, "kg").fill("22.5");
  await set("squat", page, 0, "done").check();
  await expect(page.locator("#timerState")).toHaveText("идёт");
  await saved(page);
  const deadline = await page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key)).timer.deadline,
    localKey,
  );
  expect(deadline).toBeGreaterThan(Date.now());

  const exercise = page.locator("[data-ex=lat]");
  await exercise.getByText("Настроить упражнение").click();
  await exercise.getByRole("button", { name: "Выше" }).click();
  await expect(page.locator("#exerciseList article").first()).toHaveAttribute(
    "data-ex",
    "lat",
  );
  await exercise.getByRole("button", { name: "Заменить" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Своё упражнение").fill("Тестовая тяга");
  await dialog.getByRole("button", { name: "Подтвердить" }).click();
  await expect(exercise.getByRole("heading")).toHaveText("Тестовая тяга");
  await exercise.getByRole("button", { name: "Пропустить" }).click();
  await expect(exercise.getByText("Пропущено", { exact: true })).toBeVisible();
  const squat = page.locator("[data-ex=squat]");
  await squat.getByRole("button", { name: "+ подход" }).click();
  await expect(squat.locator("input[data-field=done]")).toHaveCount(3);
  await squat.getByRole("button", { name: "− подход" }).click();
  await expect(squat.locator("input[data-field=done]")).toHaveCount(2);
  await saved(page);

  await context.setOffline(true);
  await page.reload();
  await expect(set("squat", page, 0, "kg")).toHaveValue("22.5");
  await expect(page.locator("#timerState")).toHaveText("идёт");
  const restored = await page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key)).timer.deadline,
    localKey,
  );
  expect(restored).toBe(deadline);
  await page.clock.fastForward(180000);
  await expect(page.locator("#timerDisplay")).toHaveText("00:00");
  await nav(page, "Главная").click();
  await expect(page.locator("#offlineStatus")).toContainText("Офлайн");
  await page.getByRole("button", { name: "Продолжить тренировку" }).click();
  await expect(set("squat", page, 0, "done")).toBeChecked();
  await nav(page, "Питание").click();
  await page.locator("#nutWeight").fill("75");
  await page.locator("#nutHeight").fill("180");
  await page.locator("#nutAge").fill("28");
  await expect(page.locator("#kcal")).not.toHaveText("—");
  await nav(page, "Прогресс").click();
  await expect(page.locator("#strengthChart svg")).toBeVisible();
  expect([...new Set(requests)]).toEqual([baseURL]);
  expect(failures).toEqual([]);
});

test("резервные копии, CSV, повреждённый файл, отказ от перезаписи и перенос v1", async ({
  page,
  context,
}) => {
  await ready(page);
  await page.locator("[name=name]").fill("Тест резервного копирования");
  await page.getByRole("button", { name: "Сохранить профиль" }).click();
  await page.locator("#homeStart").click();
  await set("squat", page, 0, "kg").fill("35");
  await set("squat", page, 0, "done").check();
  await nav(page, "Главная").click();
  await expect(page.locator("#offlineStatus")).toHaveText(
    "Дневник готов к работе без интернета.",
  );
  await expect
    .poll(() =>
      page.evaluate(() => Boolean(navigator.serviceWorker.controller)),
    )
    .toBe(true);
  await context.setOffline(true);
  await nav(page, "Профиль").click();

  await page.getByRole("button", { name: "Открытый JSON" }).click();
  await expect(page.getByRole("dialog")).toContainText(
    "содержит личные данные",
  );
  await page.getByRole("button", { name: "Подготовить файл" }).click();
  const plain = await download(page);
  expect(plain.name).toMatch(/\.json$/);
  expect(JSON.parse(plain.content).state.profile.name).toBe(
    "Тест резервного копирования",
  );

  await page.getByRole("button", { name: "Зашифрованный JSON" }).click();
  await passwordDialog(page, true);
  const encrypted = await download(page);
  expect(JSON.parse(encrypted.content).format).toBe("silnee-encrypted-backup");
  expect(encrypted.content).not.toContain("Тест резервного копирования");
  await page.getByRole("button", { name: "CSV подходов", exact: true }).click();
  await page.getByRole("button", { name: "Подготовить CSV" }).click();
  const csv = await download(page);
  expect(csv.content).toContain('"Приседания со штангой";"1";"35"');

  const upload = (body) =>
    page.locator("#importFile").setInputFiles({
      name: "synthetic.json",
      mimeType: "application/json",
      buffer: Buffer.from(body),
    });
  await upload("{");
  await expect(page.locator("#toast")).toContainText(
    "не является корректным JSON",
  );
  await upload(JSON.stringify({ version: 500 }));
  await expect(page.locator("#toast")).toContainText("Эта версия");
  await upload(encrypted.content);
  await passwordDialog(page, false, "Неверный тестовый пароль");
  await expect(page.locator("#toast")).toContainText("Неверный пароль");
  await upload(plain.content);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Отмена" })
    .click();
  await expect(page.locator("[name=name]")).toHaveValue(
    "Тест резервного копирования",
  );
  await upload(encrypted.content);
  await passwordDialog(page);
  await page.getByRole("button", { name: "Заменить журнал" }).click();
  await expect(page.locator("#toast")).toContainText("восстановлена");
  await expect(page.locator("[name=name]")).toHaveValue(
    "Тест резервного копирования",
  );

  const legacy = {
    version: 1,
    week: 2,
    day: "A",
    sessions: {
      "2-A": {
        exercises: {
          squat: [{ kg: "42.5", reps: "12", rir: "2", done: true }],
        },
      },
    },
    measures: [],
  };
  await upload(JSON.stringify(legacy));
  await page.getByRole("button", { name: "Заменить журнал" }).click();
  await skip(page);
  await page.getByRole("button", { name: "Продолжить тренировку" }).click();
  await expect(set("squat", page, 0, "kg")).toHaveValue("42.5");
});

test("блокировка, пароль, автозапирание и защищённое хранение после перезапуска", async ({
  page,
}) => {
  await page.clock.install();
  await ready(page);
  await page.locator("[name=name]").fill("Профиль для теста защиты");
  await page.getByRole("button", { name: "Сохранить профиль" }).click();
  await nav(page, "Профиль").click();
  await page.getByRole("button", { name: "Включить шифрование" }).click();
  await passwordDialog(page, true);
  const lock = page.getByRole("button", { name: "Блокировать", exact: true });
  await expect(lock).toBeVisible();
  await page.locator("#autoLock").selectOption("1");
  await saved(page);
  const raw = await page.evaluate((key) => localStorage.getItem(key), localKey);
  expect(raw).not.toContain("Профиль для теста защиты");
  expect(JSON.parse(raw).algorithm).toBe("AES-GCM");
  await lock.click();
  await expect(
    page.getByRole("heading", { name: "Дневник заблокирован" }),
  ).toBeVisible();
  await expect(page.locator("[name=name]")).toHaveValue("");
  await page.locator("#unlockPassword").fill("Недействительный пароль");
  await page.getByRole("button", { name: "Разблокировать" }).click();
  await expect(page.locator("#unlockError")).toContainText("Неверный пароль");
  await page.locator("#unlockPassword").fill(pass);
  await page.getByRole("button", { name: "Разблокировать" }).click();
  await expect(page.locator("[name=name]")).toHaveValue(
    "Профиль для теста защиты",
  );

  await page.clock.fastForward(61000);
  await expect(
    page.getByRole("heading", { name: "Дневник заблокирован" }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Дневник заблокирован" }),
  ).toBeVisible();
  await page.locator("#unlockPassword").fill(pass);
  await page.getByRole("button", { name: "Разблокировать" }).click();
  await expect(page.locator("[name=name]")).toHaveValue(
    "Профиль для теста защиты",
  );
  await page.getByRole("button", { name: "Отключить шифрование" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Отключить" })
    .click();
  await expect(lock).toBeHidden();
  await expect
    .poll(() =>
      page.evaluate(
        (key) => JSON.parse(localStorage.getItem(key)).profile?.name,
        localKey,
      ),
    )
    .toBe("Профиль для теста защиты");
});

test("установка через manifest и компактный экран с доступными элементами", async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await ready(page);
  await page.locator("#theme").selectOption("dark");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  const manifest = await (
    await request.get(base + "manifest.webmanifest")
  ).json();
  expect([manifest.name, manifest.short_name, manifest.display]).toEqual([
    "Stronger",
    "Stronger",
    "standalone",
  ]);
  expect(manifest.start_url).toBe("./");
  expect(manifest.scope).toBe("./");
  for (const icon of manifest.icons) {
    const response = await request.get(base + icon.src.slice(2));
    expect(response.ok()).toBe(true);
    expect(response.headers()["content-type"]).toBe("image/png");
  }
  await expect(page.getByText(/Открывать как веб-приложение/)).toBeVisible();
  await skip(page);
  for (const tab of [
    "Главная",
    "Тренировка",
    "Прогресс",
    "Питание",
    "Профиль",
  ]) {
    await nav(page, tab).click();
    await expect(nav(page, tab)).toHaveAttribute("aria-current", "page");
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(320);
  }
  await nav(page, "Тренировка").focus();
  await page.keyboard.press("Enter");
  await expect(nav(page, "Тренировка")).toHaveAttribute("aria-current", "page");
  expect(await set("squat", page, 0, "kg").getAttribute("inputmode")).toBe(
    "decimal",
  );
  expect(await set("squat", page, 0, "reps").getAttribute("inputmode")).toBe(
    "numeric",
  );
  expect(
    await set("squat", page, 0, "kg").evaluate(
      (input) => getComputedStyle(input).fontSize,
    ),
  ).toBe("16px");
});

test("миграция локального v1 и обновление service worker с подтверждением", async ({
  page,
  request,
}, info) => {
  const name = "stronger-update-" + info.project.name;
  await request.post("/__test/" + name + "?version=1.0.0");
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("seeded")) {
      localStorage.setItem(
        "silnee_diary_v1",
        JSON.stringify({
          version: 1,
          sessions: {
            "1-A": {
              exercises: {
                squat: [{ kg: "28", reps: "9", done: true }],
              },
            },
          },
          measures: [],
        }),
      );
      sessionStorage.setItem("seeded", "true");
    }
  });
  await ready(page, "/" + name + "/");
  await skip(page);
  await expect(page.locator("#offlineStatus")).toHaveText(
    "Дневник готов к работе без интернета.",
  );
  await expect
    .poll(() =>
      page.evaluate(() => Boolean(navigator.serviceWorker.controller)),
    )
    .toBe(true);
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("silnee_diary_v1")))
    .toBeNull();
  await page.getByRole("button", { name: "Продолжить тренировку" }).click();
  await expect(set("squat", page, 0, "kg")).toHaveValue("28");
  await set("squat", page, 0, "kg").fill("29");
  await saved(page);

  const update = await request.post("/__test/" + name + "?version=1.0.1");
  expect(update.status()).toBe(204);
  await page.evaluate(async () =>
    (await navigator.serviceWorker.getRegistration()).update(),
  );
  const button = page.getByRole("button", { name: "Обновить", exact: true });
  await expect(button).toBeVisible();
  await expect(button).toBeDisabled();
  await expect(set("squat", page, 0, "kg")).toHaveValue("29");
  await nav(page, "Главная").click();
  await expect(button).toBeEnabled();
  await Promise.all([page.waitForEvent("domcontentloaded"), button.click()]);
  await expect(
    page.getByRole("button", { name: "Продолжить тренировку" }),
  ).toBeVisible();
  await expect(button).toBeHidden();
  expect(await page.evaluate(() => caches.keys())).toEqual([
    "silnee:/" + name + "/:1.0.1",
  ]);
  await page.getByRole("button", { name: "Продолжить тренировку" }).click();
  await expect(set("squat", page, 0, "kg")).toHaveValue("29");
});
