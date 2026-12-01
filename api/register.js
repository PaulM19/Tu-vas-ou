import { requireUser } from "./_lib/auth.js";
import { sbFetch, loadMe, geocode, checkDestination } from "./_lib/students.js";
import { currentAcademicYear, MIN_YEAR } from "./_lib/alumni.js";
import { localize } from "./_lib/i18n.js";

const DOMAIN = "@edu.em-lyon.com";

export default async function handler(req, res) {
  localize(req, res);
    if (req.method !== "POST") return res.status(405).end();

    const { firstName, lastName, whatsapp, semester, lookingFor, destination } = req.body || {};
    const tripType = req.body?.tripType || "exchange";
    // Année académique du départ (2026 = 2026–2027). Une année passée = ancien qui s'inscrit après coup.
    const academicYear = req.body?.academicYear == null ? currentAcademicYear() : Number(req.body.academicYear);
    const alumniOk = req.body?.alumniOk === true;

    // Email prouvé par le code de vérification (jeton de session signé).
    const cleanEmail = requireUser(req, res);
    if (!cleanEmail) return;
    if (!firstName?.trim() || !lastName?.trim() || !cleanEmail?.endsWith(DOMAIN)) {
        return res.status(400).json({ error: "Informations manquantes ou invalides." });
    }
    const destError = checkDestination(tripType, destination);
    if (destError) return res.status(400).json({ error: destError });
    const tooLong = (v, n) => v != null && String(v).length > n;
    if (tooLong(firstName, 60) || tooLong(lastName, 60) || tooLong(whatsapp, 25)) {
        return res.status(400).json({ error: "Informations trop longues." });
    }
    if (whatsapp && !/^[+0-9 ().-]{4,25}$/.test(whatsapp)) {
        return res.status(400).json({ error: "Numéro WhatsApp invalide." });
    }
    if (!["fall", "spring", "double", null, undefined].includes(semester)) {
        return res.status(400).json({ error: "Semestre invalide." });
    }
    if (lookingFor != null && (!Array.isArray(lookingFor) || lookingFor.length > 10
        || lookingFor.some(x => typeof x !== "string" || x.length > 40))) {
        return res.status(400).json({ error: "Informations invalides." });
    }

    if (!Number.isInteger(academicYear) || academicYear < MIN_YEAR || academicYear > currentAcademicYear() + 1) {
        return res.status(400).json({ error: "Année invalide." });
    }
    const past = academicYear < currentAcademicYear();
    if (past && !alumniOk) return res.status(400).json({ error: "Informations manquantes ou invalides." });

    const row = {
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        email: cleanEmail,
        whatsapp: whatsapp || null,
        semester: semester || null,
        school: destination.school.trim(),
        city: destination.city?.trim() || null,
        country: destination.country?.trim() || null,
        looking_for: Array.isArray(lookingFor) && lookingFor.length ? lookingFor.join(",") : null,
        is_seeded: false,
    };
    // Ville hors liste des partenaires : on cherche ses coordonnées pour la carte
    const coords = tripType === "exchange" ? null : await geocode(row.city, row.country);
    const extra = { trip_type: tripType, lat: coords?.lat ?? null, lng: coords?.lng ?? null,
                    academic_year: academicYear, alumni_ok: alumniOk,
                    // Accepté via la case de consentement : WhatsApp visible par tous les inscrits (annuaire)
                    contact_all: req.body?.contactAll === true };

    const insert = body => sbFetch("students", { method: "POST", prefer: "return=representation", body: JSON.stringify(body) });
    let { ok, status, data } = await insert({ ...row, ...extra });

    // Colonnes pas encore créées dans Supabase : on réessaie avec moins de champs, sans bloquer l'inscription
    const missing = () => !ok && (data?.code === "PGRST204" || data?.code === "42703");
    if (missing() && !past) {
        // Sans les colonnes du réseau d'anciens (supabase/alumni.sql)
        const { academic_year, alumni_ok, contact_all, ...tripOnly } = extra;
        ({ ok, status, data } = await insert({ ...row, ...tripOnly }));
    }
    if (missing()) {
        if (tripType !== "exchange" || past) {
            console.log("Colonnes manquantes : lance supabase/trip-type.sql et supabase/alumni.sql");
            return res.status(503).json({ error: "Les inscriptions stage et freemover ne sont pas encore ouvertes. Réessaie bientôt." });
        }
        // Sans les colonnes stage / freemover (supabase/trip-type.sql)
        ({ ok, status, data } = await insert(row));
    }

    if (!ok) {
        if (status === 409) {
            return res.status(409).json({ error: "Cette adresse email est deja inscrite." });
        }
        console.log("Insert student error:", data);
        return res.status(500).json({ error: "Erreur lors de l'inscription." });
    }

    return res.status(200).json({ ok: true, ...(await loadMe(data[0])) });
}
