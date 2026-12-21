export const $ = (id) => document.getElementById(id);
export const h = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
export const money = (v) =>
  (v / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export const price = (p) => p.promo ?? p.price;
export const norm = (s) =>
  s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
export const find = (list, id) => list.find((x) => x.id === id);
export const states = ["Disponível", "Esgotado", "Sob encomenda"];
export const today = (days = 0) =>
  new Date(Date.now() - 10800000 - days * 86400000).toISOString().slice(0, 10);
export async function api(path, data) {
  const photo = data instanceof Blob;
  const r = await fetch(
    "/api/" + path,
    data === undefined
      ? {}
      : {
          method: "POST",
          headers: {
            "Content-Type": photo ? "image/webp" : "application/json",
            "X-Acacia": "1",
          },
          body: photo ? data : JSON.stringify(data),
          keepalive: path === "event",
        },
  );
  const result = await r
    .json()
    .catch(() => ({ error: "Falha na comunicação." }));
  if (!r.ok || result.error)
    throw Object.assign(new Error(result.error || "Tente novamente."), {
      status: r.status,
    });
  return result;
}
export function warn(err) {
  alert(err.message || err);
}
export const options = (list) =>
  list
    .map(
      (x) =>
        '<option value="' + h(x.id ?? x) + '">' + h(x.name ?? x) + "</option>",
    )
    .join("");
