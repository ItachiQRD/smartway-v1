// Éditeur visuel du plan de magasin (espace Manager).
// Peinture des allées/rayons/caisses, gestion des rayons et caisses,
// import/export JSON et application directe via l'API d'administration.

import { api } from "./api.js";
import { h, toast, escapeHtml } from "./ui.js";
import { state } from "./state.js";
import { RAYON_COLORS } from "./map.js";

const DRAFT_KEY = "smartway_layout_draft_v1";
const CELL = 30;
const COLORS = RAYON_COLORS;

const key = (x, y) => `${x},${y}`;
const clone = (o) => JSON.parse(JSON.stringify(o));

function emptyGrid(w, h) {
  return Array.from({ length: h }, () => Array(w).fill(0));
}

function nearestWalkable(grid, x, y) {
  if (grid[y]?.[x] === 0) return { x, y };
  const max = Math.max(grid.length, grid[0]?.length || 0);
  for (let r = 1; r <= max; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
        const nx = x + dx;
        const ny = y + dy;
        if (grid[ny]?.[nx] === 0) return { x: nx, y: ny };
      }
    }
  }
  return { x, y };
}

function normalizeLayout(raw) {
  const src = Array.isArray(raw?.grid) ? raw.grid : emptyGrid(24, 18);
  const w = Math.max(6, ...src.map((row) => (Array.isArray(row) ? row.length : 0)));
  const hgt = Math.max(6, src.length);
  const grid = Array.from({ length: hgt }, (_, y) =>
    Array.from({ length: w }, (_, x) => {
      const v = Number(src[y]?.[x]);
      return v === 1 || v === 2 ? v : 0;
    })
  );

  const rayons = (Array.isArray(raw?.rayons) ? raw.rayons : []).map((r, i) => ({
    id: r.id ?? i,
    code: r.code || `R${r.id ?? i}`,
    name: r.name || `Rayon ${i + 1}`,
    icon: r.icon || "🏷️",
    aisle: r.aisle || `Allée ${String.fromCharCode(65 + (i % 26))}`,
    color: r.color || COLORS[i % COLORS.length],
    bounds: r.bounds || null,
  }));

  const assignments = {};
  rayons.forEach((r) => {
    const b = r.bounds;
    if (!b) return;
    for (let y = Math.max(0, b.yMin); y <= Math.min(hgt - 1, b.yMax); y++) {
      for (let x = Math.max(0, b.xMin); x <= Math.min(w - 1, b.xMax); x++) {
        if (grid[y][x] === 1 && assignments[key(x, y)] == null) assignments[key(x, y)] = r.id;
      }
    }
  });

  const checkouts = (Array.isArray(raw?.checkouts) ? raw.checkouts : []).map((c, i) => ({
    id: c.id ?? i + 1,
    name: c.name || (c.type === "scango" ? "Scan & Go" : `Caisse ${i + 1}`),
    type: c.type === "scango" ? "scango" : "standard",
    access: c.access ? { x: Number(c.access.x), y: Number(c.access.y) } : { x: 0, y: 0 },
    marker: c.marker ? { x: Number(c.marker.x), y: Number(c.marker.y) } : c.access ? { ...c.access } : { x: 0, y: 0 },
    open: c.open !== false,
  }));

  return {
    meta: {
      name: raw?.meta?.name || "Mon magasin",
      brand: raw?.meta?.brand || "SmartWay",
      cellMeters: Number(raw?.meta?.cellMeters) > 0 ? Number(raw.meta.cellMeters) : 1.3,
    },
    grid,
    entrance: raw?.entrance ? { x: Number(raw.entrance.x), y: Number(raw.entrance.y) } : null,
    rayons,
    checkouts,
    assignments,
  };
}

function boundsOf(draft, rayonId) {
  let xMin = Infinity, xMax = -Infinity, yMin = Infinity, yMax = -Infinity;
  for (const [k, id] of Object.entries(draft.assignments)) {
    if (Number(id) !== Number(rayonId)) continue;
    const [x, y] = k.split(",").map(Number);
    xMin = Math.min(xMin, x); xMax = Math.max(xMax, x);
    yMin = Math.min(yMin, y); yMax = Math.max(yMax, y);
  }
  if (xMin === Infinity) return null;
  return { xMin, xMax, yMin, yMax };
}

function serialize(draft) {
  return {
    meta: {
      name: draft.meta.name,
      brand: draft.meta.brand,
      width: draft.grid[0].length,
      height: draft.grid.length,
      cellMeters: Number(draft.meta.cellMeters) > 0 ? Number(draft.meta.cellMeters) : 1.3,
    },
    entrance: draft.entrance,
    grid: draft.grid.map((row) => [...row]),
    rayons: draft.rayons.map((r) => {
      const { color, ...rest } = r;
      return { ...rest, bounds: boundsOf(draft, r.id) };
    }),
    checkouts: draft.checkouts.map((c) => ({
      id: c.id, name: c.name, type: c.type,
      access: { ...c.access }, marker: { ...c.marker }, open: c.open,
    })),
  };
}

function reachableCells(draft) {
  const found = new Set();
  if (!draft.entrance) return found;
  const start = draft.entrance;
  if (draft.grid[start.y]?.[start.x] !== 0) return found;
  const q = [start];
  found.add(key(start.x, start.y));
  let head = 0;
  while (head < q.length) {
    const cur = q[head++];
    for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      const k = key(nx, ny);
      if (draft.grid[ny]?.[nx] === 0 && !found.has(k)) {
        found.add(k);
        q.push({ x: nx, y: ny });
      }
    }
  }
  return found;
}

function validate(draft) {
  const errors = [];
  const warnings = [];
  const w = draft.grid[0].length, h = draft.grid.length;
  if (!draft.entrance || draft.grid[draft.entrance.y]?.[draft.entrance.x] !== 0) {
    errors.push("Placez l'entrée sur une allée (case claire).");
  }
  if (!draft.rayons.length) errors.push("Ajoutez au moins un rayon.");
  draft.rayons.forEach((r) => {
    if (!boundsOf(draft, r.id)) warnings.push(`Le rayon « ${r.name} » n'a aucune étagère peinte.`);
  });
  if (!draft.checkouts.length) errors.push("Ajoutez au moins une caisse.");
  const reach = reachableCells(draft);
  draft.checkouts.forEach((c) => {
    if (draft.grid[c.access.y]?.[c.access.x] !== 0) {
      errors.push(`L'accès de « ${c.name} » est sur un obstacle.`);
    } else if (!reach.has(key(c.access.x, c.access.y))) {
      errors.push(`« ${c.name} » n'est pas accessible depuis l'entrée.`);
    }
  });
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (draft.grid[y][x] === 1 && draft.assignments[key(x, y)] == null) {
        warnings.push("Des étagères ne sont rattachées à aucun rayon.");
        y = h; break;
      }
    }
  }
  return { errors, warnings };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export async function renderLayoutEditor(body, ctx) {
  let draft = null;
  try {
    draft = JSON.parse(localStorage.getItem(DRAFT_KEY) || "null");
  } catch { /* ignore */ }
  if (!draft) {
    try {
      draft = normalizeLayout(await api.exportLayout());
    } catch (err) {
      body.innerHTML = `<div class="banner red">Impossible de charger le plan : ${escapeHtml(err.message)}</div>`;
      return;
    }
  }
  // Migration / garde-fous
  draft.assignments ||= {};
  draft.rayons ||= [];
  draft.checkouts ||= [];

  let tool = "select";
  let checkoutType = "standard";
  let selectedRayonId = draft.rayons[0]?.id ?? 0;
  let hover = null;
  let painting = false;
  let lastPainted = null;
  let dragStart = null;
  let dragRect = null;

  const saveDraft = () => {
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify(draft)); } catch { /* ignore */ }
  };

  body.innerHTML = `
    <div class="layout-editor">
      <div class="card le-toolbar">
        <div class="le-group">
          <span class="le-label">Outil</span>
          <button class="tool-btn active" data-tool="select"><i class="sw sw-select"></i> Sélectionner</button>
          <button class="tool-btn" data-tool="aisle"><i class="sw sw-aisle"></i> Allée</button>
          <button class="tool-btn" data-tool="shelf"><i class="sw sw-shelf"></i> Étagère</button>
          <button class="tool-btn" data-tool="checkout"><i class="sw sw-checkout"></i> Caisse</button>
          <button class="tool-btn" data-tool="entrance"><i class="sw sw-entrance"></i> Entrée</button>
          <button class="tool-btn" data-tool="erase"><i class="sw sw-erase"></i> Effacer</button>
        </div>
        <div class="le-group">
          <span class="le-label">Type de caisse</span>
          <select id="le-checkout-type" class="le-mini-select">
            <option value="standard">Standard</option>
            <option value="scango">Scan &amp; Go</option>
          </select>
        </div>
      </div>

      <div class="grid cols-2 le-main">
        <div class="card le-canvas-card">
          <div class="le-canvas-head">
            <h3>Plan du magasin <span class="tag" id="le-size">—</span></h3>
            <span class="le-legend">
              <span><i class="dot" style="background:#f7faf6;border:1px solid var(--line)"></i> Allée</span>
              <span><i class="dot" style="background:#d9f2e4"></i> Rayon</span>
              <span><i class="dot" style="background:#b9c8bb"></i> Caisse</span>
              <span><i class="dot" style="background:#0e7a57;border-radius:50%"></i> Entrée</span>
            </span>
          </div>
          <div class="le-canvas-wrap"><canvas id="le-canvas" aria-label="Plan du magasin"></canvas></div>
          <p class="le-hint">Glissez pour dessiner un <b>rectangle</b> d'allées ou d'étagères · cliquez pour l'entrée ou une caisse · « Sélectionner » permet de choisir le rayon en cliquant une étagère.</p>
          <div id="le-validation" class="le-validation"></div>
        </div>

        <div class="le-side">
          <div class="card">
            <h3>Rayons <button class="btn btn-secondary btn-sm" id="le-add-rayon">+ Rayon</button></h3>
            <div id="le-rayons" class="le-list"></div>
          </div>
          <div class="card">
            <h3>Caisses <button class="btn btn-secondary btn-sm" id="le-add-checkout">+ Caisse</button></h3>
            <div id="le-checkouts" class="le-list"></div>
          </div>
          <div class="card">
            <h3>Informations magasin</h3>
            <label>Nom affiché</label>
            <input type="text" id="le-name" value="${escapeHtml(draft.meta.name || "")}" />
            <label>Enseigne</label>
            <input type="text" id="le-brand" value="${escapeHtml(draft.meta.brand || "")}" />
            <div class="grid cols-2">
              <div><label>Colonnes</label><input type="number" id="le-width" min="6" max="60" value="${draft.grid[0].length}" /></div>
              <div><label>Lignes</label><input type="number" id="le-height" min="6" max="40" value="${draft.grid.length}" /></div>
            </div>
            <div class="le-meta-actions">
              <button class="btn btn-secondary btn-sm" id="le-resize">Redimensionner</button>
              <button class="btn btn-ghost btn-sm" id="le-preset">Plan type</button>
              <button class="btn btn-ghost btn-sm" id="le-new">Grille vide</button>
            </div>
            <label>Échelle réelle</label>
            <div class="le-scale">
              <input type="number" id="le-cellm" min="0.4" max="6" step="0.1" value="${Number(draft.meta.cellMeters) > 0 ? Number(draft.meta.cellMeters) : 1.3}" aria-label="Longueur réelle d'une case en mètres" />
              <span>mètres / case</span>
            </div>
            <p class="le-note" id="le-scale-note">-</p>
          </div>
        </div>
      </div>

      <div class="card le-actions">
        <button class="btn btn-secondary btn-sm" id="le-export">⬇ Exporter JSON</button>
        <button class="btn btn-secondary btn-sm" id="le-copy">⧉ Copier JSON</button>
        <label class="btn btn-secondary btn-sm le-file">⬆ Importer JSON<input type="file" id="le-file" accept=".json,application/json" /></label>
        <span class="spacer"></span>
        <label class="le-check"><input type="checkbox" id="le-reposition" checked /> Recalculer les positions produits</label>
        <button class="btn btn-primary" id="le-apply">✓ Appliquer au magasin</button>
      </div>
    </div>`;

  const canvas = body.querySelector("#le-canvas");
  const validationEl = body.querySelector("#le-validation");
  const rayonsEl = body.querySelector("#le-rayons");
  const checkoutsEl = body.querySelector("#le-checkouts");
  const sizeEl = body.querySelector("#le-size");

  function draw() {
    const cols = draft.grid[0].length, rows = draft.grid.length;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = cols * CELL * dpr;
    canvas.height = rows * CELL * dpr;
    canvas.style.width = `${cols * CELL}px`;
    canvas.style.maxWidth = "100%";
    canvas.style.height = "auto";
    const c = canvas.getContext("2d");
    c.scale(dpr, dpr);
    c.textAlign = "center";
    c.textBaseline = "middle";

    // Sol carrelé + murs extérieurs.
    c.fillStyle = "#f9fbf8";
    c.fillRect(0, 0, cols * CELL, rows * CELL);
    c.strokeStyle = "rgba(14,122,87,0.05)";
    c.lineWidth = 1;
    for (let x = 0; x <= cols; x++) {
      c.beginPath(); c.moveTo(x * CELL + 0.5, 0); c.lineTo(x * CELL + 0.5, rows * CELL); c.stroke();
    }
    for (let y = 0; y <= rows; y++) {
      c.beginPath(); c.moveTo(0, y * CELL + 0.5); c.lineTo(cols * CELL, y * CELL + 0.5); c.stroke();
    }
    c.strokeStyle = "#b7cbbc";
    c.lineWidth = 3;
    c.strokeRect(1.5, 1.5, cols * CELL - 3, rows * CELL - 3);

    const colorOf = (id) => draft.rayons.find((r) => r.id === id)?.color || "#d9e6da";
    const ridAt = (x, y) => draft.assignments[key(x, y)];
    const isShelf = (x, y) => draft.grid[y]?.[x] === 1;
    const sameShelf = (x, y, id) => isShelf(x, y) && String(ridAt(x, y)) === String(id);

    // Zones caisses.
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        if (draft.grid[y][x] !== 2) continue;
        c.fillStyle = "#c6d6c9";
        c.fillRect(x * CELL + 1, y * CELL + 1, CELL - 2, CELL - 2);
      }
    }

    // Étageres : blocs contigus avec pourtour et reflet.
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        if (!isShelf(x, y)) continue;
        const rid = ridAt(x, y);
        c.fillStyle = colorOf(rid);
        c.fillRect(x * CELL, y * CELL, CELL, CELL);
        c.fillStyle = "rgba(255,255,255,0.4)";
        c.fillRect(x * CELL + 1, y * CELL + 1, CELL - 2, 3);
      }
    }
    c.strokeStyle = "rgba(20,38,31,0.17)";
    c.lineWidth = 1.3;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        if (!isShelf(x, y)) continue;
        const id = ridAt(x, y);
        const px = x * CELL, py = y * CELL;
        c.beginPath();
        if (!sameShelf(x, y - 1, id)) { c.moveTo(px, py); c.lineTo(px + CELL, py); }
        if (!sameShelf(x, y + 1, id)) { c.moveTo(px, py + CELL); c.lineTo(px + CELL, py + CELL); }
        if (!sameShelf(x - 1, y, id)) { c.moveTo(px, py); c.lineTo(px, py + CELL); }
        if (!sameShelf(x + 1, y, id)) { c.moveTo(px + CELL, py); c.lineTo(px + CELL, py + CELL); }
        c.stroke();
      }
    }

    // Noms de rayons posés sur les blocs.
    draft.rayons.forEach((r) => {
      const b = boundsOf(draft, r.id);
      if (!b) return;
      const wCells = b.xMax - b.xMin + 1;
      if (wCells < 2) return;
      const cx = ((b.xMin + b.xMax + 1) / 2) * CELL;
      const cy = ((b.yMin + b.yMax + 1) / 2) * CELL;
      const label = r.name.split(" ")[0].slice(0, 9);
      c.font = "800 9px Inter, sans-serif";
      const tw = c.measureText(label).width;
      c.fillStyle = "rgba(255,255,255,0.8)";
      roundRect(c, cx - tw / 2 - 4, cy - 7, tw + 8, 14, 5);
      c.fill();
      c.fillStyle = "#2b4036";
      c.fillText(label, cx, cy);
    });

    // Allées étiquetées.
    const colsWalk = [];
    for (let x = 0; x < cols; x++) if (draft.grid[1]?.[x] === 0 && draft.grid[2]?.[x] === 0) colsWalk.push(x);
    const groups = [];
    colsWalk.forEach((x) => {
      const last = groups[groups.length - 1];
      if (last && x === last[last.length - 1] + 1) last.push(x);
      else groups.push([x]);
    });
    groups.slice(0, 12).forEach((g, i) => {
      const cx = ((g[0] + g[g.length - 1] + 1) / 2) * CELL;
      c.fillStyle = "rgba(14,122,87,0.1)";
      roundRect(c, cx - 8, 3, 16, 16, 5);
      c.fill();
      c.fillStyle = "#0e7a57";
      c.font = "800 10px Inter, sans-serif";
      c.fillText(String.fromCharCode(65 + i), cx, 11);
    });

    // Caisses et bandeau.
    if (draft.checkouts.length) {
      const xs = draft.checkouts.map((co) => co.marker.x);
      const cy = Math.max(...draft.checkouts.map((co) => co.marker.y)) * CELL + CELL + 8;
      c.fillStyle = "#6d7f76";
      c.font = "800 9px Inter, sans-serif";
      c.fillText("ZONE CAISSES", ((Math.min(...xs) + Math.max(...xs) + 1) / 2) * CELL, cy);
    }
    draft.checkouts.forEach((co, i) => {
      const mx = co.marker.x * CELL + CELL / 2;
      const my = co.marker.y * CELL + CELL / 2;
      c.fillStyle = co.type === "scango" ? "#0e7a57" : "#78907f";
      roundRect(c, mx - CELL * 0.42, my - CELL * 0.42, CELL * 0.84, CELL * 0.84, 5);
      c.fill();
      c.fillStyle = "#fff";
      c.font = "800 10px Inter, sans-serif";
      c.fillText(co.type === "scango" ? "S" : String(i + 1), mx, my);
    });

    // Entrée : porte + flèche.
    if (draft.entrance) {
      const ex = draft.entrance.x * CELL + CELL / 2;
      const ey = draft.entrance.y * CELL + CELL / 2;
      c.fillStyle = "#0e7a57";
      c.beginPath(); c.arc(ex, ey, CELL * 0.46, 0, Math.PI * 2); c.fill();
      c.fillStyle = "#bff264";
      c.font = "800 8px Inter, sans-serif";
      c.fillText("IN", ex, ey);
      c.fillStyle = "#0e7a57";
      c.font = "800 8px Inter, sans-serif";
      c.fillText("ENTRÉE", ex, ey - CELL * 0.72);
    }

    // Aperçu du rectangle en cours de dessin.
    if (dragRect) {
      const x0 = Math.min(dragRect.x0, dragRect.x1) * CELL;
      const y0 = Math.min(dragRect.y0, dragRect.y1) * CELL;
      const w = (Math.abs(dragRect.x1 - dragRect.x0) + 1) * CELL;
      const hgt = (Math.abs(dragRect.y1 - dragRect.y0) + 1) * CELL;
      c.fillStyle = "rgba(14,122,87,0.18)";
      c.fillRect(x0, y0, w, hgt);
      c.strokeStyle = "#0e7a57";
      c.lineWidth = 2;
      c.setLineDash([5, 4]);
      c.strokeRect(x0 + 1, y0 + 1, w - 2, hgt - 2);
      c.setLineDash([]);
    } else if (hover) {
      c.strokeStyle = "#0e7a57";
      c.lineWidth = 2.5;
      roundRect(c, hover.x * CELL + 1, hover.y * CELL + 1, CELL - 2, CELL - 2, 5);
      c.stroke();
    }
  }

  function renderValidation() {
    const { errors, warnings } = validate(draft);
    const all = [
      ...errors.map((m) => `<div class="le-issue err">⛔ ${escapeHtml(m)}</div>`),
      ...warnings.map((m) => `<div class="le-issue warn">⚠ ${escapeHtml(m)}</div>`),
    ];
    if (!all.length) all.push(`<div class="le-issue ok">✓ Plan valide — prêt à être appliqué.</div>`);
    validationEl.innerHTML = all.join("");
  }

  function renderPanels() {
    sizeEl.textContent = `${draft.grid[0].length} × ${draft.grid.length}`;
    rayonsEl.innerHTML = draft.rayons.map((r) => {
      const count = Object.values(draft.assignments).filter((id) => Number(id) === Number(r.id)).length;
      return `
        <div class="le-item ${r.id === selectedRayonId ? "selected" : ""}" data-rayon="${r.id}">
          <span class="le-color" style="background:${r.color}"></span>
          <div class="grow">
            <input class="le-inline" data-field="name" value="${escapeHtml(r.name)}" aria-label="Nom du rayon" />
            <div class="le-item-meta">
              <input class="le-inline small" data-field="code" value="${escapeHtml(r.code)}" aria-label="Code du rayon" />
              <input class="le-inline small" data-field="aisle" value="${escapeHtml(r.aisle)}" aria-label="Allée" />
              <span>${count} cases</span>
            </div>
          </div>
          <button class="le-remove" data-remove-rayon="${r.id}" title="Supprimer">×</button>
        </div>`;
    }).join("") || `<p class="empty">Aucun rayon.</p>`;

    checkoutsEl.innerHTML = draft.checkouts.map((co, i) => `
      <div class="le-item">
        <span class="le-checkout-ico ${co.type}">${co.type === "scango" ? "S" : i + 1}</span>
        <div class="grow">
          <input class="le-inline" data-checkout-id="${co.id}" data-field="name" value="${escapeHtml(co.name)}" aria-label="Nom de la caisse" />
          <div class="le-item-meta">
            <select class="le-mini-select" data-checkout-type-id="${co.id}">
              <option value="standard" ${co.type === "standard" ? "selected" : ""}>Standard</option>
              <option value="scango" ${co.type === "scango" ? "selected" : ""}>Scan &amp; Go</option>
            </select>
            <span>Accès (${co.access.x},${co.access.y})</span>
          </div>
        </div>
        <button class="le-remove" data-remove-checkout="${co.id}" title="Supprimer">×</button>
      </div>`).join("") || `<p class="empty">Aucune caisse.</p>`;
  }

  // Echelle reelle : indique les dimensions physiques que le plan represente,
  // afin que les distances du parcours soient celles du magasin veritable.
  function renderScale() {
    const input = body.querySelector("#le-cellm");
    const note = body.querySelector("#le-scale-note");
    if (!input || !note) return;
    const cm = Number(draft.meta.cellMeters) > 0 ? Number(draft.meta.cellMeters) : 1.3;
    if (document.activeElement !== input) input.value = cm;
    const wM = draft.grid[0].length * cm;
    const hM = draft.grid.length * cm;
    note.textContent = `Plan réel ≈ ${wM.toFixed(1)} × ${hM.toFixed(1)} m — ${Math.round(wM * hM)} m². Les distances et temps du parcours en découlent.`;
  }

  function renderAll() {
    renderPanels();
    renderValidation();
    renderScale();
    draw();
  }

  function cellFromEvent(e) {
    const rect = canvas.getBoundingClientRect();
    const cols = draft.grid[0].length, rows = draft.grid.length;
    const x = Math.floor(((e.clientX - rect.left) / rect.width) * cols);
    const y = Math.floor(((e.clientY - rect.top) / rect.height) * rows);
    if (x < 0 || y < 0 || x >= cols || y >= rows) return null;
    return { x, y };
  }

  function applyCell(x, y) {
    const k = key(x, y);
    if (draft.entrance?.x === x && draft.entrance?.y === y && tool !== "entrance") return;

    if (tool === "select") {
      const rid = draft.assignments[k];
      if (rid != null) {
        selectedRayonId = rid;
        tool = "shelf";
        body.querySelector('[data-tool="shelf"]').click();
      }
      return;
    }
    if (tool === "entrance") {
      if (draft.grid[y][x] !== 0) { toast("L'entrée doit être placée sur une allée"); return; }
      draft.entrance = { x, y };
    } else if (tool === "aisle" || tool === "erase") {
      draft.grid[y][x] = 0;
      delete draft.assignments[k];
      draft.checkouts = draft.checkouts.filter((co) => !(co.marker.x === x && co.marker.y === y));
    } else if (tool === "shelf") {
      draft.grid[y][x] = 1;
      draft.assignments[k] = selectedRayonId;
      draft.checkouts = draft.checkouts.filter((co) => !(co.marker.x === x && co.marker.y === y));
    } else if (tool === "checkout") {
      draft.grid[y][x] = 2;
      const existing = draft.checkouts.find((co) => co.marker.x === x && co.marker.y === y);
      if (existing) {
        existing.type = checkoutType;
      } else {
        draft.checkouts.push({
          id: Math.max(0, ...draft.checkouts.map((co) => co.id)) + 1,
          name: checkoutType === "scango" ? "Scan & Go" : `Caisse ${draft.checkouts.length + 1}`,
          type: checkoutType,
          access: nearestWalkable(draft.grid, x, y),
          marker: { x, y },
          open: true,
        });
      }
    }
  }

  function paint(x, y) {
    applyCell(x, y);
    saveDraft();
    renderAll();
  }

  // --- Outils ---
  body.querySelectorAll(".tool-btn").forEach((btn) =>
    btn.addEventListener("click", () => {
      tool = btn.dataset.tool;
      body.querySelectorAll(".tool-btn").forEach((b) => b.classList.toggle("active", b === btn));
    })
  );
  body.querySelector("#le-checkout-type").addEventListener("change", (e) => {
    checkoutType = e.target.value;
  });

  // --- Canvas ---
  const RECT_TOOLS = ["aisle", "shelf", "erase"];
  canvas.addEventListener("pointerdown", (e) => {
    const cell = cellFromEvent(e);
    if (!cell) return;
    painting = true;
    try { canvas.setPointerCapture?.(e.pointerId); } catch { /* pointeur synthétique */ }
    if (RECT_TOOLS.includes(tool)) {
      dragStart = { ...cell };
      dragRect = { x0: cell.x, y0: cell.y, x1: cell.x, y1: cell.y };
      draw();
    } else {
      lastPainted = key(cell.x, cell.y);
      paint(cell.x, cell.y);
    }
  });
  canvas.addEventListener("pointermove", (e) => {
    const cell = cellFromEvent(e);
    hover = cell;
    if (dragRect && cell) {
      dragRect.x1 = cell.x;
      dragRect.y1 = cell.y;
      draw();
      return;
    }
    const changed = !cell || !lastPainted || key(cell.x, cell.y) !== lastPainted;
    if (cell && painting && changed && tool === "checkout") {
      lastPainted = key(cell.x, cell.y);
      paint(cell.x, cell.y);
    } else {
      draw();
    }
  });
  const stopPaint = () => {
    if (dragRect) {
      const x0 = Math.min(dragRect.x0, dragRect.x1);
      const x1 = Math.max(dragRect.x0, dragRect.x1);
      const y0 = Math.min(dragRect.y0, dragRect.y1);
      const y1 = Math.max(dragRect.y0, dragRect.y1);
      const savedTool = tool;
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) applyCell(x, y);
      }
      tool = savedTool;
      dragRect = null;
      dragStart = null;
      saveDraft();
      renderAll();
    }
    painting = false;
    lastPainted = null;
  };
  canvas.addEventListener("pointerup", stopPaint);
  canvas.addEventListener("pointercancel", stopPaint);
  canvas.addEventListener("pointerleave", () => { hover = null; stopPaint(); draw(); });

  // --- Rayons ---
  body.querySelector("#le-add-rayon").addEventListener("click", () => {
    const id = Math.max(-1, ...draft.rayons.map((r) => Number(r.id))) + 1;
    draft.rayons.push({
      id,
      code: `R${id}`,
      name: `Rayon ${draft.rayons.length + 1}`,
      icon: "🏷️",
      aisle: `Allée ${String.fromCharCode(65 + (draft.rayons.length % 26))}`,
      color: COLORS[draft.rayons.length % COLORS.length],
    });
    selectedRayonId = id;
    tool = "shelf";
    body.querySelector('[data-tool="shelf"]').click();
    saveDraft();
    renderAll();
  });
  rayonsEl.addEventListener("click", (e) => {
    const rm = e.target.closest("[data-remove-rayon]");
    if (rm) {
      const id = Number(rm.dataset.removeRayon);
      draft.rayons = draft.rayons.filter((r) => r.id !== id);
      Object.keys(draft.assignments).forEach((k) => {
        if (Number(draft.assignments[k]) === id) delete draft.assignments[k];
      });
      if (selectedRayonId === id) selectedRayonId = draft.rayons[0]?.id ?? 0;
      saveDraft(); renderAll();
      return;
    }
    const row = e.target.closest("[data-rayon]");
    if (row && !e.target.matches("input,button")) {
      selectedRayonId = Number(row.dataset.rayon);
      tool = "shelf";
      body.querySelector('[data-tool="shelf"]').click();
      renderAll();
    }
  });
  rayonsEl.addEventListener("input", (e) => {
    const row = e.target.closest("[data-rayon]");
    if (!row || !e.target.dataset.field) return;
    const r = draft.rayons.find((rr) => rr.id === Number(row.dataset.rayon));
    if (r) { r[e.target.dataset.field] = e.target.value; saveDraft(); }
  });

  // --- Caisses ---
  body.querySelector("#le-add-checkout").addEventListener("click", () => {
    let spot = null;
    for (let y = 0; y < draft.grid.length && !spot; y++) {
      for (let x = 0; x < draft.grid[0].length; x++) {
        if (draft.grid[y][x] === 2 && !draft.checkouts.some((co) => co.marker.x === x && co.marker.y === y)) {
          spot = { x, y }; break;
        }
      }
    }
    if (!spot) {
      for (let y = draft.grid.length - 1; y >= 0 && !spot; y--) {
        for (let x = 0; x < draft.grid[0].length; x++) {
          if (draft.grid[y][x] === 0) { spot = { x, y }; break; }
        }
      }
    }
    if (!spot) { toast("Aucune cellule disponible"); return; }
    draft.grid[spot.y][spot.x] = 2;
    draft.checkouts.push({
      id: Math.max(0, ...draft.checkouts.map((co) => co.id)) + 1,
      name: checkoutType === "scango" ? "Scan & Go" : `Caisse ${draft.checkouts.length + 1}`,
      type: checkoutType,
      access: nearestWalkable(draft.grid, spot.x, spot.y),
      marker: { ...spot },
      open: true,
    });
    saveDraft(); renderAll();
  });
  checkoutsEl.addEventListener("click", (e) => {
    const rm = e.target.closest("[data-remove-checkout]");
    if (!rm) return;
    const id = Number(rm.dataset.removeCheckout);
    const co = draft.checkouts.find((c) => c.id === id);
    if (co && draft.grid[co.marker.y]?.[co.marker.x] === 2) draft.grid[co.marker.y][co.marker.x] = 0;
    draft.checkouts = draft.checkouts.filter((c) => c.id !== id);
    saveDraft(); renderAll();
  });
  checkoutsEl.addEventListener("input", (e) => {
    if (e.target.dataset.field !== "name") return;
    const co = draft.checkouts.find((c) => c.id === Number(e.target.dataset.checkoutId));
    if (co) { co.name = e.target.value; saveDraft(); }
  });
  checkoutsEl.addEventListener("change", (e) => {
    if (!e.target.dataset.checkoutTypeId) return;
    const co = draft.checkouts.find((c) => c.id === Number(e.target.dataset.checkoutTypeId));
    if (co) { co.type = e.target.value; saveDraft(); draw(); }
  });

  // --- Métadonnées / taille ---
  body.querySelector("#le-name").addEventListener("input", (e) => { draft.meta.name = e.target.value; saveDraft(); });
  body.querySelector("#le-brand").addEventListener("input", (e) => { draft.meta.brand = e.target.value; saveDraft(); });
  body.querySelector("#le-cellm").addEventListener("input", (e) => {
    const n = Number(e.target.value);
    if (Number.isFinite(n) && n >= 0.4 && n <= 6) {
      draft.meta.cellMeters = Math.round(n * 1000) / 1000;
      saveDraft();
    }
    renderScale();
  });
  body.querySelector("#le-resize").addEventListener("click", () => {
    const w = Math.min(60, Math.max(6, Number(body.querySelector("#le-width").value) || 24));
    const h = Math.min(40, Math.max(6, Number(body.querySelector("#le-height").value) || 18));
    const next = emptyGrid(w, h);
    for (let y = 0; y < Math.min(h, draft.grid.length); y++) {
      for (let x = 0; x < Math.min(w, draft.grid[0].length); x++) next[y][x] = draft.grid[y][x];
    }
    draft.grid = next;
    Object.keys(draft.assignments).forEach((k) => {
      const [x, y] = k.split(",").map(Number);
      if (x >= w || y >= h) delete draft.assignments[k];
    });
    draft.checkouts = draft.checkouts.filter((co) => co.marker.x < w && co.marker.y < h && co.access.x < w && co.access.y < h);
    if (draft.entrance && (draft.entrance.x >= w || draft.entrance.y >= h)) {
      draft.entrance = nearestWalkable(draft.grid, w - 1, h - 1);
      if (draft.grid[draft.entrance.y]?.[draft.entrance.x] !== 0) draft.entrance = null;
    }
    saveDraft(); renderAll();
    toast(`Plan redimensionné : ${w} × ${h}`);
  });
  body.querySelector("#le-preset").addEventListener("click", () => {
    if (!confirm("Générer un plan de supermarché type ? Le dessin actuel sera remplacé dans l'éditeur.")) return;
    const w = 24, h = 18;
    const grid = emptyGrid(w, h);
    const racks = [3, 8, 13, 18];
    const rayons = [];
    const defaults = [
      ["Fruits & Légumes", "🥬", "Allée A"], ["Boulangerie", "🥖", "Allée A"],
      ["Crémerie & Frais", "🥛", "Allée B"], ["Boucherie & Traiteur", "🍗", "Allée B"],
      ["Épicerie salée", "🍝", "Allée C"], ["Épicerie sucrée", "🍫", "Allée C"],
      ["Boissons", "🥤", "Allée D"], ["Hygiène & Entretien", "🧴", "Allée D"],
    ];
    racks.forEach((bx, i) => {
      [3, 4, 5, 10, 11, 12].forEach((y) => { grid[y][bx] = 1; grid[y][bx + 1] = 1; });
      const top = draft.rayons[i * 2] || {};
      const bottom = draft.rayons[i * 2 + 1] || {};
      rayons.push({
        id: i * 2, code: `R${i * 2}`,
        name: top.name || defaults[i * 2][0], icon: top.icon || defaults[i * 2][1],
        aisle: top.aisle || defaults[i * 2][2], color: COLORS[(i * 2) % COLORS.length],
        bounds: { xMin: bx, xMax: bx + 1, yMin: 3, yMax: 5 },
      });
      rayons.push({
        id: i * 2 + 1, code: `R${i * 2 + 1}`,
        name: bottom.name || defaults[i * 2 + 1][0], icon: bottom.icon || defaults[i * 2 + 1][1],
        aisle: bottom.aisle || defaults[i * 2 + 1][2], color: COLORS[(i * 2 + 1) % COLORS.length],
        bounds: { xMin: bx, xMax: bx + 1, yMin: 10, yMax: 12 },
      });
    });
    const checkoutXs = [4, 8, 12, 16, 20];
    checkoutXs.forEach((x) => { for (let xx = x - 1; xx <= x + 1; xx++) grid[h - 2][xx] = 2; });
    const checkouts = checkoutXs.map((x, i) => ({
      id: i + 1,
      name: i === checkoutXs.length - 1 ? "Scan & Go" : `Caisse ${i + 1}`,
      type: i === checkoutXs.length - 1 ? "scango" : "standard",
      marker: { x, y: h - 2 }, access: { x, y: h - 3 }, open: true,
    }));
    draft = normalizeLayout({
      meta: { name: draft.meta.name, brand: draft.meta.brand, cellMeters: draft.meta.cellMeters },
      grid, entrance: { x: 1, y: h - 1 }, rayons, checkouts,
    });
    selectedRayonId = 0;
    tool = "select";
    body.querySelector('[data-tool="select"]').click();
    body.querySelector("#le-name").value = draft.meta.name;
    body.querySelector("#le-brand").value = draft.meta.brand;
    body.querySelector("#le-width").value = w;
    body.querySelector("#le-height").value = h;
    saveDraft(); renderAll();
    toast("Plan type généré — ajustez-le puis appliquez-le");
  });

  body.querySelector("#le-new").addEventListener("click", () => {
    if (!confirm("Créer un plan vide ? Le dessin actuel sera remplacé dans l'éditeur.")) return;
    draft = normalizeLayout({
      meta: { name: draft.meta.name, brand: draft.meta.brand, cellMeters: draft.meta.cellMeters },
      grid: emptyGrid(draft.grid[0].length, draft.grid.length),
      entrance: { x: 1, y: draft.grid.length - 1 },
      rayons: draft.rayons.map(({ color, ...r }) => r),
    });
    selectedRayonId = draft.rayons[0]?.id ?? 0;
    tool = "select";
    body.querySelector('[data-tool="select"]').click();
    body.querySelector("#le-width").value = draft.grid[0].length;
    body.querySelector("#le-height").value = draft.grid.length;
    saveDraft(); renderAll();
  });

  // --- Import / export ---
  const jsonText = () => JSON.stringify(serialize(draft), null, 2);
  body.querySelector("#le-export").addEventListener("click", () => {
    const blob = new Blob([jsonText()], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `smartway-plan-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast("Plan exporté en JSON");
  });
  body.querySelector("#le-copy").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(jsonText());
      toast("JSON copié dans le presse-papier");
    } catch {
      window.prompt("Copiez le JSON du plan :", jsonText());
    }
  });
  body.querySelector("#le-file").addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const raw = JSON.parse(await file.text());
      draft = normalizeLayout(raw);
      selectedRayonId = draft.rayons[0]?.id ?? 0;
      body.querySelector("#le-name").value = draft.meta.name;
      body.querySelector("#le-brand").value = draft.meta.brand;
      body.querySelector("#le-width").value = draft.grid[0].length;
      body.querySelector("#le-height").value = draft.grid.length;
      saveDraft(); renderAll();
      toast("Plan importé dans l'éditeur");
    } catch (err) {
      toast("JSON invalide : " + err.message);
    }
    e.target.value = "";
  });

  // --- Application au magasin ---
  body.querySelector("#le-apply").addEventListener("click", async (e) => {
    const { errors } = validate(draft);
    if (errors.length) { toast("Corrigez les erreurs avant d'appliquer le plan"); return; }
    if (!confirm("Appliquer ce circuit au magasin ? Le plan actuel sera remplacé.")) return;

    // Sécurise les accès de caisses devenus obstacles pendant l'édition.
    draft.checkouts.forEach((co) => {
      if (draft.grid[co.access.y]?.[co.access.x] !== 0) {
        co.access = nearestWalkable(draft.grid, co.marker.x, co.marker.y);
      }
    });

    const btn = e.currentTarget;
    btn.disabled = true;
    btn.textContent = "Application…";
    try {
      await api.importLayout(serialize(draft));
      if (body.querySelector("#le-reposition").checked) {
        const catalog = await api.exportProducts();
        await api.importProducts({
          mode: "merge",
          products: catalog.products.map(({ shelf, access, ...p }) => p),
        });
      }
      try { localStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ }
      state.bootstrap = null;
      ctx.bootstrap = null;
      ctx.refreshNav();
      api.bootstrap()
        .then((b) => { state.bootstrap = b; ctx.bootstrap = b; ctx.refreshNav(); })
        .catch(() => {});
      toast("Circuit appliqué au magasin — le plan est mis à jour");
    } catch (err) {
      toast("Échec de l'import : " + err.message);
    } finally {
      btn.disabled = false;
      btn.textContent = "✓ Appliquer au magasin";
    }
  });

  renderAll();
}
