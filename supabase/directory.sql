-- À lancer une fois dans Supabase (SQL Editor).
-- Annuaire : l'étudiant accepte que son WhatsApp soit visible par tous les étudiants inscrits
-- (et pas seulement par ses matchs). Oui pour les nouvelles inscriptions (case de consentement),
-- non par défaut pour les inscrits actuels, qui peuvent l'activer dans leur profil.
alter table students add column if not exists contact_all boolean not null default false;
notify pgrst, 'reload schema';
