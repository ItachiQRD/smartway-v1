# Guide de test — SmartWay

Ce document s'adresse aux testeurs. Il décrit comment accéder à l'application, les scénarios à dérouler, ce qui est attendu, et comment signaler un problème.

## Accès

| Environnement | URL |
|---|---|
| Local | http://localhost:3000 (après `npm install && npm start`) |
| Production | l'URL Vercel fournie par l'équipe |

**Aucun compte à créer** : cliquez sur un profil (Client, Collaborateur ou Manager) et vous êtes connecté avec un utilisateur de démo (Alex, Sophie ou Léa). Les boutons en haut de l'application permettent de changer de rôle à tout moment.

**Toutes les données sont fictives et simulées.** Elles évoluent automatiquement toutes les 2 secondes (files d'attente, fréquentation, ventes).

## Outils testeur intégrés

- **↺ Réinitialiser la démo** (bas de la barre latérale) : remet demandes, tâches, stocks, catalogue et panier à l'état initial. À utiliser avant chaque campagne de test.
- **🐞 Signaler un problème** (bas de la barre latérale) : ouvre un ticket GitHub.
- **▶ Présentation** (barre du haut) : visite guidée automatique de ~90 s, utile pour découvrir le périmètre avant de tester librement.
- **Version** : affichée en bas de la barre latérale (à recopier dans les rapports de bug), aussi disponible sur `GET /api/health`.

## Scénarios à dérouler

### Parcours 1 — Client fait ses courses (~5 min)

1. Depuis la landing, choisir **Client**.
2. Accueil : ajouter 1 ou 2 produits depuis les promotions (bouton `+`).
3. **Recherche** : chercher « lait », filtrer par rayon, ouvrir la fiche d'un produit, l'ajouter.
4. **Ma liste** : vérifier les quantités, le budget estimé et les économies promo.
5. **Lancer mon parcours** : le plan affiche un itinéraire numéroté, un temps estimé et le prochain rayon. Cliquer **Produit trouvé** pour avancer d'étape en étape.
6. Depuis le parcours, **Demander de l'aide** sur un produit (choisir l'urgence, ajouter un message).
7. **Voir les caisses** : une caisse est recommandée ; essayer **Scan & Go**.

**Attendu** : navigation fluide, pas d'écran bloqué, le panier survit à un rechargement de page (F5).

### Parcours 2 — Collaborateur traite les demandes (~4 min)

1. Basculer en **Collaborateur** (bouton en haut).
2. **Tableau de bord** : la demande d'aide créée au parcours 1 apparaît dans « Demandes clients ».
3. **Demandes clients** : Accepter → En cours → Clôturer la demande. Ajouter un commentaire interne.
4. **Stocks & réassorts** : filtrer par « Ruptures », faire un **Réassort**, créer une **+ Tâche**.
5. **Tâches** : marquer la tâche « terminée » (le produit est réapprovisionné).
6. **Alertes** : vérifier la cohérence avec les ruptures et demandes en cours.

**Attendu** : la demande du client change de statut en temps réel (visible côté client dans « Mes demandes »), les compteurs de la barre latérale se mettent à jour.

### Parcours 3 — Manager pilote le magasin (~3 min)

1. Basculer en **Manager**.
2. **Tableau de bord** : KPIs (visiteurs, panier moyen, satisfaction), graphiques de fréquentation et files d'attente qui bougent toutes les 2-3 s.
3. **Performance rayons** : classement des rayons, top recherches, produits souvent introuvables.
4. **Heatmap des flux** : zones chaudes/froides sur le plan + recommandation.
5. **Alertes opérationnelles** : liste priorisée (haute/moyenne).

**Attendu** : les chiffres évoluent sans recharger la page ; la demande traitée au parcours 2 apparaît dans le suivi des demandes.

### Parcours 4 — Robustesse (~3 min)

- Recharger la page (F5) en plein parcours client : le panier et le parcours sont conservés.
- Ouvrir l'app dans deux onglets (client + collaborateur) : une demande créée dans l'un apparaît dans l'autre en quelques secondes.
- Réduire la fenêtre en largeur mobile : le menu burger fonctionne, rien ne déborde.
- Cliquer **↺ Réinitialiser la démo** : tout revient à l'état initial.
- Se déconnecter (**Quitter**) : retour à la landing, le panier est vidé.

## Vérification automatique (développeurs / CI)

```bash
npm start          # terminal 1
npm run smoke      # terminal 2 — 26 vérifications API de bout en bout
```

Contre un déploiement : `BASE_URL=https://votre-url.vercel.app npm run smoke` (PowerShell : `$env:BASE_URL="..."; npm run smoke`).

## Limites connues (ne pas signaler)

- Paiement, scan produit et géolocalisation indoor sont **simulés** (hors périmètre V1).
- Sur Vercel, l'état peut se réinitialiser après une période d'inactivité (stockage `/tmp` éphémère).
- Les données (produits, clients, KPIs) sont fictives et générées.

## Signaler un bug

Ouvrir un ticket : https://github.com/ItachiQRD/smartway-v1/issues/new — ou utiliser le lien **🐞 Signaler un problème** dans l'application.

Merci d'inclure :

```
Version        : (bas de la barre latérale, ex. SmartWay v1.0.0 · local)
Environnement  : local / Vercel + navigateur et OS
Rôle           : Client / Collaborateur / Manager
Page           : ex. client/parcours
Étapes         : 1. ... 2. ... 3. ...
Attendu        : ...
Constaté       : ... (+ capture d'écran si possible)
```
