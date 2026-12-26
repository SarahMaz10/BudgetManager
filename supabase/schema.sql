-- ============================================================
--  Secret · schéma de la base de données
--  À coller dans Supabase > SQL Editor > New query, puis "Run".
--  Le script peut être relancé sans risque (il ne supprime rien).
-- ============================================================

create extension if not exists pgcrypto;

-- ===== Comptes : un nom et un code PIN, sans email =====

create table if not exists public.accounts (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 30),
  pin_hash text not null,
  pin_length int not null,
  recovery_hash text not null,
  failed_attempts int not null default 0,
  locked_until timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists accounts_name_idx on public.accounts (lower(name));

-- Les appareils connectés : chaque appareil a une session Supabase anonyme, reliée à un compte
-- une fois le nom et le code vérifiés
create table if not exists public.devices (
  auth_uid uuid primary key references auth.users on delete cascade,
  account_id uuid not null references public.accounts on delete cascade,
  created_at timestamptz not null default now()
);

-- Réglage global : fermer la création de nouveaux comptes une fois les vôtres créés
create table if not exists public.app_settings (
  id boolean primary key default true check (id),
  accounts_open boolean not null default true
);
insert into public.app_settings (id) values (true) on conflict do nothing;

-- Le compte de l'appareil qui fait la requête
create or replace function public.current_account()
returns uuid
language sql
stable
security definer
set search_path = public
as $$ select account_id from public.devices where auth_uid = auth.uid() $$;

-- ===== Données du budget (chaque ligne appartient à un compte) =====

-- Réglages (prénom, seuil d'alerte)
create table if not exists public.settings (
  user_id uuid primary key default public.current_account() references public.accounts on delete cascade,
  display_name text not null default '',
  low_threshold numeric(12,2) not null default 100,
  created_at timestamptz not null default now()
);

-- Catégories de base, proposées à chaque nouveau mois
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default public.current_account() references public.accounts on delete cascade,
  name text not null,
  emoji text not null default '💸',
  is_savings boolean not null default false,
  position int not null default 0,
  archived boolean not null default false,
  created_at timestamptz not null default now()
);

-- Un "mois" de budget : commence le jour de la paie
-- (income : ancien montant unique de la v1, remplacé par la table incomes)
create table if not exists public.periods (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default public.current_account() references public.accounts on delete cascade,
  label text not null,
  start_date date not null,
  income numeric(12,2) not null default 0 check (income >= 0),
  closed_at timestamptz,
  created_at timestamptz not null default now()
);

-- Les sources de revenu du mois (salaire, prime d'activité, APL…) : le revenu du mois est leur somme
create table if not exists public.incomes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default public.current_account() references public.accounts on delete cascade,
  period_id uuid not null references public.periods on delete cascade,
  label text not null,
  amount numeric(12,2) not null check (amount > 0),
  received_on date not null default current_date,
  created_at timestamptz not null default now()
);

-- Mise à jour depuis la v1 : l'ancien montant unique de la paie devient une source "Salaire"
alter table public.periods alter column income set default 0;
insert into public.incomes (user_id, period_id, label, amount, received_on, created_at)
select p.user_id, p.id, 'Salaire', p.income, p.start_date, p.created_at
from public.periods p
where p.income > 0
  and exists (select 1 from public.accounts a where a.id = p.user_id)
  and not exists (select 1 from public.incomes i where i.period_id = p.id);
update public.periods p set income = 0
where p.income > 0 and exists (select 1 from public.incomes i where i.period_id = p.id);

-- L'enveloppe d'une catégorie pour un mois donné (montant modifiable en cours de mois)
create table if not exists public.budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default public.current_account() references public.accounts on delete cascade,
  period_id uuid not null references public.periods on delete cascade,
  category_id uuid references public.categories on delete set null,
  name text not null,
  emoji text not null default '💸',
  amount numeric(12,2) not null default 0 check (amount >= 0),
  position int not null default 0,
  note text,
  created_at timestamptz not null default now()
);

-- Mise à jour depuis la v1.4 : une description libre sur chaque catégorie du mois
alter table public.budgets add column if not exists note text;

-- Objectifs d'épargne
create table if not exists public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default public.current_account() references public.accounts on delete cascade,
  name text not null,
  emoji text not null default '🎯',
  target numeric(12,2) check (target > 0),
  deadline date,
  archived boolean not null default false,
  position int not null default 0,
  created_at timestamptz not null default now()
);

-- Dépenses qui reviennent chaque mois (ajoutées automatiquement au nouveau mois)
create table if not exists public.recurring (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default public.current_account() references public.accounts on delete cascade,
  category_id uuid not null references public.categories on delete cascade,
  name text not null,
  amount numeric(12,2) not null check (amount > 0),
  payment_method text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default public.current_account() references public.accounts on delete cascade,
  period_id uuid not null references public.periods on delete cascade,
  budget_id uuid not null references public.budgets on delete cascade,
  amount numeric(12,2) not null check (amount > 0),
  spent_on date not null default current_date,
  note text,
  payment_method text,
  goal_id uuid references public.goals on delete set null,
  recurring_id uuid references public.recurring on delete set null,
  refund_amount numeric(12,2) check (refund_amount > 0),
  refund_from text,
  refunded_on date,
  created_at timestamptz not null default now()
);

-- Raccourcis : une dépense habituelle ajoutée en un tap
create table if not exists public.shortcuts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default public.current_account() references public.accounts on delete cascade,
  category_id uuid not null references public.categories on delete cascade,
  label text not null,
  emoji text not null default '⚡',
  amount numeric(12,2) not null check (amount > 0),
  payment_method text,
  position int not null default 0,
  created_at timestamptz not null default now()
);

-- Argent ajouté (ou retiré) d'un objectif, dont le reste de fin de mois
create table if not exists public.goal_moves (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default public.current_account() references public.accounts on delete cascade,
  goal_id uuid not null references public.goals on delete cascade,
  period_id uuid references public.periods on delete set null,
  amount numeric(12,2) not null check (amount <> 0),
  moved_on date not null default current_date,
  note text,
  created_at timestamptz not null default now()
);

-- Historique de l'argent déplacé d'une catégorie à une autre
create table if not exists public.transfers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default public.current_account() references public.accounts on delete cascade,
  period_id uuid not null references public.periods on delete cascade,
  from_budget uuid not null references public.budgets on delete cascade,
  to_budget uuid not null references public.budgets on delete cascade,
  amount numeric(12,2) not null check (amount > 0),
  created_at timestamptz not null default now()
);

-- Liste facultative dans une catégorie du mois ; cocher une ligne crée une dépense (expense_id)
create table if not exists public.todos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default public.current_account() references public.accounts on delete cascade,
  name text not null,
  done boolean not null default false,
  position int not null default 0,
  budget_id uuid references public.budgets on delete cascade,
  expense_id uuid references public.expenses on delete set null,
  created_at timestamptz not null default now()
);

-- Mise à jour depuis la v1.7, où la liste n'était pas rattachée à une catégorie
alter table public.todos add column if not exists budget_id uuid references public.budgets on delete cascade;
alter table public.todos add column if not exists expense_id uuid references public.expenses on delete set null;

create index if not exists incomes_period_idx on public.incomes (period_id);
create index if not exists budgets_period_idx on public.budgets (period_id);
create index if not exists expenses_period_idx on public.expenses (period_id);
create index if not exists expenses_budget_idx on public.expenses (budget_id);
create index if not exists goal_moves_goal_idx on public.goal_moves (goal_id);
create index if not exists transfers_period_idx on public.transfers (period_id);
create index if not exists todos_budget_idx on public.todos (budget_id);
create index if not exists todos_expense_idx on public.todos (expense_id);
create index if not exists devices_account_idx on public.devices (account_id);

-- ===== Sécurité =====
-- Chaque ligne n'est visible et modifiable que depuis un appareil connecté au compte propriétaire.
-- (Rattache aussi les tables d'une installation v1, où les lignes appartenaient à un utilisateur Supabase.)
do $$
declare t text;
begin
  foreach t in array array['settings','categories','periods','incomes','budgets','goals','recurring','expenses','shortcuts','goal_moves','transfers','todos'] loop
    execute format('alter table public.%I drop constraint if exists %I', t, t || '_user_id_fkey');
    execute format(
      'alter table public.%I add constraint %I foreign key (user_id) references public.accounts (id) on delete cascade not valid',
      t, t || '_user_id_fkey');
    execute format('alter table public.%I alter column user_id set default public.current_account()', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "proprietaire" on public.%I', t);
    execute format(
      'create policy "proprietaire" on public.%I for all to authenticated
         using (user_id = (select public.current_account()))
         with check (user_id = (select public.current_account()))', t);
  end loop;
end $$;

-- Les comptes et les appareils ne sont lisibles qu'à travers les fonctions ci-dessous
alter table public.accounts enable row level security;
alter table public.devices enable row level security;
alter table public.app_settings enable row level security;

grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
revoke all on public.accounts, public.devices, public.app_settings from anon, authenticated;

-- ===== Connexion par nom et code =====

create or replace function public._new_recovery_code()
returns text
language plpgsql
volatile
set search_path = public, extensions
as $$
begin
  return upper(encode(gen_random_bytes(6), 'hex'));
end $$;

create or replace function public._format_code(p_code text)
returns text
language sql
immutable
as $$ select substr(p_code, 1, 4) || '-' || substr(p_code, 5, 4) || '-' || substr(p_code, 9, 4) $$;

create or replace function public._account_json(a public.accounts)
returns json
language sql
stable
as $$ select json_build_object('id', a.id, 'name', a.name, 'pin_length', a.pin_length) $$;

create or replace function public._link_device(p_account uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into devices (auth_uid, account_id) values (auth.uid(), p_account)
  on conflict (auth_uid) do update set account_id = excluded.account_id, created_at = now();
end $$;

create or replace function public._locked(p_until timestamptz)
returns json
language sql
stable
as $$
  select json_build_object(
    'ok', false,
    'error', 'Trop d’essais. Réessaie dans ' || greatest(1, ceil(extract(epoch from (p_until - now())) / 60))::int || ' min.',
    'locked_until', p_until)
$$;

-- Une erreur de code : 5 erreurs de suite bloquent le compte 15 minutes
create or replace function public._failed(p_account uuid, p_message text)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare v_attempts int; v_until timestamptz;
begin
  update accounts
  set failed_attempts = failed_attempts + 1,
      locked_until = case when failed_attempts + 1 >= 5 then now() + interval '15 minutes' end
  where id = p_account
  returning failed_attempts, locked_until into v_attempts, v_until;
  if v_until is not null then
    return _locked(v_until);
  end if;
  return json_build_object('ok', false, 'error', p_message, 'remaining', 5 - v_attempts);
end $$;

create or replace function public.create_account(p_name text, p_pin text)
returns json
language plpgsql
security definer
set search_path = public, extensions
as $$
declare v_name text := trim(coalesce(p_name, '')); v_code text; a accounts;
begin
  if auth.uid() is null then
    return json_build_object('ok', false, 'error', 'Session manquante. Recharge la page.');
  end if;
  if not (select accounts_open from app_settings where id) then
    return json_build_object('ok', false, 'error', 'La création de comptes est fermée.');
  end if;
  if char_length(v_name) not between 1 and 30 then
    return json_build_object('ok', false, 'error', 'Choisis un nom de 30 caractères maximum.');
  end if;
  if coalesce(p_pin, '') !~ '^[0-9]{4,6}$' then
    return json_build_object('ok', false, 'error', 'Le code doit faire 4 à 6 chiffres.');
  end if;
  if exists (select 1 from accounts where lower(name) = lower(v_name)) then
    return json_build_object('ok', false, 'error', 'Ce nom est déjà pris.');
  end if;
  v_code := _new_recovery_code();
  insert into accounts (name, pin_hash, pin_length, recovery_hash)
  values (v_name, crypt(p_pin, gen_salt('bf', 8)), char_length(p_pin), crypt(v_code, gen_salt('bf', 8)))
  returning * into a;
  perform _link_device(a.id);
  return json_build_object('ok', true, 'account', _account_json(a), 'recovery_code', _format_code(v_code));
end $$;

create or replace function public.login(p_name text, p_pin text)
returns json
language plpgsql
security definer
set search_path = public, extensions
as $$
declare a accounts;
begin
  if auth.uid() is null then
    return json_build_object('ok', false, 'error', 'Session manquante. Recharge la page.');
  end if;
  select * into a from accounts where lower(name) = lower(trim(coalesce(p_name, '')));
  if not found then
    return json_build_object('ok', false, 'error', 'Aucun compte à ce nom.');
  end if;
  if a.locked_until > now() then
    return _locked(a.locked_until);
  end if;
  if a.pin_hash <> crypt(coalesce(p_pin, ''), a.pin_hash) then
    return _failed(a.id, 'Code incorrect.');
  end if;
  update accounts set failed_attempts = 0, locked_until = null where id = a.id;
  perform _link_device(a.id);
  return json_build_object('ok', true, 'account', _account_json(a));
end $$;

-- Déverrouillage par code sur un appareil déjà connecté
create or replace function public.verify_pin(p_pin text)
returns json
language plpgsql
security definer
set search_path = public, extensions
as $$
declare a accounts;
begin
  select * into a from accounts where id = current_account();
  if not found then
    return json_build_object('ok', false, 'error', 'Cet appareil n’est plus connecté.', 'signed_out', true);
  end if;
  if a.locked_until > now() then
    return _locked(a.locked_until);
  end if;
  if a.pin_hash <> crypt(coalesce(p_pin, ''), a.pin_hash) then
    return _failed(a.id, 'Code incorrect.');
  end if;
  update accounts set failed_attempts = 0, locked_until = null where id = a.id;
  return json_build_object('ok', true);
end $$;

-- Nouveau code, depuis l'appli déjà déverrouillée (Face ID ou code)
create or replace function public.set_pin(p_pin text)
returns json
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if current_account() is null then
    return json_build_object('ok', false, 'error', 'Cet appareil n’est plus connecté.', 'signed_out', true);
  end if;
  if coalesce(p_pin, '') !~ '^[0-9]{4,6}$' then
    return json_build_object('ok', false, 'error', 'Le code doit faire 4 à 6 chiffres.');
  end if;
  update accounts
  set pin_hash = crypt(p_pin, gen_salt('bf', 8)), pin_length = char_length(p_pin), failed_attempts = 0, locked_until = null
  where id = current_account();
  return json_build_object('ok', true, 'pin_length', char_length(p_pin));
end $$;

-- Code oublié : le code de secours permet d'en choisir un nouveau, depuis n'importe quel appareil
create or replace function public.reset_pin(p_name text, p_recovery text, p_new_pin text)
returns json
language plpgsql
security definer
set search_path = public, extensions
as $$
declare a accounts; v_code text;
begin
  if auth.uid() is null then
    return json_build_object('ok', false, 'error', 'Session manquante. Recharge la page.');
  end if;
  select * into a from accounts where lower(name) = lower(trim(coalesce(p_name, '')));
  if not found then
    return json_build_object('ok', false, 'error', 'Aucun compte à ce nom.');
  end if;
  if a.locked_until > now() then
    return _locked(a.locked_until);
  end if;
  if a.recovery_hash <> crypt(upper(regexp_replace(coalesce(p_recovery, ''), '[^0-9A-Fa-f]', '', 'g')), a.recovery_hash) then
    return _failed(a.id, 'Code de secours incorrect.');
  end if;
  if coalesce(p_new_pin, '') !~ '^[0-9]{4,6}$' then
    return json_build_object('ok', false, 'error', 'Le code doit faire 4 à 6 chiffres.');
  end if;
  v_code := _new_recovery_code();
  update accounts
  set pin_hash = crypt(p_new_pin, gen_salt('bf', 8)), pin_length = char_length(p_new_pin),
      recovery_hash = crypt(v_code, gen_salt('bf', 8)), failed_attempts = 0, locked_until = null
  where id = a.id
  returning * into a;
  perform _link_device(a.id);
  return json_build_object('ok', true, 'account', _account_json(a), 'recovery_code', _format_code(v_code));
end $$;

create or replace function public.new_recovery_code()
returns json
language plpgsql
security definer
set search_path = public, extensions
as $$
declare v_code text;
begin
  if current_account() is null then
    return json_build_object('ok', false, 'error', 'Cet appareil n’est plus connecté.', 'signed_out', true);
  end if;
  v_code := _new_recovery_code();
  update accounts set recovery_hash = crypt(v_code, gen_salt('bf', 8)) where id = current_account();
  return json_build_object('ok', true, 'recovery_code', _format_code(v_code));
end $$;

create or replace function public.me()
returns json
language sql
stable
security definer
set search_path = public
as $$ select _account_json(a) from accounts a where a.id = current_account() $$;

create or replace function public.logout()
returns void
language sql
security definer
set search_path = public
as $$ delete from devices where auth_uid = auth.uid() $$;

-- Dernier recours, à lancer soi-même dans le SQL Editor de Supabase :
--   select admin_reset_pin('Prénom', '1234');
create or replace function public.admin_reset_pin(p_name text, p_new_pin text)
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if coalesce(p_new_pin, '') !~ '^[0-9]{4,6}$' then
    raise exception 'Le code doit faire 4 à 6 chiffres';
  end if;
  update accounts
  set pin_hash = crypt(p_new_pin, gen_salt('bf', 8)), pin_length = char_length(p_new_pin), failed_attempts = 0, locked_until = null
  where lower(name) = lower(trim(p_name));
  if not found then
    raise exception 'Aucun compte à ce nom';
  end if;
  return 'Code changé pour ' || p_name;
end $$;

revoke execute on function
  public._new_recovery_code(), public._link_device(uuid), public._failed(uuid, text), public.admin_reset_pin(text, text)
from public, anon, authenticated;

revoke execute on function
  public.create_account(text, text), public.login(text, text), public.verify_pin(text), public.set_pin(text),
  public.reset_pin(text, text, text), public.new_recovery_code(), public.me(), public.logout()
from public, anon;

grant execute on function
  public.create_account(text, text), public.login(text, text), public.verify_pin(text), public.set_pin(text),
  public.reset_pin(text, text, text), public.new_recovery_code(), public.me(), public.logout(), public.current_account()
to authenticated;

-- ===== Budget =====

-- Déplace de l'argent entre deux catégories du même mois, en une seule opération
create or replace function public.move_budget(p_from uuid, p_to uuid, p_amount numeric)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare v_period uuid;
begin
  if p_amount is null or p_amount <= 0 then
    raise exception 'Montant invalide';
  end if;
  select period_id into v_period from budgets where id = p_from;
  if v_period is null or p_from = p_to
     or not exists (select 1 from budgets where id = p_to and period_id = v_period) then
    raise exception 'Catégories introuvables';
  end if;
  update budgets set amount = amount - p_amount where id = p_from;
  update budgets set amount = amount + p_amount where id = p_to;
  insert into transfers (period_id, from_budget, to_budget, amount)
  values (v_period, p_from, p_to, p_amount);
end $$;

grant execute on function public.move_budget(uuid, uuid, numeric) to authenticated;

-- Appelée chaque jour par Vercel pour que le projet gratuit ne soit pas mis en pause
create or replace function public.ping()
returns integer
language sql
stable
as $$ select 1 $$;

grant execute on function public.ping() to anon, authenticated;
