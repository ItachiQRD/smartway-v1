// Smoke test SmartWay : verifie tous les parcours API de bout en bout.
// Usage : npm run smoke            (serveur local sur :3000)
//         BASE_URL=https://... npm run smoke   (instance deployee)

const BASE = process.env.BASE_URL || "http://localhost:3000";

let passed = 0;
let failed = 0;
const tokens = {};

function ok(label) {
  passed++;
  console.log(`  \x1b[32mPASS\x1b[0m ${label}`);
}

function ko(label, detail) {
  failed++;
  console.log(`  \x1b[31mFAIL\x1b[0m ${label}${detail ? ` — ${detail}` : ""}`);
}

async function call(method, url, { token, body } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(BASE + url, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    /* reponse non JSON */
  }
  return { status: res.status, data };
}

async function step(label, fn) {
  try {
    await fn();
    ok(label);
  } catch (err) {
    ko(label, err.message);
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

console.log(`\nSmoke test SmartWay — ${BASE}\n`);

// --- Sante ---
await step("GET /api/health repond ok", async () => {
  const r = await call("GET", "/api/health");
  assert(r.status === 200 && r.data?.ok === true, `status ${r.status}`);
  console.log(`       version ${r.data.version} · env ${r.data.env} · uptime ${r.data.uptimeSec}s`);
});

// --- Auth ---
for (const [role, name] of [["client", "Alex"], ["collaborateur", "Sophie"], ["manager", "Lea"]]) {
  await step(`login ${role} (${name})`, async () => {
    const r = await call("POST", "/api/login", { body: { name, role } });
    assert(r.status === 200 && r.data?.token, `status ${r.status}`);
    tokens[role] = r.data.token;
  });
}

await step("login refuse un role invalide", async () => {
  const r = await call("POST", "/api/login", { body: { name: "X", role: "pirate" } });
  assert(r.status === 400, `status ${r.status} (attendu 400)`);
});

await step("acces sans token refuse (401)", async () => {
  const r = await call("GET", "/api/bootstrap");
  assert(r.status === 401, `status ${r.status} (attendu 401)`);
});

await step("role client refuse sur endpoint manager (403)", async () => {
  const r = await call("GET", "/api/manager/dashboard", { token: tokens.client });
  assert(r.status === 403, `status ${r.status} (attendu 403)`);
});

// --- Parcours CLIENT ---
let productIds = [];
await step("bootstrap (rayons, plan, promos)", async () => {
  const r = await call("GET", "/api/bootstrap", { token: tokens.client });
  assert(r.status === 200 && Array.isArray(r.data?.rayons) && r.data.rayons.length > 0, `status ${r.status}`);
  assert(r.data.grid && r.data.entrance, "grid/entrance manquants");
});

await step("recherche produits (q=lait)", async () => {
  const r = await call("GET", "/api/products?q=lait", { token: tokens.client });
  assert(r.status === 200 && Array.isArray(r.data), `status ${r.status}`);
});

await step("liste des produits et detail", async () => {
  const r = await call("GET", "/api/products", { token: tokens.client });
  assert(r.status === 200 && r.data.length > 10, `status ${r.status}, ${r.data?.length} produits`);
  productIds = r.data.filter((p) => p.inStock).slice(0, 4).map((p) => p.id);
  const d = await call("GET", `/api/products/${productIds[0]}`, { token: tokens.client });
  assert(d.status === 200 && d.data?.id === productIds[0], `detail status ${d.status}`);
});

await step("calcul de parcours optimise", async () => {
  const r = await call("POST", "/api/route", { token: tokens.client, body: { productIds } });
  assert(r.status === 200 && Array.isArray(r.data?.stops) && r.data.stops.length > 0, `status ${r.status}`);
  assert(r.data.estimate?.totalMinutes > 0, "estimation manquante");
});

await step("parcours vide refuse (400)", async () => {
  const r = await call("POST", "/api/route", { token: tokens.client, body: { productIds: [] } });
  assert(r.status === 400, `status ${r.status} (attendu 400)`);
});

await step("caisses + recommandation", async () => {
  const r = await call("GET", "/api/checkouts?items=8", { token: tokens.client });
  assert(r.status === 200 && Array.isArray(r.data?.checkouts) && r.data.recommended, `status ${r.status}`);
});

let helpId = null;
await step("creation d'une demande d'aide", async () => {
  const r = await call("POST", "/api/help", {
    token: tokens.client,
    body: { productId: productIds[0], message: "Smoke test", urgence: "Normale" },
  });
  assert(r.status === 200 && r.data?.id, `status ${r.status}`);
  helpId = r.data.id;
});

// --- Parcours COLLABORATEUR ---
await step("dashboard collaborateur", async () => {
  const r = await call("GET", "/api/staff/dashboard", { token: tokens.collaborateur });
  assert(r.status === 200 && Array.isArray(r.data?.helpOpen), `status ${r.status}`);
});

await step("traitement de la demande d'aide (Acceptee → Cloturee)", async () => {
  let r = await call("POST", `/api/help/${helpId}/status`, { token: tokens.collaborateur, body: { status: "Acceptee" } });
  assert(r.status === 200 && r.data?.status === "Acceptee", `status ${r.status}`);
  r = await call("POST", `/api/help/${helpId}/status`, { token: tokens.collaborateur, body: { status: "Cloturee", comment: "Resolu (smoke)" } });
  assert(r.status === 200 && r.data?.status === "Cloturee", `status ${r.status}`);
});

let taskId = null;
await step("stocks + creation et cloture d'une tache de reassort", async () => {
  const s = await call("GET", "/api/stock", { token: tokens.collaborateur });
  assert(s.status === 200 && s.data?.items?.length > 0, `stock status ${s.status}`);
  const target = s.data.items[0];
  const t = await call("POST", "/api/tasks", { token: tokens.collaborateur, body: { productId: target.id } });
  assert(t.status === 200 && t.data?.id, `task status ${t.status}`);
  taskId = t.data.id;
  const c = await call("POST", `/api/tasks/${taskId}/complete`, { token: tokens.collaborateur });
  assert(c.status === 200 && c.data?.status === "terminee", `complete status ${c.status}`);
});

await step("reassort direct d'un produit", async () => {
  const s = await call("GET", "/api/stock", { token: tokens.collaborateur });
  const target = s.data.items.find((i) => i.status !== "ok") || s.data.items[0];
  const r = await call("POST", `/api/stock/${target.id}/restock`, { token: tokens.collaborateur, body: {} });
  assert(r.status === 200 && typeof r.data?.stock === "number", `status ${r.status}`);
});

// --- Parcours MANAGER ---
for (const [label, url] of [
  ["dashboard manager (KPIs)", "/api/manager/dashboard"],
  ["performance rayons", "/api/manager/rayons"],
  ["heatmap des flux", "/api/manager/heatmap"],
  ["alertes operationnelles", "/api/manager/alerts"],
  ["templates d'import", "/api/admin/import/templates"],
  ["export layout", "/api/admin/export/layout"],
  ["export catalogue", "/api/admin/export/products"],
]) {
  await step(label, async () => {
    const r = await call("GET", url, { token: tokens.manager });
    assert(r.status === 200 && r.data != null, `status ${r.status}`);
  });
}

// --- Reset ---
await step("reset de la demo", async () => {
  const r = await call("POST", "/api/demo/reset", { token: tokens.manager });
  assert(r.status === 200 && r.data?.ok, `status ${r.status}`);
  const h = await call("GET", "/api/help", { token: tokens.collaborateur });
  assert(h.status === 200, `help status ${h.status}`);
});

console.log(`\nResultat : ${passed} PASS, ${failed} FAIL\n`);
process.exit(failed ? 1 : 0);
