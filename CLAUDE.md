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
```
index.html, vite.config.ts (React + Tailwind v4 via @tailwindcss/vite + VitePWA autoUpdate), tsconfig.json
public/icon.svg                 icône PWA (SVG ; TODO PNG 192/512 + maskable pour iOS/Android)
src/main.tsx                    appelle initDatabase() puis monte <App/>
src/App.tsx                     état d'onglet (useState, pas de router) + layout nav
src/index.css                   Tailwind + thème (@theme : bg, card, line, accent, ink, muted, nervous, muscular, tendon)
src/db/types.ts                 types du domaine (source de vérité des modèles)
src/db/database.ts              classe Dexie `db`, initDatabase() (seed idempotent), re-exporte les types
src/db/seedExercises.ts         35 exercices d'usine + buildSeedExercises(), slug()
src/hooks/useLiveQuery.ts       hook réactif maison basé sur Dexie liveQuery (pas de dexie-react-hooks)
src/components/Navigation.tsx   barre basse (mobile) / latérale (md+), 4 onglets : workout, history, sra, exercises
src/components/ExerciseLibrary.tsx  onglet Exercices : recherche, filtres catégorie + mesure, liste
src/components/ExerciseModal.tsx    création / édition (sliders 0.1–1.0), reset, suppression (custom)
src/components/ImpactBars.tsx, exerciseUtils.ts   barres d'impact, libellés, SYSTEMS (couleurs par axe)
```
Onglets : Séance, SRA & Récup et Historique implémentés ; Historique implémenté (`Placeholder.tsx` supprimé).
Tailwind : utiliser les tokens du thème (`bg-card`, `text-muted`, `border-line`, `text-accent-soft`, …) plutôt que des hex.

**Séance (Prompt 2)** :
```
src/lib/draft.ts           brouillon de séance (WorkoutDraft/DraftExercise/DraftSet, champs en string), persistance localStorage
                           (clés cali.workoutDraft.v1, cali.restSettings.v1), toValues(), parseNum()
src/lib/workoutStats.ts    loadExerciseStats() (dernière séance + PR), beatsPr/addToPr, setVolume, fmtSet/fmtPrev
src/lib/feedback.ts        bip WebAudio (unlockAudio dans un geste user), vibration, Wake Lock écran
src/components/WorkoutTracker.tsx  écran de démarrage (vide / depuis séance précédente) + séance active (chrono, réglage repos)
src/components/ExerciseBlock.tsx   badges « Dernière fois » / « All-Time PR », tableau de séries adaptatif, badge NEW PR
src/components/ExercisePicker.tsx  sélecteur (recherche + catégories) ; Chips.tsx partagé avec ExerciseLibrary
src/components/RestTimer.tsx       compte à rebours (timestamp de fin), ±15 s, passer, bip+vibration à 0
src/components/FinishModal.tsx     calibration post-séance : 3 sliders 1–10 + notes
```
Règles métier :
- La séance en cours vit dans le brouillon localStorage (survit au rechargement) ; Dexie n'est écrit qu'au « Terminer » (transaction workouts + workoutSets). Seules les séries validées sont sauvegardées ; `setOrder` = ordre global dans la séance (1..n).
- Volume d'une série = (reps ou secondes) × lest si lest > 0, sinon (reps ou secondes). PR = max secondes, max reps, max lest, max volume (séries de travail uniquement, échauffements exclus).
- « NEW PR » : une série validée dépasse l'un des 4 records (historique + séries validées plus haut dans la séance) ; jamais affiché si l'exercice n'a aucun historique.
- Valider une série avec champs vides les pré-remplit (série précédente, sinon même rang de la dernière séance). Toucher le numéro de série bascule en échauffement (« W »).
- Repos : 30–300 s (pas 15 s), auto après validation (réglable, mémorisé) ; alerte sonore/vibration à 0. iOS ne bipe pas écran verrouillé : le Wake Lock garde l'écran allumé pendant la séance.
- Feedback post-séance → `workouts.postWorkoutFeedback` (nervousFeeling 1=épuisé…10=frais ; muscularSoreness 1=aucune…10=extrême ; tendonSensitivity 1=zéro…10=très sensible). Ces notes alimentent l'auto-calibration des τ (voir Moteur SRA).

**Moteur SRA (Prompt 3)** :
```
src/utils/sraEngine.ts       fonctions PURES (aucun import Dexie/React) : stress, readiness, simulate, analyse, calibration, recommandation
src/utils/sraStore.ts        pont Dexie : loadImpulses() (60 j), loadTaus(), resetCalibration(), calibrateAfterWorkout(workoutId)
src/components/SraDashboard.tsx   3 jauges, graphique Recharts (-7 j / +7 j), recommandation, carte des τ
```
Modèle (par système k) : `Readiness_k(t) = 100 + 25 · Σ_i (S_i,k / REF_k) · [ 2·e^(−Δ/(2τ_k)) − 3·e^(−Δ/τ_k) ]`, Δ en heures depuis la série i.
- Stress d'une série (hors échauffement) : `rpeFactor = (rpe/10)^2.5` (RPE absent → 8) × `load` × poids d'impact de l'exercice. `load` = secondes (metricType seconds) ou reps (reps), × `(1 + lest/70)` ; « both » = reps + secondes. Lest négatif borné à ×0.1 min.
- Fatigue (−3·e^(−Δ/τ)) décroît avec τ ; adaptation (+2·e^(−Δ/2τ)) plus lente → impact net initial = −25·S/REF, puis dépassement de 100 % (surcompensation). Au repos long, tout revient à 100 %. Clamp 30–125.
- Constantes (`sraEngine.ts`) : REF_STRESS nerveux 55 / musculaire 70 / tendineux 45 (à affiner avec l'usage réel), DIP_PER_REF 25, ADAPT_GAIN 2, ADAPT_TAU_MULT 2.
- Seuils : <85 fatigué · 85–95 partiel · 95–100 récupéré · 100–110 surcompensation (zone verte) · >110 très frais.
- L'historique utilise les poids d'impact ACTUELS des exercices (modifier un curseur recalcule tout le passé). Impulsion horodatée à `workoutSets.completedAt`.
- Auto-calibration (`calibrateTaus`) : après chaque séance enregistrée, ressenti → readiness vécue (60 + 45·q ; nerveux q=(f−1)/9, musculaire/tendon q=1−(s−1)/9) ; écart = prédit − vécu ; |écart| < 5 ignoré ; `τ ← τ·(1 + 0.15·clamp(écart/40, −1, 1))`, borné (nerveux 24–120, musculaire 24–96, tendon 48–192). Exemple : prédit 95 %, tendon 7/10 → vécu 75 % → τ_tendon +7,5 %. Limite : la prédiction inclut la séance qui vient d'être faite (heuristique, pas une régression).
- `calibrateAfterWorkout` est appelé dans `WorkoutTracker.save()` après la transaction (erreurs loguées, séance jamais perdue).

**Historique & Analytique (Prompt 4)** :
```
src/utils/analytics.ts     PUR : summarizeWorkouts (résumé + PR par séance), exerciseSessions, exerciseRecords, difficultyScore, filterRange
src/utils/backup.ts        export/import JSON : buildBackup, downloadBackup, parseBackup (validation stricte), restoreBackup(merge|replace, transaction)
src/components/HistoryAndAnalytics.tsx  onglet Historique : sous-onglets « Séances » / « Progression par exercice », bouton paramètres
src/components/WorkoutEditModal.tsx     édition d'une séance passée (nom, date, notes, ressenti, séries) + suppression
src/components/ExerciseProgress.tsx     graphiques (record cumulé, volume/séance) + tableau des records, plages 1 mois / 3 mois / 1 an / Tout
src/components/SettingsModal.tsx        export / import JSON (fusionner ou tout remplacer)
```
Règles :
- « PR battu » d'une séance : série de travail dépassant l'un des 4 records (durée, reps, lest, volume) de l'historique antérieur (même ordre chronologique que le badge NEW PR en séance) ; la 1re réalisation d'un exercice n'est pas un PR.
- Volume d'une séance (liste) = nb de séries + total reps + total secondes (unités non mélangées). Volume par exercice (graphique) = Σ setVolume.
- Score de difficulté (« meilleure série estimée ») = capacité équivalente RPE 10 : reps + (10−RPE) ; isométrie : secondes × (1 + 0,1 × (10−RPE)) ; × (1 + lest/70) ; RPE absent = 10.
- Modifier la date d'une séance décale aussi `completedAt` de ses séries (cohérence du moteur SRA). Modifier/supprimer une séance n'est PAS recalibré dans les τ (calibration uniquement à l'enregistrement initial).
- Sauvegarde : `{ app:'cali-tracker', version:1, exportedAt, tables:{exercises, workouts, workoutSets, sraCalibration} }`. L'import valide tout avant d'écrire et s'exécute dans une transaction (échec = rien de modifié). Le brouillon de séance en cours (localStorage) n'est pas exporté.
- Suppressions : définitives et locales (pas de tombstone) — à traiter avant la sync Supabase.

## 6. Modèles de données
BDD Dexie `cali-tracker` (version 1). Ids = chaînes (UUID via `crypto.randomUUID()` ; exercices d'usine : `ex-<slug du nom>`). `syncStatus: 'pending' | 'synced'`.
- `exercises` (`id, name, category, metricType, isCustom, syncStatus`) : `impactWeights {nervous, muscular, tendinous}` (0.1–1.0, valeurs actives, éditables pour TOUS les exercices) ; `defaultImpactWeights` (valeurs d'usine, absent si custom → sert au bouton « Réinitialiser ») ; `updatedAt`.
  Catégories : Push | Pull | Straight-Arm Push | Straight-Arm Pull | Core | Legs. metricType : reps | seconds | both.
- `workouts` (`id, date, syncStatus`) : date (ms), name, durationSeconds, notes, `postWorkoutFeedback?` {nervousFeeling, muscularSoreness, tendonSensitivity}.
- `workoutSets` (`id, workoutId, exerciseId, [workoutId+setOrder], completedAt, syncStatus`) : setOrder, reps|null, durationSeconds|null, addedWeightKg, rpe|null (1–10), isWarmup, completedAt.
- `sraCalibration` (`id`) : une ligne `id='default'` : nervousTauHours 60, muscularTauHours 48, tendonTauHours 96, lastUpdated.
Seed : `initDatabase()` insère les 35 exercices si la table est vide et la calibration par défaut si absente. Les bras tendus (Planche, Front Lever, Iron Cross, Maltese) ont nervous/tendinous ≥ 0.85.
À prévoir pour la sync : `updatedAt` n'existe encore que sur `exercises` (à ajouter aux autres tables avec un `version(2)` Dexie) + soft-delete.

## 7. Conventions de code
- TypeScript strict, pas de `any`.
- Composants fonctionnels + hooks ; logique métier (SRA, PR, sync) dans des modules purs testables, séparés de l'UI.
- Textes UI en français.
- Commits : Conventional Commits.

## 8. Points d'attention / décisions ouvertes
- Recharts retenu pour les graphiques. État global : aucun pour l'instant (useState + Dexie liveQuery) ; trancher si besoin pour la séance en cours.
- Environnement dev : disque C: quasi plein et mémoire faible → `tsc`/`vite build` peuvent planter ponctuellement en OOM ; relancer. Scripts : `npm run build` utilise `tsc --noEmit`.
- Modèle SRA exact (constantes par axe, calibrage par ressenti) à spécifier avant implémentation.

---

## Journal des modifications

### 2026-12-01 — Initialisation
- Création de `CLAUDE.md` (vision, règles de travail, stack cible, conventions) et `.gitignore`.
- Dépôt Git déjà initialisé, remote `origin` = `https://github.com/Morfrid/cali_app.git`.
- Aucun code applicatif. **Prochaine étape** : Prompt 1 (structure de l'application).

### 2026-12-01 — Prompt 1 : socle PWA + schéma Dexie + onglet Exercices
- Projet Vite + React 19 + TS strict + Tailwind v4 + vite-plugin-pwa (manifest, service worker) ; deps : dexie, lucide-react, recharts, clsx.
- Créés : `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`, `public/icon.svg`, tout `src/` (voir §5).
- Schéma Dexie v1 (4 tables) + seed de 35 exercices avec poids d'impact réalistes (§6).
- Onglet « Exercices » : recherche, filtres catégorie/mesure (« both » apparaît dans les deux filtres de mesure), création d'exercice perso, édition des 3 curseurs sur tous les exercices, badge « Calibré »/« Perso », réinitialisation par défaut. Nom/catégorie/mesure verrouillés pour les exercices d'usine.
- Navigation 4 onglets (bas sur mobile, latérale sur desktop).
- Vérifié : `tsc --noEmit` OK, `vite build` OK (sw.js + manifest générés). Non testé visuellement dans un navigateur.
- Points d'attention : icônes PNG PWA à ajouter ; `updatedAt` sur les autres tables avant la sync ; npm cache vidé pour libérer de l'espace disque.

### 2026-12-01 — Prompt 2 : onglet Séance
- Créés : `src/lib/{draft,workoutStats,feedback}.ts`, `src/components/{WorkoutTracker,ExerciseBlock,ExercisePicker,RestTimer,FinishModal,Chips}.tsx`. Modifiés : `App.tsx` (onglet Séance par défaut), `ExerciseLibrary.tsx` (utilise `Chips` partagé), `index.css` (animation `pr-pop`).
- Fonctionnel : démarrage vide ou depuis un modèle (10 dernières séances), chrono global, repos configurable + auto, sélecteur d'exercice, badges Dernière fois / PR, tableau adaptatif (reps / sec / lest / RPE 6–10 par 0.5), NEW PR, calibration post-séance enregistrée dans Dexie.
- Vérifié : `tsc --noEmit` et `vite build` OK. NON testé manuellement dans un navigateur (saisie, son, vibration à valider sur téléphone).
- Points d'attention : l'écran Historique n'existe pas encore (séances sauvegardées mais non consultables) ; pas de suppression/édition d'une séance passée ; pas de schéma de série « drop/superset ».

### 2026-12-01 — Prompt 3 : moteur SRA + dashboard
- Créés : `src/utils/sraEngine.ts`, `src/utils/sraStore.ts`, `src/components/SraDashboard.tsx`. Modifiés : `WorkoutTracker.tsx` (appel `calibrateAfterWorkout` après sauvegarde), `App.tsx` (onglet SRA).
- Dashboard : 3 jauges (% , statut, temps avant 100 % / pic), graphique Recharts 14 jours (ligne « Maintenant », zone verte 100–110 %, seuil 85 %, bascule par système, tooltip), recommandation textuelle, carte des τ avec réinitialisation.
- Vérifié : `tsc` + `vite build` OK ; moteur testé par script Node (une séance planche 5×8 s RPE 9 : creux ≈ 87–95 %, retour ≈ 12–50 h, pic ≈ 3–8 j, calibration +7,5 % sur l'exemple). UI non testée visuellement.
- Points d'attention : les constantes REF_STRESS / DIP sont des estimations à ajuster à l'usage ; le pic tendineux (~8 j) peut sortir de la fenêtre de 7 j projetés ; pas de test unitaire automatisé (aucun framework de test installé) — à ajouter (Vitest) pour le moteur.

### 2026-12-01 — Prompt 4 : Historique, progression par exercice, sauvegarde JSON
- Créés : `src/utils/{analytics,backup}.ts`, `src/components/{HistoryAndAnalytics,WorkoutEditModal,ExerciseProgress,SettingsModal}.tsx`. Modifiés : `App.tsx`, `ExercisePicker.tsx` (prop `title`). Supprimé : `Placeholder.tsx`.
- Liste des séances (date, durée, volume, badges PR avec type de record), modification complète et suppression d'une séance ; progression par exercice (record cumulé en mode Hold/Reps, Lest ou Score ; volume par séance ; tableau des records) avec plages 1 mois / 3 mois / 1 an / Tout ; export/import JSON dans la modale Paramètres (engrenage de l'Historique).
- Vérifié : `tsc` + `vite build` OK ; logique PR / sessions / score testée par script Node. UI et import/export de fichier non testés dans un navigateur.
- Points d'attention : ajout d'une série ou d'un exercice à une séance passée impossible (seulement édition/suppression) ; pas de pagination (toute la base est chargée en mémoire, OK pour des milliers de séries) ; tombstones de suppression à prévoir pour la sync.
