-- =====================================================================
--  Cali Tracker — schéma Supabase (PostgreSQL)
--  À exécuter une fois dans Supabase > SQL Editor. Script idempotent.
--
--  Principes :
--   * Une ligne = (user_id, id) : les ids locaux sont des textes générés côté client
--     (UUID, ou "ex-full-planche" pour les exercices d'usine, identiques chez tous les utilisateurs).
--   * RLS activée sur toutes les tables : chaque utilisateur ne voit et n'écrit que ses lignes.
--   * updated_at = horodatage client (ms) -> résolution de conflits "dernier écrit gagne".
--   * synced_at  = horodatage SERVEUR (trigger) -> curseur de téléchargement insensible aux horloges décalées.
--   * deleted_at = suppression logique (propage les suppressions entre appareils).
-- =====================================================================

-- ---------- Fonction trigger : horodatage serveur ----------
create or replace function public.set_synced_at()
returns trigger
language plpgsql
as $$
begin
  new.synced_at := now();
  return new;
end;
$$;

-- ---------- exercises ----------
create table if not exists public.exercises (
  user_id                uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id                     text        not null,
  name                   text        not null,
  category               text        not null check (category in ('Push','Pull','Straight-Arm Push','Straight-Arm Pull','Core','Legs')),
  metric_type            text        not null check (metric_type in ('reps','seconds','both')),
  impact_weights         jsonb       not null,
  default_impact_weights jsonb,
  is_custom              boolean     not null default false,
  updated_at             bigint      not null,
  deleted_at             bigint,
  synced_at              timestamptz not null default now(),
  primary key (user_id, id)
);

-- ---------- workouts ----------
create table if not exists public.workouts (
  user_id                uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id                     text        not null,
  date                   bigint      not null,
  name                   text        not null,
  duration_seconds       integer     not null default 0,
  notes                  text        not null default '',
  post_workout_feedback  jsonb,
  updated_at             bigint      not null,
  deleted_at             bigint,
  synced_at              timestamptz not null default now(),
  primary key (user_id, id)
);

-- ---------- workout_sets ----------
-- Pas de clé étrangère vers exercises/workouts : l'ordre d'arrivée des lots n'est pas garanti
-- et un exercice peut être supprimé alors que l'historique le référence encore.
create table if not exists public.workout_sets (
  user_id                uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id                     text        not null,
  workout_id             text        not null,
  exercise_id            text        not null,
  set_order              integer     not null,
  reps                   numeric,
  duration_seconds       numeric,
  added_weight_kg        numeric     not null default 0,
  rpe                    numeric     check (rpe is null or (rpe >= 1 and rpe <= 10)),
  is_warmup              boolean     not null default false,
  completed_at           bigint      not null,
  updated_at             bigint      not null,
  deleted_at             bigint,
  synced_at              timestamptz not null default now(),
  primary key (user_id, id)
);

-- ---------- sra_calibration (une ligne par utilisateur : id = 'default') ----------
create table if not exists public.sra_calibration (
  user_id                uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id                     text        not null default 'default',
  nervous_tau_hours      numeric     not null check (nervous_tau_hours  > 0),
  muscular_tau_hours     numeric     not null check (muscular_tau_hours > 0),
  tendon_tau_hours       numeric     not null check (tendon_tau_hours   > 0),
  updated_at             bigint      not null,
  deleted_at             bigint,
  synced_at              timestamptz not null default now(),
  primary key (user_id, id)
);

-- ---------- Index de téléchargement incrémental ----------
create index if not exists exercises_sync_idx       on public.exercises       (user_id, synced_at);
create index if not exists workouts_sync_idx        on public.workouts        (user_id, synced_at);
create index if not exists workout_sets_sync_idx    on public.workout_sets    (user_id, synced_at);
create index if not exists sra_calibration_sync_idx on public.sra_calibration (user_id, synced_at);
create index if not exists workout_sets_workout_idx on public.workout_sets    (user_id, workout_id);

-- ---------- Triggers synced_at ----------
drop trigger if exists exercises_synced_at       on public.exercises;
drop trigger if exists workouts_synced_at        on public.workouts;
drop trigger if exists workout_sets_synced_at    on public.workout_sets;
drop trigger if exists sra_calibration_synced_at on public.sra_calibration;

create trigger exercises_synced_at       before insert or update on public.exercises
  for each row execute function public.set_synced_at();
create trigger workouts_synced_at        before insert or update on public.workouts
  for each row execute function public.set_synced_at();
create trigger workout_sets_synced_at    before insert or update on public.workout_sets
  for each row execute function public.set_synced_at();
create trigger sra_calibration_synced_at before insert or update on public.sra_calibration
  for each row execute function public.set_synced_at();

-- ---------- Row Level Security ----------
alter table public.exercises       enable row level security;
alter table public.workouts        enable row level security;
alter table public.workout_sets    enable row level security;
alter table public.sra_calibration enable row level security;

drop policy if exists "own rows" on public.exercises;
drop policy if exists "own rows" on public.workouts;
drop policy if exists "own rows" on public.workout_sets;
drop policy if exists "own rows" on public.sra_calibration;

-- L'utilisateur authentifié n'accède qu'à ses propres lignes (lecture ET écriture).
create policy "own rows" on public.exercises
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own rows" on public.workouts
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own rows" on public.workout_sets
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own rows" on public.sra_calibration
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Aucun accès pour le rôle anonyme (non connecté).
revoke all on public.exercises, public.workouts, public.workout_sets, public.sra_calibration from anon;
grant select, insert, update, delete
  on public.exercises, public.workouts, public.workout_sets, public.sra_calibration to authenticated;
