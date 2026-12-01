-- À lancer une fois dans Supabase (SQL Editor) avant de mettre le site en ligne.
-- Second départ d'un étudiant (ex. un échange puis un stage), avec ses propres matchs.
-- Au plus un départ en plus par étudiant (email unique).
create table if not exists extra_trips (
  id bigint generated always as identity primary key,
  email text not null unique references students(email) on delete cascade on update cascade,
  trip_type text not null default 'exchange' check (trip_type in ('exchange', 'freemover', 'internship')),
  school text not null,
  city text,
  country text,
  semester text check (semester in ('fall', 'spring', 'double')),
  lat double precision,
  lng double precision,
  created_at timestamptz not null default now()
);
create index if not exists extra_trips_school_idx on extra_trips (school);
create index if not exists extra_trips_city_idx on extra_trips (city, country);

-- Comme pour students : aucun accès public, seules les routes du site (clé serveur) lisent et écrivent.
alter table extra_trips enable row level security;

notify pgrst, 'reload schema';
