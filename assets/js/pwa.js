import { $ } from "./ui.js";

export function initPwa({ trainingActive, beforeUpdate }) {
  const offlineStatus = $("offlineStatus");
  const banner = $("updateBanner");
  const button = $("updateButton");
  const worker = navigator.serviceWorker;
  if (!worker) {
    offlineStatus.textContent =
      "Для офлайн-режима нужен поддерживаемый браузер и адрес HTTPS.";
    return () => {};
  }
  let registration;
  let approved = false;
  let changed = false;
  let lastCheck = 0;
  let previousController = worker.controller;

  function paint() {
    banner.hidden = !registration?.waiting && !changed;
    if (banner.hidden) return;
    const active = trainingActive();
    $("updateMessage").textContent = active
      ? "Доступна новая версия. Заверши тренировку или перейди в другой раздел, чтобы обновиться."
      : "Доступна новая версия приложения.";
    button.disabled = active || approved;
  }

  button.onclick = async () => {
    if (trainingActive() || approved) return;
    if (!(await beforeUpdate()) || trainingActive()) return;
    if (changed) return location.reload();
    if (!registration?.waiting) return paint();
    approved = true;
    paint();
    registration.waiting.postMessage({ type: "APPLY_UPDATE" });
  };

  worker.addEventListener("controllerchange", () => {
    if (approved && !trainingActive()) {
      location.reload();
      return;
    }
    if (approved || previousController) changed = true;
    previousController = worker.controller;
    approved = false;
    paint();
  });

  function check() {
    if (
      !registration ||
      document.hidden ||
      !navigator.onLine ||
      Date.now() - lastCheck < 30000
    )
      return;
    lastCheck = Date.now();
    registration.update().catch(() => {});
  }

  worker
    .register(new URL("../../sw.js", import.meta.url), {
      updateViaCache: "none",
    })
    .then((result) => {
      registration = result;
      result.addEventListener("updatefound", () => {
        const installing = result.installing;
        installing?.addEventListener("statechange", paint);
      });
      paint();
      check();
    })
    .catch(() => {
      offlineStatus.textContent =
        "Не удалось подготовить офлайн-режим. Открой сайт снова при подключении к сети.";
    });

  worker.ready.then(() => {
    const connected = () => {
      offlineStatus.textContent = navigator.onLine
        ? "Дневник готов к работе без интернета."
        : "Офлайн · дневник доступен.";
    };
    connected();
    window.addEventListener("online", connected);
    window.addEventListener("offline", connected);
  });

  document.addEventListener("visibilitychange", check);
  window.addEventListener("online", check);
  setInterval(check, 60000);
  return paint;
}
