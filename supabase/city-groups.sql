-- À lancer une fois dans Supabase (SQL Editor).
-- Groupe WhatsApp de chaque ville, par année : le premier étudiant qui le crée colle ici son lien d'invitation.
create table if not exists city_groups (
  city text not null,
  country text not null,
  academic_year int not null,
  link text not null,
  created_by text not null references students(email) on delete cascade on update cascade,
  created_at timestamptz not null default now(),
  primary key (city, country, academic_year)
);

-- Aucun accès public : seules les routes du site (clé serveur) lisent et écrivent.
alter table city_groups enable row level security;

notify pgrst, 'reload schema';
