# CLAUDE.md — Mémoire persistante du projet « Calisthénie Tracker »

> Ce fichier est la source de vérité du projet. **Le lire en entier avant chaque tâche.**
> Le mettre à jour après chaque modification terminée et vérifiée.

---

## 1. Vision du projet

Application complète de suivi d'entraînement spécialisée en **calisthénie** (ergonomie inspirée de *Strong*, adaptée aux mouvements au poids du corps et aux éléments statiques).

### 1.1 Plateformes & Offline-First
- PWA **React + TypeScript + Vite + Tailwind CSS**, utilisable sur iPhone, Android et PC.
- Design **Dark Mode minimaliste** : noir profond + accents violets.
- Fonctionne **à 100 % hors-ligne** pendant l'entraînement grâce à une base locale **Dexie.js (IndexedDB)**.
- Synchronisation automatique avec le cloud **Supabase** dès qu'une connexion est disponible.

### 1.2 Suivi d'entraînement & Surcharge progressive
- Saisie rapide des séries : **reps**, **temps sous tension (s)**, **lest**, **RPE**.
- Catalogue complet d'exercices de calisthénie (Full Planche, Front Lever, Planche Press, 90° Push-ups, Iron Cross, Maltese, etc.).
- Affichage immédiat du **PR absolu** et des **performances de la dernière séance** à côté de chaque exercice.

### 1.3 Moteur SRA & Dashboard de récupération
- Modélisation Stress-Recovery-Adaptation (surcompensation) sur **3 axes** :
  1. **Système Nerveux**
  2. **Système Musculaire**
  3. **Système Tendineux/Articulaire**
- Pondération par l'intensité et la nature des exercices (notamment leviers bras tendus).
- Fin de séance : ressenti utilisateur (fraîcheur nerveuse, fatigue musculaire, sensibilité tendineuse) → calibrage dynamique des constantes de récupération.

### 1.4 Analytique long terme
- Évolution des performances, records et volumes sur plusieurs mois/années.

---

## 2. Règles de travail (STRICTES)

### 2.1 Mémoire & Changelog vivant
1. **Avant chaque tâche/prompt** : lire `CLAUDE.md` (vision, architecture, schémas BDD, choix techniques).
2. **Après chaque modification terminée et vérifiée**, mettre à jour `CLAUDE.md` :
   - Documenter architecture, modèles de données et conventions au fur et à mesure (ne jamais casser l'existant, ne pas dupliquer de logique).
   - Ajouter une entrée datée dans `## Journal des modifications` : ce qui a été fait, fichiers créés/modifiés, points d'attention pour la suite.

### 2.2 Workflow Git systématique
- Dépôt Git initialisé, `.gitignore` propre (`node_modules`, `dist`, `.env`, `.env.local`, …).
- **Règle d'or** : après CHAQUE fonctionnalité/correction/modification terminée (et `CLAUDE.md` à jour) :
  1. `git add .`
  2. `git commit -m "<type>: <description claire>"` (types : `feat`, `fix`, `chore`, `docs`, `refactor`, `style`, `test`, `perf`)
  3. `git push` (remote `origin` configuré : `https://github.com/Morfrid/cali_app.git`). Si le push échoue, le signaler explicitement.

---

## 3. Stack technique (cible)

| Domaine | Choix |
|---|---|
| Framework | React + TypeScript (strict) |
| Build | Vite |
| Style | Tailwind CSS (dark mode par défaut) |
| PWA | vite-plugin-pwa (service worker, manifest) |
| BDD locale | Dexie.js (IndexedDB) — source de vérité pendant l'usage |
| Cloud | Supabase (Postgres + Auth) — synchronisation différée |
| Graphiques | À choisir au moment du dashboard (noter ici le choix) |

## 4. Design
- Fond noir profond (ex. `#0a0a0a`), surfaces `#141414`/`#1c1c1c`, accent violet (ex. `#8b5cf6` / `violet-500`).
- Minimaliste, lisible, saisie rapide à une main sur mobile (grandes zones tactiles).

## 5. Architecture
_À documenter au fur et à mesure (structure des dossiers, modules, conventions)._ Aucun code applicatif pour l'instant.

## 6. Modèles de données
_À documenter (schéma Dexie, tables Supabase, stratégie de sync : ids UUID côté client, `updatedAt`, `deletedAt` soft-delete, file d'attente de sync)._

## 7. Conventions de code
- TypeScript strict, pas de `any`.
- Composants fonctionnels + hooks ; logique métier (SRA, PR, sync) dans des modules purs testables, séparés de l'UI.
- Textes UI en français.
- Commits : Conventional Commits.

## 8. Points d'attention / décisions ouvertes
- Choix de la lib de graphiques et de l'état global (Zustand ?) à trancher au Prompt 1.
- Modèle SRA exact (constantes par axe, calibrage par ressenti) à spécifier avant implémentation.

---

## Journal des modifications

### 2026-12-01 — Initialisation
- Création de `CLAUDE.md` (vision, règles de travail, stack cible, conventions) et `.gitignore`.
- Dépôt Git déjà initialisé, remote `origin` = `https://github.com/Morfrid/cali_app.git`.
- Aucun code applicatif. **Prochaine étape** : Prompt 1 (structure de l'application).
