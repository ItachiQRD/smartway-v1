// Rendu du plan du magasin (canvas) : parcours client et heatmap manager.

const C = {
  floor: "#f7faf6",
  grid: "rgba(14,122,87,0.055)",
  shelf: "#dce8dd",
  shelfEdge: "#bdd2c1",
  shelfTop: "#eef5ee",
  checkout: "#a9bdae",
  scango: "#0e7a57",
  entrance: "#0e7a57",
  path: "#0e7a57",
  stop: "#d4891a",
  stopText: "#14261f",
  text: "#6d7f76",
};

function base(canvas, store, cell) {
  canvas.width = store.width * cell;
  canvas.height = store.height * cell;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = C.floor;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = C.grid;
  ctx.lineWidth = 1;
  for (let x = 0; x <= store.width; x++) {
    ctx.beginPath();
    ctx.moveTo(x * cell, 0);
    ctx.lineTo(x * cell, canvas.height);
    ctx.stroke();
  }
  for (let y = 0; y <= store.height; y++) {
    ctx.beginPath();
    ctx.moveTo(0, y * cell);
    ctx.lineTo(canvas.width, y * cell);
    ctx.stroke();
  }
  return ctx;
}

function shelves(ctx, store, cell, fill) {
  for (let y = 0; y < store.height; y++) {
    for (let x = 0; x < store.width; x++) {
      if (store.grid[y][x] === 1) {
        ctx.fillStyle = fill || C.shelf;
        roundRect(ctx, x * cell + 1, y * cell + 1, cell - 2, cell - 2, 5);
        ctx.fill();
        if (!fill) {
          ctx.fillStyle = C.shelfTop;
          roundRect(ctx, x * cell + 3, y * cell + 3, cell - 6, 4, 2);
          ctx.fill();
        }
      }
    }
  }
}

function checkoutsAndEntrance(ctx, store, cell) {
  for (const c of store.checkouts) {
    ctx.fillStyle = c.type === "scango" ? C.scango : C.checkout;
    roundRect(ctx, c.marker.x * cell + 1, c.marker.y * cell + 1, cell - 2, cell - 2, 4);
    ctx.fill();
    ctx.fillStyle = "white";
    ctx.font = `bold ${Math.round(cell * 0.42)}px Inter, Segoe UI`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(c.type === "scango" ? "S" : String(c.id), c.marker.x * cell + cell / 2, c.marker.y * cell + cell / 2);
  }
  const e = store.entrance;
  ctx.fillStyle = C.entrance;
  ctx.beginPath();
  ctx.arc(e.x * cell + cell / 2, e.y * cell + cell / 2, cell / 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "white";
  ctx.font = `bold ${Math.round(cell * 0.3)}px Inter, Segoe UI`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("IN", e.x * cell + cell / 2, e.y * cell + cell / 2);
}

export function drawStore(canvas, store, route, progress) {
  const cell = 26;
  const ctx = base(canvas, store, cell);
  shelves(ctx, store, cell);
  checkoutsAndEntrance(ctx, store, cell);

  if (route?.path?.length > 1) {
    ctx.save();
    ctx.strokeStyle = C.path;
    ctx.lineWidth = 5;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.shadowColor = "rgba(14,122,87,0.28)";
    ctx.shadowBlur = 10;
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    route.path.forEach((p, i) => {
      const cx = p.x * cell + cell / 2;
      const cy = p.y * cell + cell / 2;
      if (i === 0) ctx.moveTo(cx, cy);
      else ctx.lineTo(cx, cy);
    });
    ctx.stroke();
    ctx.setLineDash([]);

    (route.stops || []).forEach((s) => {
      const done = progress?.has(s.id);
      drawStop(ctx, s.access, cell, s.order, done);
    });
    ctx.restore();
  }
}

function drawStop(ctx, pos, cell, num, done) {
  const cx = pos.x * cell + cell / 2;
  const cy = pos.y * cell + cell / 2;
  ctx.fillStyle = done ? C.scango : C.stop;
  ctx.beginPath();
  ctx.arc(cx, cy, cell / 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "white";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = done ? "white" : C.stopText;
  ctx.font = `bold ${Math.round(cell * 0.5)}px Inter, Segoe UI`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(done ? "✓" : String(num), cx, cy);
}

export function drawHeatmap(canvas, store, zones) {
  const cell = 24;
  const ctx = base(canvas, store, cell);

  for (const z of zones) {
    const { xMin, xMax, yMin, yMax } = z.bounds;
    const x = xMin * cell;
    const y = yMin * cell;
    const w = (xMax - xMin + 1) * cell;
    const hgt = (yMax - yMin + 1) * cell;
    const cx = x + w / 2;
    const cy = y + hgt / 2;
    const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, Math.max(w, hgt) / 1.3);
    const col = heatColor(z.intensity ?? 0);
    grad.addColorStop(0, col + "dd");
    grad.addColorStop(1, col + "10");
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w, hgt);
  }

  shelves(ctx, store, cell, "rgba(148,163,184,0.85)");
  checkoutsAndEntrance(ctx, store, cell);

  ctx.font = `bold ${Math.round(cell * 0.5)}px Inter, Segoe UI`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const z of zones) {
    const { xMin, xMax, yMin, yMax } = z.bounds;
    const cx = ((xMin + xMax + 1) / 2) * cell;
    const cy = ((yMin + yMax + 1) / 2) * cell;
    ctx.fillStyle = "rgba(36,49,44,0.82)";
    ctx.beginPath();
    ctx.arc(cx, cy, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "white";
    ctx.fillText(String(z.shoppers), cx, cy);
  }
}

/* --------------------------------------------------------------------------
   Navigation "Waze" : rendu zoomé, itinéraire parcouru / restant et consignes
   -------------------------------------------------------------------------- */
export const RAYON_COLORS = [
  "#cdeeb6", "#f6dcae", "#cfe6fb", "#f7d2c8",
  "#f3dfb6", "#ddcdf3", "#c9ece4", "#d5e0f5",
  "#e3f3c8", "#f8d8e2", "#d6e4ef", "#f2e6c6",
];
const METERS_PER_CELL = 1.3;

function pathIndex(path, pos) {
  if (!pos) return -1;
  return path.findIndex((p) => p.x === pos.x && p.y === pos.y);
}

export function navigationInfo(route, settled) {
  const path = route?.path || [];
  const stops = route?.stops || [];
  if (path.length < 2) return null;
  // Echelle reelle transmise par le serveur (1 case = cellMeters metres).
  const mpc = Number(route?.cellMeters) > 0 ? Number(route.cellMeters) : METERS_PER_CELL;
  const done = stops.filter((s) => settled?.has(s.id));
  let currentIdx = 0;
  done.forEach((s) => {
    const i = pathIndex(path, s.access);
    if (i > currentIdx) currentIdx = i;
  });
  currentIdx = Math.min(currentIdx, path.length - 2);
  const nextStop = stops.find((s) => !settled?.has(s.id)) || null;
  const stopIdx = nextStop ? pathIndex(path, nextStop.access) : -1;
  const targetIdx = stopIdx > currentIdx ? stopIdx : path.length - 1;
  const cells = Math.max(0, targetIdx - currentIdx);
  const meters = Math.round(cells * mpc);
  const totalCells = Math.max(0, path.length - 1);
  const totalMeters = Math.round(totalCells * mpc);
  const walkedMeters = Math.max(0, Math.round(currentIdx * mpc));

  const a = path[currentIdx];
  const b = path[currentIdx + 1];
  const heading = Math.atan2(b.y - a.y, b.x - a.x);

  // Premier virage à venir sur les prochaines cellules (comme un GPS).
  let turn = "Continuez tout droit";
  for (let i = Math.max(1, currentIdx); i < Math.min(path.length - 1, currentIdx + 7); i++) {
    const p0 = path[i - 1], p1 = path[i], p2 = path[i + 1];
    const cross = (p1.x - p0.x) * (p2.y - p1.y) - (p1.y - p0.y) * (p2.x - p1.x);
    if (cross > 0.35) { turn = "Tournez à gauche"; break; }
    if (cross < -0.35) { turn = "Tournez à droite"; break; }
  }
  const instruction = !nextStop
    ? "Direction la caisse"
    : cells <= 2
      ? `Vous y êtes · ${nextStop.rayon}`
      : turn;

  return {
    currentIdx, targetIdx, cells, meters, totalCells, totalMeters, walkedMeters,
    cellMeters: mpc, heading, turn, instruction,
    nextStop, current: { ...a },
    remaining: stops.filter((s) => !settled?.has(s.id)).length,
  };
}

function lineThrough(ctx, path, from, to, cell) {
  if (to <= from) return;
  ctx.beginPath();
  for (let i = from; i <= to; i++) {
    const p = path[i];
    const x = (p.x + 0.5) * cell;
    const y = (p.y + 0.5) * cell;
    if (i === from) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
}

export function drawNavigation(canvas, store, route, settled, opts = {}) {
  const cell = opts.cell || 30;
  const W = opts.width || canvas.clientWidth || 560;
  const H = opts.height || canvas.clientHeight || 420;
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  canvas.style.width = `${W}px`;
  canvas.style.height = `${H}px`;
  const ctx = canvas.getContext("2d");
  ctx.scale(dpr, dpr);
  ctx.fillStyle = "#edf3ed";
  ctx.fillRect(0, 0, W, H);

  const info = opts.info || navigationInfo(route, settled);
  const worldW = store.width * cell;
  const worldH = store.height * cell;
  const fit = Math.min(W / worldW, H / worldH) * 0.94;
  const zoom = opts.zoom || fit;
  const wanted = opts.center || (info
    ? { x: (info.current.x + 0.5) * cell, y: (info.current.y + 0.5) * cell }
    : { x: worldW / 2, y: worldH / 2 });
  // Le cadre ne doit jamais sortir du magasin : sinon on voit du vide.
  const halfW = W / 2 / zoom;
  const halfH = H / 2 / zoom;
  const clamp = (v, half, size) => (size <= half * 2 ? size / 2 : Math.min(size - half, Math.max(half, v)));
  const center = {
    x: clamp(wanted.x, halfW, worldW),
    y: clamp(wanted.y, halfH, worldH),
  };

  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.scale(zoom, zoom);
  ctx.translate(-center.x, -center.y);

  // Sol, trame et murs.
  ctx.fillStyle = "#f9fbf8";
  ctx.fillRect(0, 0, worldW, worldH);
  ctx.strokeStyle = "rgba(14,122,87,0.05)";
  ctx.lineWidth = 1 / zoom;
  for (let x = 0; x <= store.width; x++) {
    ctx.beginPath(); ctx.moveTo(x * cell, 0); ctx.lineTo(x * cell, worldH); ctx.stroke();
  }
  for (let y = 0; y <= store.height; y++) {
    ctx.beginPath(); ctx.moveTo(0, y * cell); ctx.lineTo(worldW, y * cell); ctx.stroke();
  }
  ctx.strokeStyle = "#b7cbbc";
  ctx.lineWidth = 5 / zoom;
  ctx.strokeRect(2 / zoom, 2 / zoom, worldW - 4 / zoom, worldH - 4 / zoom);

  const rayonColor = new Map((store.rayons || []).map((r, i) => [r.id, RAYON_COLORS[i % RAYON_COLORS.length]]));
  const isShelf = (x, y) => store.grid[y]?.[x] === 1;

  // Étageres : blocs compacts avec bordures uniquement sur le pourtour.
  for (let y = 0; y < store.height; y++) {
    for (let x = 0; x < store.width; x++) {
      const v = store.grid[y][x];
      if (v === 0) continue;
      const px = x * cell, py = y * cell;
      if (v === 2) {
        ctx.fillStyle = "#c6d6c9";
        roundRect(ctx, px + 1, py + 1, cell - 2, cell - 2, 3 / zoom);
        ctx.fill();
      } else {
        const rid = shelfRayon(store, x, y);
        ctx.fillStyle = rayonColor.get(rid) || "#d9e6da";
        ctx.fillRect(px, py, cell, cell);
        ctx.fillStyle = "rgba(255,255,255,0.35)";
        ctx.fillRect(px + 1 / zoom, py + 1 / zoom, cell - 2 / zoom, 3 / zoom);
      }
    }
  }
  ctx.strokeStyle = "rgba(20,38,31,0.16)";
  ctx.lineWidth = 1.4 / zoom;
  for (let y = 0; y < store.height; y++) {
    for (let x = 0; x < store.width; x++) {
      if (!isShelf(x, y)) continue;
      const px = x * cell, py = y * cell;
      const rid = String(shelfRayon(store, x, y));
      const nb = (dx, dy) => String(shelfRayon(store, x + dx, y + dy)) === rid && isShelf(x + dx, y + dy);
      ctx.beginPath();
      if (!nb(0, -1)) { ctx.moveTo(px, py); ctx.lineTo(px + cell, py); }
      if (!nb(0, 1)) { ctx.moveTo(px, py + cell); ctx.lineTo(px + cell, py + cell); }
      if (!nb(-1, 0)) { ctx.moveTo(px, py); ctx.lineTo(px, py + cell); }
      if (!nb(1, 0)) { ctx.moveTo(px + cell, py); ctx.lineTo(px + cell, py + cell); }
      ctx.stroke();
    }
  }

  // Noms de rayons sur les blocs.
  const showLabels = opts.labels !== false;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  if (showLabels) (store.rayons || []).forEach((r) => {
    const b = r.bounds;
    if (!b) return;
    const wCells = b.xMax - b.xMin + 1;
    const hCells = b.yMax - b.yMin + 1;
    if (wCells < 2 || hCells < 1) return;
    const cx = ((b.xMin + b.xMax + 1) / 2) * cell;
    const cy = ((b.yMin + b.yMax + 1) / 2) * cell;
    const label = String(r.name).split(" ")[0].slice(0, 9);
    ctx.font = `800 ${Math.max(7, 9 / zoom)}px Inter, sans-serif`;
    const tw = ctx.measureText(label).width;
    ctx.fillStyle = "rgba(255,255,255,0.78)";
    roundRect(ctx, cx - tw / 2 - 4 / zoom, cy - 7 / zoom, tw + 8 / zoom, 14 / zoom, 5 / zoom);
    ctx.fill();
    ctx.fillStyle = "#2b4036";
    ctx.fillText(label, cx, cy);
  });

  // Allées étiquetées A, B, C…
  const aisleCols = [];
  for (let x = 0; x < store.width; x++) {
    if (store.grid[1]?.[x] === 0 && store.grid[2]?.[x] === 0) aisleCols.push(x);
  }
  const groups = [];
  aisleCols.forEach((x) => {
    const last = groups[groups.length - 1];
    if (last && x === last[last.length - 1] + 1) last.push(x);
    else groups.push([x]);
  });
  groups.slice(0, 12).forEach((g, i) => {
    if (g.length < 1) return;
    const cx = ((g[0] + g[g.length - 1] + 1) / 2) * cell;
    ctx.fillStyle = "rgba(14,122,87,0.09)";
    roundRect(ctx, cx - 7 / zoom, 3 / zoom, 14 / zoom, 14 / zoom, 5 / zoom);
    ctx.fill();
    ctx.fillStyle = "#0e7a57";
    ctx.font = `800 ${Math.max(7, 9 / zoom)}px Inter, sans-serif`;
    ctx.fillText(String.fromCharCode(65 + i), cx, 10 / zoom);
  });

  // Caisses.
  (store.checkouts || []).forEach((c, i) => {
    if (!c.marker) return;
    const cx = (c.marker.x + 0.5) * cell;
    const cy = (c.marker.y + 0.5) * cell;
    ctx.fillStyle = c.type === "scango" ? "#0e7a57" : "#78907f";
    roundRect(ctx, cx - cell * 0.42, cy - cell * 0.42, cell * 0.84, cell * 0.84, 5 / zoom);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.font = `800 ${Math.max(8, 10 / zoom)}px Inter, sans-serif`;
    ctx.fillText(c.type === "scango" ? "S" : String(i + 1), cx, cy);
  });

  // Entrée.
  const e = store.entrance;
  if (e) {
    const cx = (e.x + 0.5) * cell, cy = (e.y + 0.5) * cell;
    ctx.fillStyle = "#0e7a57";
    ctx.beginPath(); ctx.arc(cx, cy, cell * 0.46, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#bff264";
    ctx.font = `800 ${Math.max(7, 8 / zoom)}px Inter, sans-serif`;
    ctx.fillText("IN", cx, cy);
  }

  // Itinéraire : parte parcourue en gris, reste en vert avec flèches.
  const path = route?.path || [];
  if (path.length > 1 && info) {
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "rgba(109,127,118,0.4)";
    ctx.lineWidth = 4 / zoom;
    ctx.setLineDash([3 / zoom, 6 / zoom]);
    lineThrough(ctx, path, 0, info.currentIdx, cell);
    ctx.setLineDash([]);

    ctx.save();
    ctx.shadowColor = "rgba(14,122,87,0.35)";
    ctx.shadowBlur = 9 / zoom;
    ctx.strokeStyle = "#0e7a57";
    ctx.lineWidth = 5.5 / zoom;
    lineThrough(ctx, path, info.currentIdx, path.length - 1, cell);
    ctx.restore();

    ctx.strokeStyle = "rgba(255,255,255,0.95)";
    ctx.lineWidth = 2 / zoom;
    for (let i = info.currentIdx + 2; i < path.length - 1; i += 3) {
      const p = path[i], q = path[i + 1];
      const ang = Math.atan2(q.y - p.y, q.x - p.x);
      ctx.save();
      ctx.translate((p.x + 0.5) * cell, (p.y + 0.5) * cell);
      ctx.rotate(ang);
      const s = 4 / zoom;
      ctx.beginPath();
      ctx.moveTo(-s, -s); ctx.lineTo(s, 0); ctx.lineTo(-s, s);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Arrêts.
  (route?.stops || []).forEach((s) => {
    const done = settled?.has(s.id);
    const next = info?.nextStop?.id === s.id;
    const cx = (s.access.x + 0.5) * cell, cy = (s.access.y + 0.5) * cell;
    if (next) {
      ctx.fillStyle = "rgba(212,137,26,0.18)";
      ctx.beginPath(); ctx.arc(cx, cy, cell * 0.72, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = done ? "#0e7a57" : next ? "#d4891a" : "#fdfdfb";
    ctx.beginPath(); ctx.arc(cx, cy, cell * (next ? 0.48 : 0.4), 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = done ? "#fff" : "#d4891a";
    ctx.lineWidth = 2 / zoom;
    ctx.stroke();
    ctx.fillStyle = done || next ? "#fff" : "#14261f";
    ctx.font = `800 ${Math.max(8, 10 / zoom)}px Inter, sans-serif`;
    ctx.fillText(done ? "✓" : String(s.order), cx, cy);
  });

  // Position actuelle (un repère discret ; le marqueur animé est en DOM).
  if (info) {
    const cx = (info.current.x + 0.5) * cell, cy = (info.current.y + 0.5) * cell;
    ctx.fillStyle = "#0e7a57";
    ctx.beginPath(); ctx.arc(cx, cy, cell * 0.28, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 2.5 / zoom;
    ctx.stroke();
  }

  ctx.restore();
  return { zoom, center, info, cell, width: W, height: H };
}

function shelfRayon(store, x, y) {
  // Les rayons ne portent pas encore leur id dans la grille : on déduit
  // l'appartenance depuis bounds (ordre = priorité).
  const r = (store.rayons || []).find((ray) => ray.bounds &&
    x >= ray.bounds.xMin && x <= ray.bounds.xMax &&
    y >= ray.bounds.yMin && y <= ray.bounds.yMax);
  return r?.id ?? "x";
}

function heatColor(t) {
  const stops = [
    [47, 127, 208],
    [14, 122, 87],
    [212, 137, 26],
    [216, 75, 75],
  ];
  const x = Math.max(0, Math.min(1, t)) * (stops.length - 1);
  const i = Math.floor(x);
  const f = x - i;
  const a = stops[i];
  const b = stops[Math.min(i + 1, stops.length - 1)];
  const c = a.map((v, k) => Math.round(v + (b[k] - v) * f));
  return `#${c.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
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
