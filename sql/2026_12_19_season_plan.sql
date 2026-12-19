-- Season Planung: one row per player or section header, ordered by position.
-- Run once via Supabase SQL editor.

create table if not exists public.season_plan_rows (
  id uuid primary key default gen_random_uuid(),
  position double precision not null,
  kind text not null default 'player' check (kind in ('player', 'header')),
  name text not null default '',
  current_class text,
  current_spec text,
  next_class text,
  next_spec text,
  alt_class text,
  alt_spec text,
  note text,
  fix boolean not null default false,
  helper boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists season_plan_rows_position_idx on public.season_plan_rows(position);

alter table public.season_plan_rows enable row level security;

drop policy if exists "season_plan_rows full access" on public.season_plan_rows;
create policy "season_plan_rows full access" on public.season_plan_rows
  for all to anon, authenticated using (true) with check (true);

alter publication supabase_realtime add table public.season_plan_rows;

-- Seed from the "Whatever Midnight S2 Planung" sheet (Kader tab).
-- current_* = the S2 "1. Wahl" column; spec only where the sheet's role made it unambiguous.
insert into public.season_plan_rows (position, name, current_class, current_spec, note, helper) values
  ( 1, 'André',      'Hunter',       null,           null, false),
  ( 2, 'Angie',      'Priest',       'Shadow',       'Living my best priest life', false),
  ( 3, 'Bianca',     'Druid',        'Restoration',  'Alandrija-Blackrock', false),
  ( 4, 'Chris',      'Druid',        'Balance',      'Teruhn-Blackrock', false),
  ( 5, 'Iggi',       'Shaman',       'Elemental',    'Flexibel mit jeder Klasse', false),
  ( 6, 'Jenny',      'Shaman',       'Restoration',  'Neyfhi-Blackrock', false),
  ( 7, 'Jonas',      'Priest',       'Shadow',       null, false),
  ( 8, 'Junica',     'Mage',         null,           'Junîca-Blackrock', false),
  ( 9, 'Lars',       'Monk',         'Windwalker',   null, false),
  (10, 'Ludwig',     'Monk',         'Mistweaver',   'Foreth-Blackrock', false),
  (11, 'Lukas',      'Paladin',      'Retribution',  'Luwâ-Norgannon', false),
  (12, 'Mara',       'Paladin',      'Holy',         null, false),
  (13, 'Markus',     'Demon Hunter', 'Havoc',        'Latrinoriel-Blackrock', false),
  (14, 'Marvin',     'Paladin',      'Retribution',  null, false),
  (15, 'Micha',      'Death Knight', 'Blood',        'Galendriel-Aegwynn', false),
  (16, 'Myri',       'Hunter',       null,           null, false),
  (17, 'Nils',       'Monk',         'Windwalker',   'Arzuria-Blackrock', false),
  (18, 'Patrick',    'Paladin',      'Retribution',  null, false),
  (19, 'Planetrick', 'Warrior',      'Protection',   'Sonnez-Blackrock', false),
  (20, 'Rene',       'Death Knight', null,           null, false),
  (21, 'Stefan',     'Mage',         null,           'Tanaro-Blackrock', false),
  (22, 'Talli',      'Priest',       'Discipline',   'Avanaria-Blackrock', false),
  (23, 'Tobi',       'Warlock',      null,           'Summonmütze-Blackrock', false),
  (24, 'Tony',       'Warrior',      null,           'Ragemaxxer-Blackrock', false),
  (25, 'Tony II',    'Demon Hunter', 'Devourer',     'Assid-Eredar', false),
  (26, 'Frederik',   'Warrior',      null,           'Onlybonks-Blackmoore', false),
  (27, 'Shannon',    'Monk',         'Windwalker',   'Brugar-Eredar', true),
  (28, 'Timo',       'Priest',       'Discipline',   'Console-Blackrock', true);
