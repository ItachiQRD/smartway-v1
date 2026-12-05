// Espace CLIENT : accueil, recherche, detail produit, liste de courses,
// parcours optimise, panier, caisses, demande d'aide.

import { api } from "./api.js";
import { h, money, toast, escapeHtml, statusClass, statusLabel, qtyLabel } from "./ui.js";
import {
  state,
  cartItems,
  cartCount,
  cartTotal,
  cartSavings,
  addToCart,
  setQty,
  removeFromCart,
  replaceInCart,
  setRoute,
  markRouteProgress,
  skipRouteStop,
  isStopSettled,
  clearClientState,
} from "./state.js";
import { drawNavigation, navigationInfo } from "./map.js";

// Miniatures produit : pastilles colorées + icône, comme dans une appli courses.
const THUMBS = {
  0: ["🥬", "#e6f7d7", "#c8edb4"],
  1: ["🥖", "#fff0d8", "#f9dda8"],
  2: ["🥛", "#e4f3ff", "#c6e7fb"],
  3: ["🍗", "#ffe8e2", "#ffd0c4"],
  4: ["🍝", "#fff0d8", "#f6d9ab"],
  5: ["🍫", "#efe6ff", "#dccdf8"],
  6: ["🥤", "#e2f5f2", "#c3e9e3"],
  7: ["🧴", "#e8f0ff", "#ccdff9"],
};
function thumb(p, size = 48) {
  let key = p?.rayonId;
  if (key == null) {
    const n = `${p?.rayon || ""} ${p?.name || ""}`.toLowerCase();
    if (/fruit|légum|banane|pomme|tomate|salade/.test(n)) key = 0;
    else if (/boulang|pain|croissant|baguette|brioche/.test(n)) key = 1;
    else if (/crémer|lait|yaourt|beurre|oeuf/.test(n)) key = 2;
    else if (/bouch|poulet|jambon|saumon/.test(n)) key = 3;
    else if (/salée|pâte|penne|riz|huile|sauce/.test(n)) key = 4;
    else if (/sucr|chocolat|café|céréale|confiture/.test(n)) key = 5;
    else if (/boisson|eau|jus|soda|cola/.test(n)) key = 6;
    else key = 7;
  }
  const [emoji, a, b] = THUMBS[key] || THUMBS[7];
  return `<span class="p-thumb" style="width:${size}px;height:${size}px;font-size:${Math.round(size * 0.46)}px;--thumb-a:${a};--thumb-b:${b}">${emoji}</span>`;
}

function statusTag(p) {
  if (p.status === "rupture" || p.inStock === false) return `<span class="tag rupture">Rupture</span>`;
  if (p.status === "bas") return `<span class="tag bas">Stock faible</span>`;
  return `<span class="tag ok">En stock</span>`;
}

function priceHtml(p) {
  if (p.promo) {
    return `<span class="price"><span class="old">${money(p.promo.oldPrice)}</span>${money(p.price)}</span>`;
  }
  return `<span class="price">${money(p.price)}</span>`;
}

function productRow(p, opts = {}) {
  const inCart = state.cart.has(p.id);
  return `
    <div class="row-item" data-product="${p.id}">
      ${thumb(p)}
      <div class="grow" data-open="${p.id}" style="cursor:pointer">
        <div class="title">${escapeHtml(p.name)} ${p.promo ? `<span class="tag promo">-${p.promo.percent}%</span>` : ""}</div>
        <div class="meta">${escapeHtml(p.brand)} · ${escapeHtml(p.rayon)} · ${escapeHtml(p.aisle)}</div>
      </div>
      <div style="text-align:right">${priceHtml(p)}<div>${statusTag(p)}</div></div>
      ${opts.noAdd ? "" : `<button class="icon-btn" data-add="${p.id}" aria-label="Ajouter ${escapeHtml(p.name)}" ${inCart ? "disabled" : ""}>${inCart ? "✓" : "+"}</button>`}
    </div>`;
}

// Barre d'actions de navigation (retour, liste, panier, parcours).
const BACK = {
  search: "home",
  product: "search",
  list: "home",
  parcours: "list",
  caisses: "parcours",
  aide: "parcours",
};

function actionsBar() {
  const n = cartCount();
  return `
    <div class="page-actions">
      <button class="btn btn-ghost btn-sm" data-act="back">← Retour</button>
      <span class="spacer"></span>
      <button class="btn btn-secondary btn-sm" data-act="search">Recherche</button>
      <button class="btn btn-secondary btn-sm" data-act="list">Ma liste${n ? ` (${n})` : ""}</button>
      <button class="btn btn-primary btn-sm" data-act="parcours">Parcours</button>
    </div>`;
}

function bindActions(scope, ctx, here) {
  scope.querySelectorAll(".page-actions [data-act]").forEach((b) =>
    b.addEventListener("click", () => {
      const a = b.dataset.act;
      if (a === "back") return ctx.navigate(BACK[here] || "home");
      if (a === "parcours") return state.route ? ctx.navigate("parcours") : launchRoute(ctx);
      ctx.navigate(a);
    })
  );
}

// ---------- ACCUEIL ----------
async function renderHome(body, ctx) {
  const promos = ctx.bootstrap?.promotions || [];

  function draw() {
    const route = state.route;
    body.innerHTML = `
      <div class="welcome-card">
        <div class="welcome-copy">
          <span class="welcome-kicker">Votre course, intelligente</span>
          <h2>Bonjour ${escapeHtml(ctx.session.name)} <span class="wave">👋</span></h2>
          <p>Votre liste devient un itinéraire. On vous guide rayon par rayon, jusqu'à la caisse la plus rapide.</p>
          <div class="welcome-actions">
            <button class="btn btn-primary" id="go-list">Créer ma liste</button>
            <button class="btn btn-secondary" id="go-route">Lancer mon parcours</button>
          </div>
        </div>
        <div class="welcome-art" aria-hidden="true">
          <span class="art-orbit"></span>
          <span class="art-chip a">${thumb({ rayonId: 0 }, 62)}</span>
          <span class="art-chip b">${thumb({ rayonId: 2 }, 56)}</span>
          <span class="art-chip c">${thumb({ rayonId: 6 }, 52)}</span>
          <span class="art-route">
            <svg viewBox="0 0 120 90" fill="none"><path d="M10 70 C35 70 30 25 58 25 S88 62 110 18" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-dasharray="7 8"/><circle cx="10" cy="70" r="6" fill="currentColor"/><circle cx="110" cy="18" r="7" fill="currentColor"/></svg>
          </span>
        </div>
      </div>
      <div class="grid cols-3" style="margin-bottom:18px">
        <div class="kpi"><div class="k-label">Parcours estimé</div><div class="k-value">${route ? route.estimate.totalMinutes : "—"} <span style="font-size:15px">${route ? "min" : ""}</span></div><div class="k-sub">${route ? `${route.stops.length} arrêts · ${route.distanceMeters} m` : "Créez votre liste"}</div></div>
        <div class="kpi"><div class="k-label">Budget estimé</div><div class="k-value">${money(cartTotal())}</div><div class="k-sub">${qtyLabel(cartCount())}</div></div>
        <div class="kpi"><div class="k-label">Économies promos</div><div class="k-value" style="color:var(--green-700)">${money(cartSavings())}</div><div class="k-sub">${promos.length} promotions en cours</div></div>
      </div>
      <div class="card">
        <h3>Promotions du moment <span class="tag promo">Offres de la semaine</span></h3>
        <div class="list">
          ${promos.length ? promos.map((p) => {
            const inCart = state.cart.has(p.id);
            return `
            <div class="row-item">
              ${thumb(p, 44)}
              <div class="grow"><div class="title">${escapeHtml(p.name)} <span class="tag promo">-${p.percent}%</span></div><div class="meta">${escapeHtml(p.brand)} · ${escapeHtml(p.rayon)}</div></div>
              <span class="price"><span class="old">${money(p.oldPrice)}</span>${money(p.price)}</span>
              <button class="icon-btn" data-add="${p.id}" aria-label="Ajouter ${escapeHtml(p.name)}" ${inCart ? "disabled" : ""}>${inCart ? "✓" : "+"}</button>
            </div>`;
          }).join("") : `<p class="empty">Aucune promotion.</p>`}
        </div>
      </div>`;
    body.querySelector("#go-list").addEventListener("click", () => ctx.navigate("list"));
    body.querySelector("#go-route").addEventListener("click", () => launchRoute(ctx));
    body.querySelectorAll("[data-add]").forEach((b) =>
      b.addEventListener("click", async () => {
        const p = await api.product(Number(b.dataset.add));
        addToCart(p);
        toast(`${p.name} ajouté à la liste`);
        ctx.refreshNav();
        draw();
      })
    );
  }
  draw();
}

// ---------- RECHERCHE ----------
async function renderSearch(body, ctx) {
  const rayons = ctx.bootstrap?.rayons || [];
  body.innerHTML = `
    ${actionsBar()}
    <div class="card" style="margin-bottom:16px">
      <input id="q" type="search" placeholder="Rechercher un produit ou une marque (ex. lait, Danone, Coca)…" />
      <div class="chip-row" style="margin-top:12px" id="rayon-chips">
        <button class="chip active" data-rayon="">Tous</button>
        ${rayons.map((r) => `<button class="chip" data-rayon="${r.id}">${r.icon} ${escapeHtml(r.name)}</button>`).join("")}
      </div>
    </div>
    <div id="results" class="list"></div>`;
  const resultsEl = body.querySelector("#results");
  const qEl = body.querySelector("#q");
  let rayon = "";

  async function run() {
    const items = await api.products({ q: qEl.value.trim(), rayon });
    resultsEl.innerHTML = items.length
      ? items.map((p) => productRow(p)).join("")
      : `<p class="empty">Aucun produit trouvé.</p>`;
    bindRows(resultsEl, ctx);
  }
  qEl.addEventListener("input", run);
  body.querySelectorAll("#rayon-chips .chip").forEach((chip) =>
    chip.addEventListener("click", () => {
      body.querySelectorAll("#rayon-chips .chip").forEach((c) => c.classList.remove("active"));
      chip.classList.add("active");
      rayon = chip.dataset.rayon;
      run();
    })
  );
  bindActions(body, ctx, "search");
  await run();
}

function bindRows(container, ctx) {
  container.querySelectorAll("[data-add]").forEach((b) =>
    b.addEventListener("click", async (e) => {
      e.stopPropagation();
      const p = await api.product(Number(b.dataset.add));
      addToCart(p);
      toast(`${p.name} ajouté`);
      b.disabled = true;
      ctx.refreshNav();
    })
  );
  container.querySelectorAll("[data-open]").forEach((el) =>
    el.addEventListener("click", () => {
      state.selectedProductId = Number(el.dataset.open);
      ctx.navigate("product");
    })
  );
}

// ---------- DETAIL PRODUIT ----------
async function renderProduct(body, ctx) {
  const id = state.selectedProductId;
  if (!id) {
    body.innerHTML = `<div class="banner amber">Aucun produit sélectionné.</div><button class="btn btn-secondary" id="back">← Recherche</button>`;
    body.querySelector("#back").addEventListener("click", () => ctx.navigate("search"));
    return;
  }
  const p = await api.product(id);
  body.innerHTML = `
    ${actionsBar()}
    <div class="product-hero">
      ${thumb(p, 124)}
      <div class="product-hero-info">
        <span class="tag ok">${escapeHtml(p.rayon)} · ${escapeHtml(p.aisle)}</span>
        <h2>${escapeHtml(p.name)} ${p.promo ? `<span class="tag promo">-${p.promo.percent}%</span>` : ""}</h2>
        <p>${escapeHtml(p.brand)} · ${statusTag(p)}</p>
        <div class="product-hero-price">${priceHtml(p)}</div>
      </div>
      <div class="product-hero-cta">
        ${p.inStock
          ? `<button class="btn btn-primary btn-lg btn-block" id="add">+ Ajouter à ma liste</button>`
          : `<span class="tag rupture">Indisponible en rayon</span>`}
      </div>
    </div>
    <div class="card">
      <h3>Informations produit</h3>
      <div class="grid cols-3" style="margin-bottom:16px">
        <div class="kpi"><div class="k-label">Prix</div><div class="k-value" style="font-size:22px">${money(p.price)}</div>${p.promo ? `<div class="k-sub"><span class="old" style="text-decoration:line-through">${money(p.promo.oldPrice)}</span></div>` : ""}</div>
        <div class="kpi"><div class="k-label">Disponibilité</div><div class="k-value" style="font-size:18px">${p.inStock ? "En stock" : "Rupture"}</div><div class="k-sub">${p.stock} en rayon</div></div>
        <div class="kpi"><div class="k-label">Emplacement</div><div class="k-value" style="font-size:18px">${escapeHtml(p.aisle)}</div><div class="k-sub">${escapeHtml(p.rayon)}</div></div>
      </div>
      ${p.promo ? `<div class="banner green">${escapeHtml(p.promo.label)}</div>` : ""}
      ${p.inStock
        ? ""
        : `<div class="banner red">Produit indisponible. Voici des alternatives :</div><div class="list" id="alts">${(p.alternatives || []).map((a) => productRow(a)).join("") || `<p class="empty">Aucune alternative.</p>`}</div>`}
    </div>`;
  bindActions(body, ctx, "product");
  body.querySelector("#add")?.addEventListener("click", () => {
    addToCart(p);
    toast(`${p.name} ajouté à la liste`);
    ctx.refreshNav();
  });
  const alts = body.querySelector("#alts");
  if (alts) bindRows(alts, ctx);
}

// ---------- LISTE DE COURSES ----------
async function renderList(body, ctx) {
  function draw() {
    const items = cartItems();
    if (!items.length) {
      body.innerHTML = `
        <div class="card">
          <p class="empty">Votre liste est vide.</p>
          <p class="meta" style="text-align:center;margin-bottom:12px">1. Cherchez un produit · 2. Ajoutez-le · 3. Lancez le parcours</p>
          <button class="btn btn-primary btn-block" id="to-search">Rechercher des produits</button>
        </div>`;
      body.querySelector("#to-search").addEventListener("click", () => ctx.navigate("search"));
      return;
    }
    // Groupement par rayon.
    const byRayon = {};
    for (const it of items) (byRayon[it.product.rayon] ||= []).push(it);
    const oos = items.filter((it) => !it.product.inStock);

    const promos = (ctx.bootstrap?.promotions || []).filter((p) => !state.cart.has(p.id)).slice(0, 3);
    body.innerHTML = `
      <div class="banner green">Cette liste est votre panier. Le récapitulatif et le paiement simulé se font aux caisses.</div>
      <div class="grid cols-3" style="margin-bottom:16px">
        <div class="kpi"><div class="k-label">Articles</div><div class="k-value">${cartCount()}</div><div class="k-sub">${qtyLabel(cartCount())}</div></div>
        <div class="kpi"><div class="k-label">Total estimé</div><div class="k-value" style="font-size:22px">${money(cartTotal())}</div><div class="k-sub">${cartSavings() ? `− ${money(cartSavings())} en promos` : "Sans promo"}</div></div>
        <div class="kpi"><div class="k-label">Rayons</div><div class="k-value">${Object.keys(byRayon).length}</div></div>
      </div>
      ${oos.length ? `<div class="banner amber">${oos.length} produit(s) indisponible(s). Une alternative peut être proposée.</div>` : ""}
      <div class="list" style="gap:18px">
        ${Object.entries(byRayon).map(([rayon, list]) => `
          <div class="card">
            <h3>${escapeHtml(rayon)}</h3>
            <div class="list">
              ${list.map((it) => `
                <div class="row-item ${it.product.inStock ? "" : ""}">
                  ${thumb(it.product, 44)}
                  <div class="grow">
                    <div class="title">${escapeHtml(it.product.name)} ${it.product.inStock ? "" : `<span class="tag rupture">Rupture</span>`}</div>
                    <div class="meta">${escapeHtml(it.product.brand)} · ${escapeHtml(it.product.aisle)} · ${money(it.product.price)}</div>
                    ${it.product.inStock ? "" : `<button class="btn btn-secondary btn-sm" data-alt="${it.product.id}" style="margin-top:6px">Proposer une alternative</button>`}
                  </div>
                  <div class="qty"><button data-dec="${it.product.id}">−</button><span>${it.qty}</span><button data-inc="${it.product.id}">+</button></div>
                  <button class="icon-btn danger" data-del="${it.product.id}">×</button>
                </div>`).join("")}
            </div>
          </div>`).join("")}
      </div>
      <div class="card" style="margin-top:18px">
        <h3>Suggestions</h3>
        <div class="list">
          ${promos.length ? promos.map((p) => `
            <div class="row-item">${thumb(p, 42)}<div class="grow"><div class="title">${escapeHtml(p.name)} <span class="tag promo">-${p.percent}%</span></div><div class="meta">${escapeHtml(p.brand)}</div></div>
            <span class="price"><span class="old">${money(p.oldPrice)}</span>${money(p.price)}</span>
            <button class="icon-btn" data-suggest="${p.id}" aria-label="Ajouter ${escapeHtml(p.name)}">+</button></div>`).join("") : `<p class="empty">Aucune suggestion.</p>`}
        </div>
      </div>
      <button class="btn btn-primary btn-block" id="launch" style="margin-top:18px;padding:16px">Lancer mon parcours optimisé</button>`;

    body.querySelectorAll("[data-inc]").forEach((b) => b.addEventListener("click", () => { const id = Number(b.dataset.inc); setQty(id, (state.cart.get(id)?.qty || 0) + 1); draw(); ctx.refreshNav(); }));
    body.querySelectorAll("[data-dec]").forEach((b) => b.addEventListener("click", () => { const id = Number(b.dataset.dec); setQty(id, (state.cart.get(id)?.qty || 0) - 1); draw(); ctx.refreshNav(); }));
    body.querySelectorAll("[data-del]").forEach((b) => b.addEventListener("click", () => { removeFromCart(Number(b.dataset.del)); draw(); ctx.refreshNav(); }));
    body.querySelectorAll("[data-alt]").forEach((b) => b.addEventListener("click", async () => {
      const id = Number(b.dataset.alt);
      const detail = await api.product(id);
      const alt = (detail.alternatives || [])[0];
      if (alt) { replaceInCart(id, alt); toast(`Remplacé par ${alt.name}`); draw(); ctx.refreshNav(); }
      else toast("Aucune alternative disponible");
    }));
    body.querySelector("#launch").addEventListener("click", () => launchRoute(ctx));
    body.querySelectorAll("[data-suggest]").forEach((b) => b.addEventListener("click", async () => {
      const p = await api.product(Number(b.dataset.suggest));
      addToCart(p);
      toast(`${p.name} ajouté`);
      draw();
      ctx.refreshNav();
    }));
  }
  draw();
}

async function launchRoute(ctx) {
  const items = cartItems();
  if (!items.length) {
    toast("Ajoutez d'abord des produits à votre liste");
    ctx.navigate("list");
    return;
  }
  try {
    const route = await api.route(items.map((i) => i.product.id));
    setRoute(route);
    ctx.navigate("parcours");
  } catch (err) {
    toast(err.message);
  }
}

// ---------- PARCOURS (navigation guidée) ----------
async function renderParcours(body, ctx) {
  const route = state.route;
  if (!route) {
    body.innerHTML = `${actionsBar()}<div class="card"><p class="empty">Aucun parcours actif.</p><p class="meta" style="text-align:center;margin-bottom:12px">Ajoutez des produits à la liste, puis lancez l'itinéraire.</p><button class="btn btn-primary btn-block" id="go">Créer mon parcours</button></div>`;
    body.querySelector("#go").addEventListener("click", () => ctx.navigate("list"));
    bindActions(body, ctx, "parcours");
    return;
  }
  body.innerHTML = `
    ${actionsBar()}
    <div class="split grid">
      <div>
        <div class="card" id="progress-card"></div>
      </div>
      <div class="card">
        <h3>Plan du magasin <button class="btn btn-primary btn-sm" id="open-nav">🧭 Navigation</button></h3>
        <div class="map-wrap"><canvas class="store" id="canvas"></canvas></div>
        <div class="legend">
          <span><i class="dot" style="background:#0e7a57"></i> Parcours restant</span>
          <span><i class="dot" style="background:#aabbb0"></i> Déjà parcouru</span>
          <span><i class="dot" style="background:#d4891a"></i> Prochain arrêt</span>
          <span><i class="dot" style="background:#cdeeb6"></i> Rayons</span>
        </div>
      </div>
    </div>`;
  const canvas = body.querySelector("#canvas");
  const progressCard = body.querySelector("#progress-card");
  let zoom = 1.5;
  let resizeHandler = null;

  function settledSet() {
    return new Set([...state.routeProgress, ...state.routeSkipped]);
  }

  function directionCard(info, current) {
    if (!info) return "";
    const deg = Math.round((info.heading * 180) / Math.PI) + 90;
    return `
      <div class="nav-hint-card">
        <span class="nav-hint-arrow" style="transform:rotate(${deg}deg)">➤</span>
        <div class="grow">
          <span class="nav-hint-kicker">${current ? `ARRÊT ${current.order} · ${escapeHtml(current.aisle)}` : "DERNIÈRE LIGNE DROITE"}</span>
          <b>${info.instruction}</b>
          <small>${info.meters} m · ${current ? escapeHtml(current.name) : "Caisse recommandée"}</small>
        </div>
      </div>`;
  }

  function redraw() {
    const settled = settledSet();
    const info = navigationInfo(route, settled);
    const stops = route.stops;
    const doneCount = stops.filter((s) => state.routeProgress.has(s.id)).length;
    const skippedCount = stops.filter((s) => state.routeSkipped.has(s.id)).length;
    const remaining = stops.filter((s) => !isStopSettled(s.id)).length;
    const current = stops.find((s) => !isStopSettled(s.id));
    const frac = stops.length ? remaining / stops.length : 0;
    const remainSec = route.estimate.checkoutSeconds + (route.estimate.walkSeconds + route.estimate.pickupSeconds) * frac;

    const w = Math.max(130, (canvas.parentElement?.clientWidth || 320) - 8);
    drawNavigation(canvas, ctx.bootstrap, route, settled, {
      width: w,
      height: Math.max(190, Math.min(320, Math.round(w * 0.75))),
      cell: 30,
      center: { x: (ctx.bootstrap.width * 30) / 2, y: (ctx.bootstrap.height * 30) / 2 },
      info,
    });

    progressCard.innerHTML = `
      <h3>Mon parcours <span class="tag ok">${doneCount}/${stops.length}</span></h3>
      ${directionCard(info, current)}
      <div class="grid cols-2" style="margin-bottom:14px">
        <div class="kpi"><div class="k-label">Temps restant</div><div class="k-value" style="font-size:22px">${Math.max(0, Math.round(remainSec / 60))} min</div></div>
        <div class="kpi"><div class="k-label">Prochain arrêt</div><div class="k-value" style="font-size:16px">${current ? escapeHtml(current.rayon) : "Caisses"}</div><div class="k-sub">${current ? escapeHtml(current.aisle) : skippedCount ? `${skippedCount} passé(s)` : "Direction caisse"}</div></div>
      </div>
      <div class="steps">
        ${stops.map((s) => {
          const done = state.routeProgress.has(s.id);
          const skipped = state.routeSkipped.has(s.id);
          const isCurrent = current && s.id === current.id;
          return `<div class="step ${done ? "done" : ""} ${isCurrent ? "current" : ""}">
            <span class="num">${done ? "✓" : skipped ? "–" : s.order}</span>
            ${thumb(s, 40)}
            <div class="grow"><div class="title">${escapeHtml(s.name)} ${skipped ? `<span class="tag bas">Passé</span>` : ""}</div><div class="meta">${escapeHtml(s.rayon)} · ${escapeHtml(s.aisle)} · ${money(s.price)}</div></div>
            ${!s.inStock ? `<span class="tag rupture">Rupture</span>` : ""}
          </div>`;
        }).join("")}
      </div>
      <div class="grid cols-2" style="margin-top:14px">
        <button class="btn btn-primary" id="found" ${current ? "" : "disabled"}>✓ Produit trouvé</button>
        <button class="btn btn-secondary" id="skip" ${current ? "" : "disabled"}>Passer ce produit</button>
      </div>
      <button class="btn btn-ghost btn-block" id="help" style="margin-top:8px">Demander de l'aide</button>
      <button class="btn btn-secondary btn-block" id="nav-inline" style="margin-top:8px">🧭 Ouvrir la navigation plein écran</button>
      ${!current ? `<button class="btn btn-primary btn-block" id="to-caisses" style="margin-top:8px">Voir les caisses</button>` : ""}`;

    progressCard.querySelector("#found")?.addEventListener("click", () => { if (current) { markRouteProgress(current.id); redraw(); } });
    progressCard.querySelector("#skip")?.addEventListener("click", () => { if (current) { skipRouteStop(current.id); toast(`${current.name} passé — non compté comme trouvé`); redraw(); } });
    progressCard.querySelector("#help")?.addEventListener("click", () => {
      if (current) state.helpProductId = current.id;
      closeNav();
      ctx.navigate("aide");
    });
    progressCard.querySelector("#to-caisses")?.addEventListener("click", () => ctx.navigate("caisses"));
    progressCard.querySelector("#nav-inline")?.addEventListener("click", openNav);
    if (document.querySelector(".nav-overlay")) renderOverlay();
  }

  function closeNav() {
    document.querySelector(".nav-overlay")?.remove();
    if (resizeHandler) window.removeEventListener("resize", resizeHandler);
    resizeHandler = null;
  }

  function renderOverlay() {
    let overlay = document.querySelector(".nav-overlay");
    if (!overlay) {
      overlay = document.createElement("div");
      overlay.className = "nav-overlay";
      document.body.appendChild(overlay);
      if (!resizeHandler) {
        resizeHandler = () => renderOverlay();
        window.addEventListener("resize", resizeHandler);
      }
    }
    const settled = settledSet();
    const info = navigationInfo(route, settled);
    const current = route.stops.find((s) => !isStopSettled(s.id));
    const doneCount = route.stops.filter((s) => state.routeProgress.has(s.id)).length;

    overlay.innerHTML = `
      <div class="nav-shell">
        <header class="nav-header">
          <button class="nav-close" id="nav-close" aria-label="Fermer la navigation">×</button>
          <div class="nav-header-titles">
            <span class="nav-header-kicker">Navigation SmartWay · Paris Centre</span>
            <b>${doneCount}/${route.stops.length} arrêts · ${info?.meters ?? 0} m${info?.totalMeters ? ` · circuit ${info.totalMeters} m` : ""}</b>
          </div>
          <span class="nav-live"><i></i> En direct</span>
        </header>

        <div class="nav-direction">
          <span class="nav-direction-arrow" style="transform:rotate(${Math.round((info?.heading || 0) * 180 / Math.PI) + 90}deg)">➤</span>
          <div class="grow">
            <span class="nav-direction-kicker">${current ? `ARRÊT ${current.order} · ${escapeHtml(current.aisle)}` : "DERNIÈRE LIGNE DROITE"}</span>
            <h2>${info?.instruction || "Suivez le parcours"}</h2>
            <p>${current ? `${escapeHtml(current.name)} · ${escapeHtml(current.rayon)}` : "Caisse recommandée"}</p>
          </div>
          <div class="nav-direction-dist"><b>${info?.meters ?? 0}</b><span>m</span></div>
        </div>

        <div class="nav-map-wrap" id="nav-map-wrap">
          <canvas id="nav-canvas"></canvas>
          <div class="nav-you" id="nav-you"><span class="nav-you-ring"></span><span class="nav-you-arrow" style="transform:rotate(${Math.round((info?.heading || 0) * 180 / Math.PI) + 90}deg)">▲</span></div>
          <div class="nav-zoom">
            <button id="nav-zin" aria-label="Zoomer">+</button>
            <button id="nav-zout" aria-label="Dézoomer">−</button>
            <button id="nav-zcenter" aria-label="Recentrer">⌖</button>
          </div>
          <span class="nav-map-badge">Vous êtes ici</span>
          <div class="nav-mini-wrap">
            <canvas id="nav-mini"></canvas>
            <span>Vue d'ensemble</span>
          </div>
          <div class="nav-target" id="nav-target"><span>➤</span><b></b></div>
        </div>

        <div class="nav-progress">
          <span class="nav-progress-track"><i style="width:${route.stops.length ? (doneCount / route.stops.length) * 100 : 0}%"></i></span>
          <div class="nav-progress-labels">
            ${route.stops.map((s) => `<span class="${state.routeProgress.has(s.id) ? "done" : state.routeSkipped.has(s.id) ? "skip" : ""}">${state.routeProgress.has(s.id) ? "✓" : state.routeSkipped.has(s.id) ? "–" : s.order}</span>`).join("")}
          </div>
        </div>

        <div class="nav-bottom">
          <button class="nav-icon-btn" id="nav-help" title="Demander de l'aide">🆘</button>
          <button class="btn btn-secondary" id="nav-skip" ${current ? "" : "disabled"}>Passer</button>
          ${current
            ? `<button class="btn btn-primary btn-lg" id="nav-found">✓ Produit trouvé</button>`
            : `<button class="btn btn-primary btn-lg" id="nav-checkout">Voir les caisses →</button>`}
        </div>
      </div>`;

    const wrap = overlay.querySelector("#nav-map-wrap");
    const w = Math.max(260, wrap.clientWidth);
    const h = Math.max(260, wrap.clientHeight || Math.floor(window.innerHeight * 0.42));
    const focus = info?.nextStop?.access || info.current;
    const center = info
      ? { x: (info.current.x + 0.5) * 32, y: (info.current.y + 0.5) * 32 }
      : undefined;
    const result = drawNavigation(overlay.querySelector("#nav-canvas"), ctx.bootstrap, route, settled, {
      width: w, height: h, zoom, cell: 32, center, info,
    });
    if (info) {
      const marker = overlay.querySelector("#nav-you");
      const wx = (info.current.x + 0.5) * result.cell;
      const wy = (info.current.y + 0.5) * result.cell;
      const sx = result.width / 2 + (wx - result.center.x) * result.zoom;
      const sy = result.height / 2 + (wy - result.center.y) * result.zoom;
      marker.style.left = `${sx}px`;
      marker.style.top = `${sy}px`;

      const badge = overlay.querySelector(".nav-map-badge");
      if (badge) {
        badge.style.left = `${Math.max(58, Math.min(result.width - 58, sx))}px`;
        badge.style.top = `${Math.max(28, sy - 26)}px`;
      }

      // Flèche de direction vers l'arrêt suivant lorsqu'il est hors écran.
      const tx = (focus.x + 0.5) * result.cell;
      const ty = (focus.y + 0.5) * result.cell;
      const rawX = result.width / 2 + (tx - result.center.x) * result.zoom;
      const rawY = result.height / 2 + (ty - result.center.y) * result.zoom;
      const off = rawX < 24 || rawX > result.width - 24 || rawY < 24 || rawY > result.height - 24;
      const target = overlay.querySelector("#nav-target");
      if (off && info.nextStop) {
        const angle = Math.atan2(rawY - result.height / 2, rawX - result.width / 2);
        const rx = result.width / 2 + Math.cos(angle) * (result.width / 2 - 58);
        const ry = result.height / 2 + Math.sin(angle) * (result.height / 2 - 58);
        target.style.left = `${rx}px`;
        target.style.top = `${ry}px`;
        target.querySelector("span").style.transform = `rotate(${angle}rad)`;
        target.querySelector("b").textContent = `Arrêt ${info.nextStop.order} · ${info.meters} m`;
        target.classList.remove("hidden");
      } else {
        target.classList.add("hidden");
      }
    }

    // Vue d'ensemble : tout le magasin, position et arrêt suivant.
    drawNavigation(overlay.querySelector("#nav-mini"), ctx.bootstrap, route, settled, {
      width: 178, height: 124, cell: 16, info, labels: false,
      center: { x: (ctx.bootstrap.width * 16) / 2, y: (ctx.bootstrap.height * 16) / 2 },
    });

    overlay.querySelector("#nav-close").addEventListener("click", closeNav);
    overlay.querySelector("#nav-zin").addEventListener("click", () => { zoom = Math.min(3.2, zoom + 0.25); renderOverlay(); });
    overlay.querySelector("#nav-zout").addEventListener("click", () => { zoom = Math.max(0.7, zoom - 0.25); renderOverlay(); });
    overlay.querySelector("#nav-zcenter").addEventListener("click", () => { zoom = 1.5; renderOverlay(); });
    overlay.querySelector("#nav-skip")?.addEventListener("click", () => {
      if (current) { skipRouteStop(current.id); toast(`${current.name} passé`); redraw(); }
    });
    overlay.querySelector("#nav-help")?.addEventListener("click", () => {
      if (current) state.helpProductId = current.id;
      closeNav();
      ctx.navigate("aide");
    });
    overlay.querySelector("#nav-found")?.addEventListener("click", () => {
      if (current) { markRouteProgress(current.id); redraw(); }
    });
    overlay.querySelector("#nav-checkout")?.addEventListener("click", () => { closeNav(); ctx.navigate("caisses"); });
  }

  function openNav() { renderOverlay(); }

  body.querySelector("#open-nav").addEventListener("click", openNav);
  bindActions(body, ctx, "parcours");
  redraw();
  return closeNav;
}

// Ancien écran panier : la liste fait office de panier.
async function renderPanier(_body, ctx) {
  ctx.navigate("list");
}

// ---------- CAISSES ----------
async function renderCaisses(body, ctx) {
  const data = await api.checkouts(cartCount() || 8);
  const reco = data.recommended;
  const items = cartItems();
  let paid = false;

  function draw() {
    body.innerHTML = `
      ${actionsBar()}
      <div class="sim-note">Paiement simulé pour la démonstration. Aucun débit réel.</div>
      ${reco ? `<div class="banner green">Caisse recommandée : <strong>${escapeHtml(reco.name)}</strong> — attente ~ ${reco.waitMin} min</div>` : ""}
      <div class="grid cols-2">
        ${data.checkouts.map((c) => `
          <div class="checkout-card ${reco && c.id === reco.id ? "recommended" : ""}">
            <div class="checkout-head">
              <span class="checkout-ico ${c.type}">${c.type === "scango" ? "↯" : "▤"}</span>
              <h3>${escapeHtml(c.name)} ${reco && c.id === reco.id ? `<span class="tag ok">Recommandée</span>` : ""}</h3>
            </div>
            <div class="checkout-stats">
              <div class="checkout-stat">
                <span>Attente estimée</span>
                <b>${c.open ? `${c.waitMin} min` : "Fermée"}</b>
              </div>
              <div class="checkout-stat">
                <span>Personnes en file</span>
                <b>${c.queueLength}</b>
              </div>
            </div>
            ${c.type === "scango" ? `<div class="banner green" style="margin:10px 0 0">Scan &amp; Go : les articles de la liste sont considérés comme scannés.</div>` : ""}
          </div>`).join("")}
      </div>
      ${paid ? `
        <div class="card receipt" style="margin-top:18px">
          <h3>Reçu simulé · ${escapeHtml(reco?.name || "Caisse")}</h3>
          <div class="list">
            ${items.length ? items.map((it) => `<div class="row-item">${thumb(it.product, 40)}<div class="grow"><div class="title">${escapeHtml(it.product.name)} ×${it.qty}</div></div><span class="price">${money(it.product.price * it.qty)}</span></div>`).join("") : `<p class="empty">Liste vide — montant de démonstration.</p>`}
          </div>
          <div class="summary-line"><span>Économies</span><span>− ${money(cartSavings())}</span></div>
          <div class="summary-line total"><span>Total simulé</span><span>${money(cartTotal())}</span></div>
          <p class="meta" style="margin-top:8px">Aucun paiement n'a été envoyé.</p>
          <button class="btn btn-primary btn-block" id="done" style="margin-top:14px">Terminer la visite</button>
        </div>` : `
        <button class="btn btn-primary btn-block" id="pay" style="margin-top:18px;padding:16px" ${items.length ? "" : ""}>Simuler le paiement Scan &amp; Go</button>`}
    `;
    bindActions(body, ctx, "caisses");
    body.querySelector("#pay")?.addEventListener("click", () => {
      paid = true;
      draw();
    });
    body.querySelector("#done")?.addEventListener("click", () => {
      toast("Visite terminée. Merci d'avoir utilisé SmartWay.");
      clearClientState();
      ctx.refreshNav();
      ctx.navigate("home");
    });
  }
  draw();
}

// ---------- DEMANDE D'AIDE ----------
async function renderAide(body, ctx) {
  // Produits proposes : ceux de la liste, sinon recherche rapide.
  const listProducts = cartItems().map((i) => i.product);
  let options = listProducts;
  if (!options.length) options = await api.products({});
  const preselected = state.helpProductId || options[0]?.id;

  body.innerHTML = `
    <div class="split grid">
      <div class="card">
        <h3>Demander de l'aide</h3>
        <label>Produit concerné</label>
        <select id="product">
          ${options.map((p) => `<option value="${p.id}" ${p.id === preselected ? "selected" : ""}>${escapeHtml(p.name)} — ${escapeHtml(p.rayon)}</option>`).join("")}
        </select>
        <label>Niveau d'urgence</label>
        <div class="chip-row" id="urg">
          <button type="button" class="chip" data-urg="Faible">Faible</button>
          <button type="button" class="chip active" data-urg="Normale">Normale</button>
          <button type="button" class="chip" data-urg="Urgente">Urgente</button>
        </div>
        <label>Message (optionnel)</label>
        <textarea id="message" placeholder="Décrivez votre besoin…"></textarea>
        <button class="btn btn-primary btn-block" id="send" style="margin-top:16px">Envoyer la demande</button>
      </div>
      <div class="card">
        <h3>Mes demandes <span class="tag ok" id="mine-count">—</span></h3>
        <div class="list" id="mine"></div>
      </div>
    </div>`;

  let urgence = "Normale";
  body.querySelectorAll("#urg .chip").forEach((c) => c.addEventListener("click", () => {
    body.querySelectorAll("#urg .chip").forEach((x) => x.classList.remove("active"));
    c.classList.add("active");
    urgence = c.dataset.urg;
  }));

  body.querySelector("#send").addEventListener("click", async () => {
    const productId = Number(body.querySelector("#product").value);
    const message = body.querySelector("#message").value;
    try {
      await api.createHelp({ productId, message, urgence });
      toast("Demande envoyée à l'équipe");
      body.querySelector("#message").value = "";
      state.helpProductId = null;
      await loadMine();
    } catch (err) {
      toast(err.message);
    }
  });

  const mineEl = body.querySelector("#mine");
  async function loadMine() {
    const mine = await api.help();
    body.querySelector("#mine-count").textContent = mine.length;
    mineEl.innerHTML = mine.length
      ? mine.map((r) => `
        <div class="row-item">
          <div class="grow"><div class="title">${escapeHtml(r.productName)}</div><div class="meta">${escapeHtml(r.rayon)} · ${escapeHtml(r.aisle)}</div></div>
          <span class="pill ${statusClass(r.status)}">${statusLabel(r.status)}</span>
        </div>`).join("")
      : `<p class="empty">Aucune demande pour le moment.</p>`;
  }
  await loadMine();
  const timer = setInterval(loadMine, 4000);
  return () => clearInterval(timer);
}

// ---------- MODULE ----------
export const clientModule = {
  nav: [
    { key: "home", label: "Accueil", icon: "🏠" },
    { key: "search", label: "Recherche", icon: "🔍" },
    { key: "list", label: "Ma liste", icon: "📝", badge: () => cartCount() || null },
    { key: "parcours", label: "Parcours", icon: "🧭" },
    { key: "caisses", label: "Caisses", icon: "💳" },
    { key: "aide", label: "Demande d'aide", icon: "🆘" },
  ],
  pages: {
    home: { title: "Accueil", subtitle: "Votre visite en un coup d'œil", render: renderHome },
    search: { title: "Recherche produit", subtitle: "Trouvez prix, stock, rayon et allée", render: renderSearch },
    product: { title: "Détail produit", subtitle: "Informations et disponibilité", render: renderProduct },
    list: { title: "Ma liste de courses", subtitle: "Organisée par rayon — c'est aussi votre panier", render: renderList },
    parcours: { title: "Parcours optimisé", subtitle: "Suivez le chemin le plus rapide", render: renderParcours },
    panier: { title: "Ma liste de courses", subtitle: "Organisée par rayon", render: renderPanier },
    caisses: { title: "Caisses", subtitle: "Choisissez la file la plus rapide", render: renderCaisses },
    aide: { title: "Demande d'aide", subtitle: "Un collaborateur vous répond", render: renderAide },
  },
};
