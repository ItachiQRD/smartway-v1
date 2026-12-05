# SmartWay — Chaque pas compte

MVP RetailTech (V1) qui démontre la valeur de SmartWay pour une enseigne, sur **trois profils** :

- **Client** — gagne du temps : liste de courses, parcours optimisé sur le plan, délai estimé, caisse la plus rapide, Scan & Go et demande d'aide.
- **Collaborateur** — gagne en efficacité : demandes clients, alertes stock, tâches de réassort, rayons prioritaires.
- **Manager** — pilote son magasin : KPIs temps réel, performance des rayons, heatmap des flux, alertes opérationnelles, suivi des demandes.

> Identité : émeraude / citron vert / blanc · interface **appli retail** (cartes arrondies, vignettes produits, barre de recherche, panier flottant mobile), moderne et **mobile-first**. Slogan : « Chaque pas compte. »

## Stack

- **Backend** : Node.js + Express. Toutes les données sont **simulées en mémoire** (aucun système réel connecté) et évoluent automatiquement toutes les 2 s.
- **Parcours** : BFS sur la grille du magasin + heuristique « plus proche voisin » pour ordonner les arrêts ; recommandation de caisse selon file, nombre d'articles et distance.
- **Frontend** : SPA en HTML/CSS/JS (modules ES, sans build). **Landing immersive « scroll-telling »** (inspiration GTA VI) : hero épinglé animé au scroll, sections révélées, et aperçu du circuit dans un mockup de téléphone où le parcours se trace au fil du défilement. Puis choix du profil → login fictif → espace par rôle. Plan et graphiques dessinés au `<canvas>`.

## Démarrage

```bash
npm install
npm start
```

Puis ouvrir http://localhost:3000 (développement : `npm run dev`).

**Testeurs** : suivez le [guide de test](TESTING.md) (scénarios, outils intégrés, rapport de bug). Vérification rapide de l'API : `npm run smoke` (26 contrôles de bout en bout, `BASE_URL` pour cibler un déploiement).

## Scénario de démonstration (< 10 min)

**Mode rapide — Présentation guidée (~90 s)** : bouton **« ▶ Présentation guidée »** sur la landing ou **« ▶ Présentation »** dans l'app. Enchaîne automatiquement Client → Collaborateur → Manager (liste, parcours, demande d'aide, traitement, heatmap).

**Exploration libre** :

1. **Landing** → choisir **Client**, **Collaborateur** ou **Manager** (connexion automatique).
2. Ajouter des produits (promotions ou recherche), puis **Lancer mon parcours** : le plan affiche l'itinéraire, le prochain rayon et une consigne de navigation (« Continuez tout droit », distance en mètres). Le bouton **🧭 Navigation** ouvre un mode plein écran type GPS : carte zoomée centrée sur votre position, portion parcourue en gris, itinéraire restant en vert avec flèches, arrêt suivant en surbrillance, zoom/recentrage, bouton **Produit trouvé**. Cliquer **Produit trouvé** pour avancer, puis **Voir les caisses** → caisse recommandée + **Scan & Go**.
3. Depuis le parcours, **Demander de l'aide** sur un produit (statut « Envoyée »).
4. Basculer en **Collaborateur** (boutons en haut) : la demande apparaît dans *Demandes clients* ; l'accepter, la passer *En cours*, la **clôturer**. Gérer *Stocks & réassorts* et *Tâches*.
5. Basculer en **Manager** : tableau de bord temps réel (visiteurs, panier moyen, satisfaction, CA), *Performance rayons*, *Heatmap des flux*, *Alertes opérationnelles*.

## Données simulées

1 magasin · 8 rayons · 30 produits (marque, prix, promo, stock, allée) · 4 caisses + 1 Scan & Go · 5 collaborateurs · 10 clients · demandes clients · tâches de réassort · 5 promotions · plan + heatmap.

## Structure

```
server.js              Serveur Express + API + boucle de simulation
src/
  storeData.js         Magasin : plan, rayons, produits, caisses, collaborateurs, clients, demandes, tâches
  pathfinding.js       BFS, ordonnancement des arrêts, délais, budget, choix de caisse
  simulation.js        Temps réel : KPIs, perf rayons, recherches, heatmap, alertes
public/
  index.html           Coquille SPA
  css/styles.css       Design system SmartWay
  js/
    app.js             Login, routeur, shell + navigation
    landing.js         Landing immersive animee au scroll (hero + circuit)
    api.js             Accès API + session
    state.js           Etat client (liste de courses, parcours)
    ui.js              Utilitaires (toast, formats)
    map.js             Plan & heatmap (canvas)
    client.js          Espace client (8 pages)
    staff.js           Espace collaborateur (5 pages)
    manager.js         Espace manager (5 pages)
    layoutEditor.js    Éditeur visuel du plan (dessin, rayons, caisses, JSON)
```

## API (extrait)

| Méthode | Route | Rôle | Description |
|--------|-------|------|-------------|
| POST | `/api/login` | — | Connexion `{ name, role }` |
| GET | `/api/bootstrap` | tous | Magasin, rayons, plan, promos, clients |
| GET | `/api/products?q=&rayon=` | tous | Recherche (nom, marque, rayon) |
| GET | `/api/products/:id` | tous | Détail + alternatives si rupture |
| POST | `/api/route` | client | Parcours optimisé + budget + économies |
| GET | `/api/checkouts?items=` | tous | Caisses + caisse recommandée |
| POST | `/api/help` | client | Créer une demande d'aide |
| GET / POST | `/api/help`, `/api/help/:id/status` | staff | Lister / mettre à jour les demandes |
| GET | `/api/staff/dashboard` | staff | Demandes, alertes, tâches, rayons prioritaires |
| GET / POST | `/api/stock`, `/api/stock/:id/restock` | staff | Stocks & réassort |
| GET / POST | `/api/tasks`, `/api/tasks/:id/complete` | staff | Tâches de réassort |
| GET | `/api/manager/dashboard` | manager | KPIs temps réel + suivi demandes |
| GET | `/api/manager/rayons` | manager | Performance des rayons |
| GET | `/api/manager/heatmap` | manager | Zones chaudes/froides/congestion + reco |
| GET | `/api/events?token=` | tous | Flux temps réel (SSE) |
| GET | `/api/health` | — | Santé, version, uptime |
| POST | `/api/demo/reset` | tous | Réinitialise toute la démo (catalogue, plan, demandes, stocks) |

## Hors périmètre V1 (simulé visuellement)

Paiement réel, connexion réelle caisses/stocks, géolocalisation indoor, IA avancée, app native, fidélité réelle, scan produit réel.

## Éditeur visuel de plan (Manager)

L'espace Manager inclut un **Éditeur de plan** : le plan est dessiné comme une vraie vue de magasin (blocs d'étagères contigus colorés et nommés, allées étiquetées A–H, zone caisses, porte d'entrée, murs). Outils : **Sélectionner** (cliquer une étagère pour choisir son rayon), **Allée / Étagère / Effacer** (glisser pour dessiner un rectangle), **Caisse**, **Entrée**. Bouton **Plan type** pour générer un supermarché complet en un clic, redimensionnement, nommage des rayons/caisses, import/export JSON, brouillon automatique et **Appliquer au magasin** (positions produits recalculées automatiquement).

### Échelle réelle du magasin

Le champ **Échelle réelle** (« mètres / case ») fixe la taille physique d'une case de la grille (`meta.cellMeters`, 0,4 à 6 m, défaut 1,3 m). L'éditeur affiche en direct les dimensions réelles du plan (`≈ 31,2 × 23,4 m — 730 m²`).

Cette valeur est la **source unique de vérité des distances** : elle est stockée avec le plan (`GET/POST /api/admin/import/layout`), exposée par `/api/bootstrap`, transportée par chaque parcours (`route.cellMeters`, `route.totalCells`) puis utilisée côté client par `navigationInfo()`. Ainsi `distanceMeters`, `estimate.walkMeters`, les minutes de marche et les compteurs de la navigation GPS (`13 m · circuit 65 m`) sont toujours calculés sur le chemin réellement tracé : `cellules parcourues × cellMeters`.

## Import magasin (catalogue + plan)

Une enseigne peut alimenter SmartWay via **API JSON** (role **Manager** requis).

### 1. Catalogue produits

`POST /api/admin/import/products`

```json
{
  "mode": "replace",
  "products": [
    {
      "sku": "LAIT-1L",
      "ean": "3250392001234",
      "name": "Lait demi-ecreme 1L",
      "brand": "Lactel",
      "rayonCode": "R2",
      "price": 1.15,
      "stock": 48,
      "shelf": { "x": 9, "y": 4 },
      "access": { "x": 8, "y": 4 }
    }
  ]
}
```

- `mode: "replace"` — remplace tout le catalogue
- `mode: "merge"` — met a jour par `sku` / `ean`, ajoute les nouveaux
- `rayonCode`, `rayonId` ou `rayon` (nom) pour lier au rayon
- `shelf` + `access` : position sur le plan (sinon calcule auto depuis le rayon)

Export actuel : `GET /api/admin/export/products`

### 2. Plan du magasin (circuit / parcours)

Le parcours utilise une **grille 2D** :

| Valeur | Signification |
|--------|----------------|
| `0` | Allee (le client marche ici) |
| `1` | Rayon / etagere (obstacle) |
| `2` | Zone caisse |

+ point `entrance` `{ x, y }`
+ liste `rayons` (nom, code, bounds pour heatmap)
+ liste `checkouts` (access + marker)

`POST /api/admin/import/layout` avec le JSON plan complet.

Export du plan actuel (base de travail) : `GET /api/admin/export/layout`

Modeles : `GET /api/admin/import/templates` ou fichiers dans `data/templates/`.

### 3. Sources reelles en production

| Source enseigne | Integration SmartWay |
|-----------------|----------------------|
| PIM / MDM produits | Connecteur nightly → `POST /import/products` |
| ERP / WMS stocks | `merge` horaire sur `stock` |
| Plan AutoCAD / SVG | Conversion service → grille JSON |
| IoT / caisses | API temps reel (files d'attente) — V2 |

La config importee est persistee dans `data/store-config.json` (local) ou `/tmp` (Vercel).

## Pistes V2

Persistance cloud (Supabase), authentification sécurisée, localisation indoor réelle, optimisation TSP (2-opt), notifications push, historique multi-jours, export CSV/PDF.

> **V1.5** : état serveur sauvegardé localement (`data/demo-state.json`) ou sur `/tmp` (Vercel), panier client en `localStorage`, flux SSE pour rafraîchissement live.
