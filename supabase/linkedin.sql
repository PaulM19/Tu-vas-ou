-- À lancer une fois dans Supabase (SQL Editor).
-- Profil LinkedIn (lien saisi par l'étudiant) et photo (récupérée via « Connecter mon LinkedIn »).
alter table students add column if not exists linkedin_url text;
alter table students add column if not exists photo_url text;

-- Demandes de connexion entre étudiants qui ne partent pas au même endroit.
-- Le WhatsApp n'est partagé qu'une fois la demande acceptée.
create table if not exists connections (
  id bigint generated always as identity primary key,
  requester text not null references students(email) on delete cascade on update cascade,
  target text not null references students(email) on delete cascade on update cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  answered_at timestamptz,
  unique (requester, target)
);
create index if not exists connections_target_idx on connections (target);
-- Comme pour students : aucun accès public, seules les routes du site (clé serveur) lisent et écrivent.
alter table connections enable row level security;

notify pgrst, 'reload schema';
