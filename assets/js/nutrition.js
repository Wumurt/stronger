import { $ } from "./ui.js";

export const nutritionFields = {
  nutWeight: "weight",
  nutHeight: "height",
  nutAge: "age",
  nutActivity: "activity",
  nutFormula: "formula",
};

export function calculateNutrition({ weight, height, age, activity, formula }) {
  const w = Number(weight);
  const h = Number(height);
  const a = Number(age);
  const f = Number(activity);
  if (!(
    w >= 30 &&
    w <= 250 &&
    h >= 100 &&
    h <= 230 &&
    a >= 18 &&
    a <= 100 &&
    f >= 1.35 &&
    f <= 1.65
  ))
    return null;
  const bmr = 10 * w + 6.25 * h - 5 * a + (formula === "male" ? 5 : -161);
  const kcal = Math.round((bmr * f) / 50) * 50;
  const protein = Math.round(w * 1.8);
  const fat = Math.round(w * 0.9);
  return {
    bmr: Math.round(bmr),
    kcal,
    bmi: (w / (h / 100) ** 2).toFixed(1).replace(".", ","),
    protein,
    fat,
    carbs: Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4)),
    proteinRange: Math.round(w * 1.6) + "–" + Math.round(w * 2) + " г/сутки",
  };
}

export function paintNutrition(values) {
  const result = calculateNutrition(values);
  for (const id of ["bmr", "kcal", "bmi"])
    $(id).textContent = result?.[id] ?? "—";
  for (const id of ["protein", "fat", "carbs"])
    $(id).textContent = result ? result[id] + " г" : "—";
  $("proteinRange").textContent = result?.proteinRange ?? "";
  $("macroBar").replaceChildren();
  if (!result) return;
  for (const [field, coefficient] of [
    ["protein", 4],
    ["fat", 9],
    ["carbs", 4],
  ]) {
    const segment = document.createElement("span");
    segment.className = "macro-" + field;
    segment.style.flexGrow = String(result[field] * coefficient);
    $("macroBar").append(segment);
  }
}

export function renderNutrition(values) {
  for (const [id, name] of Object.entries(nutritionFields))
    $(id).value = values[name];
  paintNutrition(values);
}
