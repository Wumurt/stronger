export const $ = (id) => document.getElementById(id);
export const escapeHTML = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        char
      ],
  );

let hideToast;
export function notify(message) {
  const toast = $("toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(hideToast);
  hideToast = setTimeout(clearToast, 3500);
}
export function clearToast() {
  clearTimeout(hideToast);
  $("toast").classList.remove("show");
  $("toast").textContent = "";
}

let finishPrompt;
let answer;
const dialog = $("actionDialog");
const field = $("dialogField");
const select = $("dialogSelect");
$("dialogForm").addEventListener("submit", (event) => {
  event.preventDefault();
  answer = { value: field.value, selected: select.value };
  dialog.close();
});
dialog.addEventListener("close", () => {
  field.value = "";
  select.replaceChildren();
  const resolve = finishPrompt;
  finishPrompt = null;
  resolve?.(answer ?? null);
  answer = undefined;
});
$("dialogCancel").onclick = () => dialog.close();

export function ask({
  title,
  message = "",
  confirm = "Подтвердить",
  input,
  options,
}) {
  $("dialogTitle").textContent = title;
  $("dialogText").textContent = message;
  $("dialogText").hidden = !message;
  $("dialogConfirm").textContent = confirm;
  $("dialogFieldLabel").hidden = !input;
  $("dialogFieldName").textContent = input?.name ?? "";
  field.type = input?.type ?? "text";
  field.autocomplete = input?.autocomplete ?? "off";
  field.maxLength = input?.max ?? 1024;
  field.required = Boolean(input?.required);
  field.value = input?.value ?? "";
  $("dialogSelectLabel").hidden = !options;
  select.replaceChildren(
    ...(options ?? []).map(([id, name]) => new Option(name, id)),
  );
  dialog.showModal();
  (input ? field : options ? select : $("dialogCancel")).focus();
  return new Promise((resolve) => {
    finishPrompt = resolve;
  });
}

let currentDownload;
export function clearDownload() {
  if (currentDownload) URL.revokeObjectURL(currentDownload.url);
  currentDownload = null;
  $("downloadOptions").hidden = true;
  $("shareFile").hidden = true;
  $("downloadFile").removeAttribute("href");
}

export function offerFile(
  name,
  text,
  type,
  { immediate = false, container, onSaved } = {},
) {
  clearDownload();
  const file = new File([text], name, { type });
  const url = URL.createObjectURL(file);
  currentDownload = { file, url, onSaved };
  const link = $("downloadFile");
  link.href = url;
  link.download = name;
  if (container) container.append($("downloadOptions"));
  $("downloadOptions").hidden = !container;
  $("shareFile").hidden = !navigator.canShare?.({ files: [file] });
  if (immediate) link.click();
}

$("downloadFile").onclick = () => currentDownload?.onSaved?.();

$("shareFile").onclick = async () => {
  try {
    const download = currentDownload;
    if (!download) return;
    await navigator.share({ files: [download.file] });
    if (download === currentDownload) download.onSaved?.();
  } catch (error) {
    if (error.name !== "AbortError") notify("Используй кнопку «Скачать файл».");
  }
};
