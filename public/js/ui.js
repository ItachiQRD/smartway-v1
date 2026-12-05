// Petits utilitaires UI partages.

export function h(html) {
  const t = document.createElement("template");
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

export function money(n) {
  return (Math.round(n * 100) / 100).toLocaleString("fr-FR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }) + " €";
}

export function fmtTime(sec) {
  sec = Math.round(sec);
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m > 0 ? `${m} min ${String(s).padStart(2, "0")}` : `${s} s`;
}

let toastTimer = null;
export function toast(message) {
  const el = document.getElementById("toast");
  if (!el) return;
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
}

export function escapeHtml(str) {
  return String(str ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[c]));
}

export function statusClass(status) {
  return status === "En cours" ? "encours" : status.replace(/\s+/g, "");
}

export function statusLabel(status) {
  const map = {
    Envoyee: "Envoyée",
    Acceptee: "Acceptée",
    Cloturee: "Clôturée",
    ouverte: "Ouverte",
    terminee: "Terminée",
  };
  return map[status] || status;
}

export function qtyLabel(n) {
  const count = Number(n) || 0;
  if (count === 0) return "Aucun article";
  return count === 1 ? "1 article" : `${count} articles`;
}
