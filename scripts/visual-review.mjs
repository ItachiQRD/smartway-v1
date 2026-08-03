// Capture d'ecrans pour revue visuelle SmartWay.
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const BASE = process.env.BASE_URL || "http://localhost:3000";
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "tmp", "visual-review");
fs.mkdirSync(OUT, { recursive: true });

const shots = [];

async function shot(page, name, fullPage = false) {
  const file = path.join(OUT, `${name}.png`);
  await page.waitForTimeout(500);
  await page.screenshot({ path: file, fullPage });
  shots.push(file);
  console.log(`  ✓ ${name}`);
}

async function loginViaUI(page, role) {
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.evaluate(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  await page.goto(BASE, { waitUntil: "networkidle" });
  // Aller directement au CTA final si besoin
  const profile = page.locator(`.lp-prof.${role}, .profile-card.${role}`).first();
  if (await profile.count()) {
    await profile.click();
  } else {
    // Fallback API login injecte
    await page.evaluate(async (r) => {
      const names = { client: "Alex", collaborateur: "Sophie", manager: "Lea" };
      const res = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: names[r], role: r }),
      });
      const data = await res.json();
      localStorage.setItem("smartway_token", data.token);
      localStorage.setItem("smartway_user", JSON.stringify({ name: data.name, role: data.role }));
      location.hash = `${r}/`;
      location.reload();
    }, role);
  }
  await page.waitForSelector(".app", { timeout: 15000 });
}

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 1,
});
const page = await context.newPage();

console.log(`\nRevue visuelle — ${BASE}\n`);

// --- LANDING ---
await page.goto(BASE, { waitUntil: "networkidle" });
await page.evaluate(() => localStorage.clear());
await page.goto(BASE, { waitUntil: "networkidle" });
await page.waitForSelector(".lp-title", { timeout: 10000 });
await shot(page, "01-landing-hero");

await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight * 0.28));
await shot(page, "02-landing-statements");

await page.evaluate(() => {
  document.querySelector("#lp-circuit")?.scrollIntoView();
  window.scrollBy(0, window.innerHeight * 0.5);
});
await shot(page, "03-landing-circuit");

await page.evaluate(() => document.querySelector(".lp-features")?.scrollIntoView({ block: "start" }));
await shot(page, "04-landing-features");

await page.evaluate(() => document.querySelector(".lp-final")?.scrollIntoView({ block: "start" }));
await shot(page, "05-landing-cta");

// --- CLIENT ---
await loginViaUI(page, "client");
await page.waitForTimeout(800);
await shot(page, "10-client-home");

await page.evaluate(() => { location.hash = "client/search"; });
await page.waitForTimeout(800);
await shot(page, "11-client-search");

// Ajouter des produits et lancer un parcours
await page.evaluate(async () => {
  const token = localStorage.getItem("smartway_token");
  const products = await fetch("/api/products", { headers: { Authorization: `Bearer ${token}` } }).then((r) => r.json());
  const picks = products.filter((p) => p.inStock).slice(0, 4);
  const cart = new Map(picks.map((p) => [String(p.id), { ...p, qty: 1 }]));
  // L'app utilise state.js — on passe par l'UI
  location.hash = "client/list";
});
await page.waitForTimeout(600);

// Ajouter via UI depuis recherche
await page.evaluate(() => { location.hash = "client/search"; });
await page.waitForSelector("#q", { timeout: 8000 });
await page.fill("#q", "lait");
await page.waitForTimeout(700);
const addBtn = page.locator("[data-add]").first();
if (await addBtn.count()) await addBtn.click();
await page.waitForTimeout(400);
await shot(page, "12-client-search-results");

await page.evaluate(() => { location.hash = "client/list"; });
await page.waitForTimeout(700);
await shot(page, "13-client-list");

// Lancer parcours via API + hash
await page.evaluate(async () => {
  const token = localStorage.getItem("smartway_token");
  const products = await fetch("/api/products", { headers: { Authorization: `Bearer ${token}` } }).then((r) => r.json());
  const ids = products.filter((p) => p.inStock).slice(0, 4).map((p) => p.id);
  // Injecter panier minimal dans localStorage si l'app le lit
  const route = await fetch("/api/route", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ productIds: ids }),
  }).then((r) => r.json());
  // Cliquer le bouton lancer si present
  location.hash = "client/home";
});
await page.waitForTimeout(500);
const goRoute = page.locator("#go-route, [data-act='parcours']").first();
if (await goRoute.count()) {
  await goRoute.click();
  await page.waitForTimeout(1200);
}
await shot(page, "14-client-parcours");

await page.evaluate(() => { location.hash = "client/caisses"; });
await page.waitForTimeout(900);
await shot(page, "15-client-caisses");

// --- COLLABORATEUR ---
await page.evaluate(async () => {
  const res = await fetch("/api/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "Sophie", role: "collaborateur" }),
  });
  const data = await res.json();
  localStorage.setItem("smartway_token", data.token);
  localStorage.setItem("smartway_user", JSON.stringify({ name: data.name, role: data.role }));
  location.hash = "collaborateur/dashboard";
  location.reload();
});
await page.waitForSelector(".app", { timeout: 15000 });
await page.waitForTimeout(1000);
await shot(page, "20-staff-dashboard");

await page.evaluate(() => { location.hash = "collaborateur/demandes"; });
await page.waitForTimeout(900);
await shot(page, "21-staff-demandes");

await page.evaluate(() => { location.hash = "collaborateur/stocks"; });
await page.waitForTimeout(900);
await shot(page, "22-staff-stocks");

// --- MANAGER ---
await page.evaluate(async () => {
  const res = await fetch("/api/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "Lea", role: "manager" }),
  });
  const data = await res.json();
  localStorage.setItem("smartway_token", data.token);
  localStorage.setItem("smartway_user", JSON.stringify({ name: data.name, role: data.role }));
  location.hash = "manager/dashboard";
  location.reload();
});
await page.waitForSelector(".app", { timeout: 15000 });
await page.waitForTimeout(1200);
await shot(page, "30-manager-dashboard");

await page.evaluate(() => { location.hash = "manager/heatmap"; });
await page.waitForTimeout(1000);
await shot(page, "31-manager-heatmap");

await page.evaluate(() => { location.hash = "manager/alertes"; });
await page.waitForTimeout(900);
await shot(page, "32-manager-alertes");

// --- MOBILE ---
await context.close();
const mobile = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
});
const mpage = await mobile.newPage();
await mpage.goto(BASE, { waitUntil: "networkidle" });
await mpage.evaluate(() => localStorage.clear());
await mpage.goto(BASE, { waitUntil: "networkidle" });
await mpage.waitForSelector(".lp-title", { timeout: 10000 });
await shot(mpage, "40-mobile-landing");

await mpage.evaluate(async () => {
  const res = await fetch("/api/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "Alex", role: "client" }),
  });
  const data = await res.json();
  localStorage.setItem("smartway_token", data.token);
  localStorage.setItem("smartway_user", JSON.stringify({ name: data.name, role: data.role }));
  location.hash = "client/home";
  location.reload();
});
await mpage.waitForSelector(".app", { timeout: 15000 });
await mpage.waitForTimeout(900);
await shot(mpage, "41-mobile-client-home");
await mpage.click("#menu-btn");
await mpage.waitForTimeout(400);
await shot(mpage, "42-mobile-sidebar");

await browser.close();
console.log(`\n${shots.length} captures → ${OUT}\n`);
