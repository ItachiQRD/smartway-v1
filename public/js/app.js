// SmartWay - Shell de l'application : landing, login, routeur et navigation.

import { api, getSession, setSession, clearSession } from "./api.js";
import { h, toast, escapeHtml } from "./ui.js";
import { state, loadClientState, clearClientState, cartCount, cartTotal } from "./state.js";
import { clientModule } from "./client.js";
import { staffModule } from "./staff.js";
import { managerModule } from "./manager.js";
import { mountLanding } from "./landing.js";
import { createGuidedDemo } from "./demoGuide.js";

const root = document.getElementById("root");
const MODULES = {
  client: clientModule,
  collaborateur: staffModule,
  manager: managerModule,
};
const ROLE_LABEL = { client: "Client", collaborateur: "Collaborateur", manager: "Manager" };
const DEMO_USERS = { client: "Alex", collaborateur: "Sophie", manager: "Léa" };

// Icones vectorielles coherentes pour la navigation et la barre superieure.
const ICONS = {
  home: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="m3 10 9-7 9 7v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 21v-7h6v7"/></svg>`,
  search: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6"/></svg>`,
  list: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M8 6h13M8 12h13M8 18h13"/><path d="M3 6h.01M3 12h.01M3 18h.01"/></svg>`,
  parcours: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="19" r="2"/><circle cx="18" cy="5" r="2"/><path d="M8 19h7a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h7"/></svg>`,
  caisses: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="5" width="19" height="14" rx="3"/><path d="M2.5 10h19M6 15h4"/></svg>`,
  aide: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8 8 0 0 1-8 8c-1.2 0-2.3-.2-3.3-.7L4 20l1.2-4.2A8 8 0 1 1 21 11.5z"/><path d="M10.2 9.6a2 2 0 0 1 3.9.6c0 1.3-1.9 1.6-1.9 2.7M12.2 15.8h.01"/></svg>`,
  dashboard: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="5" rx="2"/><rect x="13" y="10" width="8" height="11" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/></svg>`,
  demandes: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12h5"/></svg>`,
  stocks: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M21 8.2 12 3 3 8.2v7.6L12 21l9-5.2z"/><path d="M3 8.2 12 13l9-4.8M12 13v8"/></svg>`,
  taches: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="3"/><path d="m8.5 12 2.5 2.5 4.5-5"/></svg>`,
  alertes: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 1 0-12 0c0 7-3 8-3 8h18s-3-1-3-8M10.3 21a2 2 0 0 0 3.4 0"/></svg>`,
  rayons: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18v4H3zM3 14h18v4H3zM7 6v4M17 14v4"/></svg>`,
  heatmap: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round"><rect x="3" y="3" width="7.5" height="7.5" rx="1.6"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.6" fill="currentColor" opacity="0.25" stroke="none"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.6"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.6" fill="currentColor" opacity="0.55" stroke="none"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.6"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.6"/></svg>`,
  bell: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 1 0-12 0c0 7-3 8-3 8h18s-3-1-3-8M10.3 21a2 2 0 0 0 3.4 0"/></svg>`,
  help: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9.6 9.3a2.5 2.5 0 1 1 3.6 2.3c-.8.4-1.2 1-1.2 1.9M12 17h.01"/></svg>`,
  pin: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 6-8 11-8 11S4 16 4 10a8 8 0 1 1 16 0z"/><circle cx="12" cy="10" r="2.6"/></svg>`,
  logout: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4M14 8l4 4-4 4M18 12H9"/></svg>`,
  editeur: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/></svg>`,
};

function navIcon(key, fallback) {
  return ICONS[key] || `<span style="font-size:16px">${fallback || "•"}</span>`;
}

let pageCleanup = () => {};
let appShell = null;
let appCtx = null;
let shortcutHandler = null;

const guidedDemo = createGuidedDemo({
  ensureRole: async (role) => {
    const session = getSession();
    if (!session) await quickEnter(role);
    else if (session.role !== role) await switchRole(role, { silent: true });
  },
  switchRole: (role) => switchRole(role, { silent: true }),
  navigate: (key) => {
    const session = getSession();
    if (session) location.hash = `${session.role}/${key}`;
  },
  refreshNav: () => appCtx?.refreshNav(),
  refreshPage: () => appShell?._renderPage?.(),
  onEnd: () => document.body.classList.remove("guide-running"),
});

// Connexion demo en 1 clic (sans modal).
async function quickEnter(role) {
  try {
    const data = await api.login(DEMO_USERS[role], role);
    setSession(data);
    pageCleanup();
    pageCleanup = () => {};
    await enterApp(`${role}/${MODULES[role].nav[0].key}`);
  } catch (err) {
    toast(err.message || "Connexion impossible");
  }
}

async function switchRole(role, { silent = false } = {}) {
  if (!MODULES[role]) return;
  const session = getSession();
  if (session?.role === role) return;
  if (!silent && session?.role === "client" && state.route && role !== "client") {
    const ok = confirm("Un parcours client est en cours. Changer d'espace ? La liste est conservée.");
    if (!ok) return;
  }
  try {
    const data = await api.login(DEMO_USERS[role], role);
    setSession(data);
    state.bootstrap = null;
    pageCleanup();
    pageCleanup = () => {};
    toast(`Espace ${ROLE_LABEL[role]} — exploration démo`);
    await enterApp(`${role}/${MODULES[role].nav[0].key}`);
  } catch (err) {
    toast(err.message || "Changement d'espace impossible");
  }
}

async function startGuidedFromLanding() {
  pageCleanup();
  await quickEnter("client");
  await guidedDemo.start();
}

// ---------- LANDING ----------
function renderLanding() {
  pageCleanup();
  pageCleanup = () => {};
  document.body.classList.remove("in-app");
  root.innerHTML = "";
  const cleanup = mountLanding(root, {
    onSelectRole: quickEnter,
    onStartDemo: () => quickEnter("client"),
    onStartGuided: startGuidedFromLanding,
  });
  pageCleanup = cleanup || (() => {});
}

// ---------- APP SHELL ----------
async function enterApp(hash) {
  if (hash) location.hash = hash;
  const session = getSession();
  if (!session) return renderLanding();

  pageCleanup();
  pageCleanup = () => {};
  document.body.classList.add("in-app");

  if (!state.bootstrap) {
    try {
      state.bootstrap = await api.bootstrap();
    } catch (_) {}
  }

  const mod = MODULES[session.role];
  const initials = session.name.slice(0, 2).toUpperCase();
  root.innerHTML = "";
  const shell = h(`
    <div class="app">
      <div class="appbar">
        <div class="left">
          <button class="menu-btn" id="menu-btn" aria-label="Ouvrir le menu">☰</button>
          <div class="logo"><span class="logo-mark">S</span> SmartWay</div>
        </div>
        <div class="right">
          <div class="topbar-search">
            <span class="search-ico">${ICONS.search}</span>
            <input type="search" id="global-search" placeholder="Rechercher un produit…" aria-label="Rechercher un produit" />
            <kbd>⌘ K</kbd>
          </div>
          <div class="store-chip"><span class="pin"></span> Paris Centre <span class="open-dot"></span></div>
          <button class="icon-chip" id="notif-btn" type="button" title="Notifications" aria-label="Notifications">${ICONS.bell}<span class="ping"></span></button>
          <button class="icon-chip" id="help-btn" type="button" title="Aide" aria-label="Aide">${ICONS.help}</button>
          <button class="btn btn-secondary btn-sm guide-launch" id="guide-btn" type="button" title="Présentation guidée" aria-label="Présentation guidée">▶ <span class="guide-label">Présentation</span></button>
          <div class="role-switch" id="role-switch" role="tablist" aria-label="Changer d'espace">
            ${Object.entries(ROLE_LABEL)
              .map(
                ([key, label]) =>
                  `<button type="button" class="role-btn ${key} ${session.role === key ? "active" : ""}" data-role="${key}" title="Espace ${label}" aria-pressed="${session.role === key}">${label}</button>`
              )
              .join("")}
          </div>
          <div class="user-chip"><span class="avatar">${initials}</span><span class="user-name">${session.name}</span></div>
          <button class="btn btn-ghost btn-sm" id="logout-btn" title="Quitter l'espace démo" aria-label="Quitter">${ICONS.logout}<span class="logout-label">Quitter</span></button>
        </div>
      </div>
      <div class="shell">
        <aside class="sidebar" id="sidebar"></aside>
        <main class="content" id="content"></main>
      </div>
    </div>
  `);
  root.appendChild(shell);
  appShell = shell;

  const sidebar = shell.querySelector("#sidebar");
  const content = shell.querySelector("#content");

  const menuBtn = shell.querySelector("#menu-btn");
  menuBtn.addEventListener("click", () => toggleSidebar(true));
  shell.querySelector("#logout-btn").addEventListener("click", logout);
  shell.querySelector("#guide-btn").addEventListener("click", () => guidedDemo.start());
  shell.querySelector("#notif-btn")?.addEventListener("click", () =>
    toast("Tout est à jour — aucune nouvelle notification")
  );
  shell.querySelector("#help-btn")?.addEventListener("click", () => {
    if (session.role === "client") location.hash = "client/aide";
    else toast("Besoin d'aide ? Contactez l'équipe magasin.");
  });

  const globalSearch = shell.querySelector("#global-search");
  globalSearch?.addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    const q = globalSearch.value.trim();
    if (!q) return;
    if (session.role !== "client") switchRole("client", { silent: true });
    location.hash = "client/search";
    setTimeout(() => {
      const input = document.querySelector("#q");
      if (input) {
        input.value = q;
        input.dispatchEvent(new Event("input", { bubbles: true }));
        input.focus();
      }
    }, 450);
  });
  if (shortcutHandler) window.removeEventListener("keydown", shortcutHandler);
  shortcutHandler = (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      globalSearch?.focus();
    }
  };
  window.addEventListener("keydown", shortcutHandler);

  shell.querySelectorAll("#role-switch [data-role]").forEach((btn) =>
    btn.addEventListener("click", () => switchRole(btn.dataset.role))
  );

  // Bandeau adaptatif : sur petit ecran le compte (avatar + quitter) rejoint la
  // premiere ligne, pour que le selecteur d'espace dispose de toute la largeur
  // de la deuxieme - sinon "Collaborateur" deborde de son bouton.
  const mqMobileBar = window.matchMedia("(max-width: 640px)");
  const ROLE_LABEL_SHORT = { client: "Client", collaborateur: "Collab.", manager: "Manager" };

  function syncAppbarLayout() {
    const bar = shell.querySelector(".appbar");
    const left = bar?.querySelector(".left");
    const right = bar?.querySelector(".right");
    const chip = bar?.querySelector(".user-chip");
    const out = bar?.querySelector("#logout-btn");
    if (!left || !right || !chip || !out) return;
    const compact = mqMobileBar.matches;
    if (compact && chip.parentElement !== left) left.append(chip, out);
    if (!compact && chip.parentElement !== right) right.append(chip, out);
    bar.querySelectorAll("#role-switch [data-role]").forEach((btn) => {
      const full = ROLE_LABEL[btn.dataset.role];
      const label = compact ? ROLE_LABEL_SHORT[btn.dataset.role] || full : full;
      if (label && btn.textContent !== label) btn.textContent = label;
    });
  }
  syncAppbarLayout();
  mqMobileBar.addEventListener?.("change", syncAppbarLayout);

  const ctx = {
    session,
    bootstrap: state.bootstrap,
    content,
    navigate(key) {
      location.hash = `${session.role}/${key}`;
    },
    refreshNav() {
      renderSidebar();
    },
    toast,
  };
  appCtx = ctx;

  function toggleSidebar(open) {
    if (window.innerWidth > 860) return;
    if (open) {
      sidebar.classList.add("open");
      const scrim = h(`<div class="scrim" id="scrim"></div>`);
      scrim.addEventListener("click", () => toggleSidebar(false));
      shell.appendChild(scrim);
    } else {
      sidebar.classList.remove("open");
      shell.querySelector("#scrim")?.remove();
    }
  }

  function renderSidebar() {
    const shop = state.bootstrap || ctx.bootstrap || {};
    const shopName = shop.meta?.name || "SmartWay Paris Centre";
    const rayonCount = shop.rayons?.length ?? 8;
    const checkoutCount = shop.checkouts?.length ?? 5;
    sidebar.innerHTML = `
      <div class="store-card">
        <span class="store-kicker">Mon magasin</span>
        <div class="store-name">${escapeHtml(shopName)}</div>
        <div class="store-meta"><i></i> Ouvert · ${rayonCount} rayons · ${checkoutCount} caisses</div>
      </div>
      <div class="nav-section">Espace ${ROLE_LABEL[session.role]}</div>`;
    const current = currentPageKey(session.role);
    for (const item of mod.nav) {
      const badge = item.badge ? item.badge(ctx) : null;
      const navEl = h(`
        <a class="nav-item ${item.key === current ? "active" : ""}">
          <span class="nav-ico">${navIcon(item.key, item.icon)}</span>
          <span>${item.label}</span>
          ${badge ? `<span class="nav-badge">${badge}</span>` : ""}
        </a>
      `);
      navEl.addEventListener("click", () => {
        ctx.navigate(item.key);
        toggleSidebar(false);
      });
      sidebar.appendChild(navEl);
    }

    renderBottomNav();

    // Outils testeur repliés, hors du parcours principal.
    const foot = h(`
      <details class="demo-tools">
        <summary>Outils démo</summary>
        <div class="sidebar-foot">
          <button class="side-action" id="reset-demo" title="Remet demandes, tâches, stocks et liste à zéro">↺ Réinitialiser la démo</button>
          <a class="side-action" href="https://github.com/ItachiQRD/smartway-v1/issues/new" target="_blank" rel="noopener">Signaler un problème</a>
          <span class="side-version" id="app-version">SmartWay</span>
        </div>
      </details>
    `);
    foot.querySelector("#reset-demo").addEventListener("click", resetDemo);
    sidebar.appendChild(foot);

  function renderBottomNav() {
    shell.querySelector(".bottom-nav")?.remove();
    shell.querySelector(".cart-fab")?.remove();
    if (session.role !== "client") return;

    const count = cartCount();
    if (count > 0) {
      const fab = h(`
        <button class="cart-fab" type="button" aria-label="Voir ma liste">
          ${ICONS.list}
          <span>Ma liste</span>
          <b>${count}</b>
          <em>${cartTotal().toLocaleString("fr-FR", { minimumFractionDigits: 2 })} €</em>
        </button>`);
      fab.addEventListener("click", () => ctx.navigate("list"));
      shell.appendChild(fab);
    }
    const current = currentPageKey(session.role);
    const items = [
      { key: "home", label: "Accueil", icon: ICONS.home },
      { key: "list", label: "Liste", icon: ICONS.list },
      { key: "parcours", label: "Parcours", icon: ICONS.parcours },
      { key: "caisses", label: "Caisses", icon: ICONS.caisses },
      { key: "aide", label: "Aide", icon: ICONS.aide },
    ];
    const nav = h(`
      <nav class="bottom-nav" aria-label="Parcours client">
        ${items
          .map(
            (item) =>
              `<a href="#client/${item.key}" class="${item.key === current ? "active" : ""}"><span class="bn-ico">${item.icon}</span>${item.label}</a>`
          )
          .join("")}
      </nav>
    `);
    shell.appendChild(nav);
  }
    api.health()
      .then((hh) => {
        const el = sidebar.querySelector("#app-version");
        if (el) el.textContent = `SmartWay v${hh.version} · ${hh.env}`;
      })
      .catch(() => {});
  }

  async function resetDemo() {
    if (!confirm("Réinitialiser la démo ? Demandes, tâches, stocks et liste reviennent à l'état initial.")) return;
    try {
      await api.demoReset();
      clearClientState();
      toast("Démo réinitialisée — données remises à zéro");
      await renderPage();
    } catch (err) {
      toast(err.message || "Réinitialisation impossible");
    }
  }

  async function renderPage() {
    const key = currentPageKey(session.role);
    const page = mod.pages[key] || mod.pages[mod.nav[0].key];
    renderSidebar();
    pageCleanup();
    pageCleanup = () => {};
    content.innerHTML = `
      <div class="page-head">
        <div class="page-eyebrow"><span class="dot-live"></span> Espace ${ROLE_LABEL[session.role]} · Paris Centre</div>
        <h1>${page.title}</h1>
        <p>${page.subtitle || ""}</p>
      </div>
      <div id="page-body"></div>`;
    const body = content.querySelector("#page-body");
    try {
      const cleanup = await page.render(body, ctx);
      if (typeof cleanup === "function") pageCleanup = cleanup;
    } catch (err) {
      body.innerHTML = `<div class="banner red">${err.message}</div>`;
    }
  }

  shell._renderPage = renderPage;
  await renderPage();
}

function currentPageKey(role) {
  const hash = location.hash.replace(/^#/, "");
  const [r, key] = hash.split("/");
  if (r === role && key) return key;
  return MODULES[role].nav[0].key;
}

async function logout() {
  guidedDemo.stop(true);
  try {
    await api.logout();
  } catch (_) {}
  clearSession();
  state.bootstrap = null;
  clearClientState();
  appShell = null;
  appCtx = null;
  location.hash = "";
  renderLanding();
}

// ---------- ROUTING ----------
window.addEventListener("smartway:unauthorized", () => renderLanding());

window.addEventListener("hashchange", () => {
  const session = getSession();
  if (!session) return renderLanding();
  const hash = location.hash.replace(/^#/, "");
  const hashRole = hash.split("/")[0];
  if (hashRole && hashRole !== session.role && MODULES[hashRole]) {
    switchRole(hashRole);
    return;
  }
  const appEl = root.querySelector(".app");
  if (appEl && appEl._renderPage) appEl._renderPage();
  else enterApp();
});

// ---------- BOOT ----------
loadClientState();
(async () => {
  const session = getSession();
  if (session) await enterApp();
  else renderLanding();
})();
