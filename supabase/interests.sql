-- À lancer une fois dans Supabase (SQL Editor).
-- « Ça m'intéresse » sur les nouveautés à venir : liste d'identifiants séparés par des virgules (ex : bons-plans).
alter table students add column if not exists interests text;
notify pgrst, 'reload schema';
