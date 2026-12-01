-- À lancer une fois dans Supabase (SQL Editor) avant de mettre le site en ligne.
-- Réseau d'anciens : après son séjour, un étudiant reste visible pour les futurs étudiants
-- de sa destination seulement s'il l'a accepté.

-- Année académique du départ (2026 = 2026–2027). Les inscrits actuels sont en 2026.
alter table students add column if not exists academic_year integer not null default 2026;
-- Accord pour rester visible comme ancien après le séjour (non par défaut, RGPD)
alter table students add column if not exists alumni_ok boolean not null default false;
notify pgrst, 'reload schema';

-- ─────────────────────────────────────────────────────────────────────────────
-- Nettoyage à lancer à la fin de chaque année académique (par ex. début juillet) :
-- supprime les étudiants de l'année écoulée qui n'ont PAS accepté de rester anciens.
-- (Les données sont gardées jusqu'au 1er juillet qui suit l'année académique du séjour.)
--
-- delete from students
-- where alumni_ok = false
--   and now() >= make_date(academic_year + 1, 7, 1);
