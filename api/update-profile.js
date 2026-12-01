import { requireUser } from "./_lib/auth.js";
import { sbFetch, loadMe, geocode, checkDestination, cleanLinkedin } from "./_lib/students.js";
import { localize } from "./_lib/i18n.js";

// Modifie le profil de l'étudiant connecté. L'email ne change pas : il vient du jeton de session.
export default async function handler(req, res) {
  localize(req, res);
  if (req.method !== "POST") return res.status(405).end();

  const cleanEmail = requireUser(req, res);
  if (!cleanEmail) return;

  // Second départ (ajout, modification ou suppression). Géré ici plutôt que dans une route à part :
  // l'offre gratuite de Vercel limite à 12 fonctions.
  if (req.body?.secondTrip !== undefined) return saveSecondTrip(req, res, cleanEmail);

  const { firstName, lastName, whatsapp, semester, lookingFor, destination } = req.body || {};
  const tripType = req.body?.tripType || "exchange";

  // Mêmes règles qu'à l'inscription
  if (!firstName?.trim() || !lastName?.trim()) {
    return res.status(400).json({ error: "Entre ton prénom et ton nom." });
  }
  if (!whatsapp?.trim()) {
    return res.status(400).json({ error: "Entre ton numéro WhatsApp." });
  }
  const destError = checkDestination(tripType, destination);
  if (destError) return res.status(400).json({ error: destError });
  const tooLong = (v, n) => v != null && String(v).length > n;
  if (tooLong(firstName, 60) || tooLong(lastName, 60) || tooLong(whatsapp, 25)) {
    return res.status(400).json({ error: "Informations trop longues." });
  }
  if (!/^[+0-9 ().-]{4,25}$/.test(whatsapp.trim())) {
    return res.status(400).json({ error: "Numéro WhatsApp invalide." });
  }
  if (!["fall", "spring", "double"].includes(semester)) {
    return res.status(400).json({ error: "Semestre invalide." });
  }
  if (lookingFor != null && (!Array.isArray(lookingFor) || lookingFor.length > 10
      || lookingFor.some(x => typeof x !== "string" || x.length > 40))) {
    return res.status(400).json({ error: "Informations invalides." });
  }

  const linkedin = cleanLinkedin(req.body?.linkedin);
  if (linkedin === null) return res.status(400).json({ error: "Lien LinkedIn invalide." });

  const row = {
    first_name: firstName.trim(),
    last_name: lastName.trim(),
    whatsapp: whatsapp.trim(),
    semester,
    school: destination.school.trim(),
    city: destination.city?.trim() || null,
    country: destination.country?.trim() || null,
    looking_for: Array.isArray(lookingFor) && lookingFor.length ? lookingFor.join(",") : null,
  };
  const coords = tripType === "exchange" ? null : await geocode(row.city, row.country);
  const extra = { trip_type: tripType, lat: coords?.lat ?? null, lng: coords?.lng ?? null, linkedin_url: linkedin || null };

  const patch = body => sbFetch(`students?email=eq.${encodeURIComponent(cleanEmail)}`, {
    method: "PATCH", prefer: "return=representation", body: JSON.stringify(body),
  });
  let { ok, data } = await patch({ ...row, ...extra });
  const missing = () => !ok && (data?.code === "PGRST204" || data?.code === "42703");
  // Colonne LinkedIn pas encore créée (supabase/linkedin.sql) : on enregistre le reste
  if (missing()) {
    const { linkedin_url, ...noLinkedin } = extra;
    ({ ok, data } = await patch({ ...row, ...noLinkedin }));
  }
  // Colonnes trip_type / lat / lng pas encore créées (voir supabase/trip-type.sql)
  if (missing()) {
    if (tripType !== "exchange") {
      return res.status(503).json({ error: "Les profils stage et freemover ne sont pas encore ouverts. Réessaie bientôt." });
    }
    ({ ok, data } = await patch(row));
  }
  if (!ok) {
    console.log("Update profile error:", data);
    return res.status(500).json({ error: "Impossible d'enregistrer. Réessaie." });
  }
  if (!data || data.length === 0) {
    return res.status(404).json({ error: "Compte introuvable. Reconnecte-toi." });
  }
  // La destination a pu changer : on renvoie les matchs à jour
  return res.status(200).json(await loadMe(data[0]));
}

async function saveSecondTrip(req, res, cleanEmail) {
  const enc = encodeURIComponent(cleanEmail);
  const { data: meRows } = await sbFetch(`students?select=*&email=eq.${enc}&limit=1`);
  if (!meRows || meRows.length === 0) return res.status(404).json({ error: "Compte introuvable. Reconnecte-toi." });

  const trip = req.body.secondTrip;
  if (trip === null) {
    const { ok } = await sbFetch(`extra_trips?email=eq.${enc}`, { method: "DELETE" });
    if (!ok) return res.status(500).json({ error: "Impossible de supprimer ce départ. Réessaie." });
    return res.status(200).json(await loadMe(meRows[0]));
  }

  const tripType = trip?.tripType || "exchange";
  const destError = checkDestination(tripType, trip?.destination);
  if (destError) return res.status(400).json({ error: destError });
  if (!["fall", "spring", "double"].includes(trip.semester)) return res.status(400).json({ error: "Semestre invalide." });

  const d = trip.destination;
  const row = {
    email: cleanEmail,
    trip_type: tripType,
    school: d.school.trim(),
    city: d.city?.trim() || null,
    country: d.country?.trim() || null,
    semester: trip.semester,
  };
  const coords = tripType === "exchange" ? null : await geocode(row.city, row.country);
  row.lat = coords?.lat ?? null; row.lng = coords?.lng ?? null;

  // Un seul départ en plus par étudiant : on remplace s'il existe déjà
  const { ok, data } = await sbFetch("extra_trips?on_conflict=email", {
    method: "POST", prefer: "resolution=merge-duplicates,return=representation", body: JSON.stringify(row),
  });
  if (!ok) {
    console.log("Second trip error:", data);
    if (data?.code === "42P01" || data?.code === "PGRST205") {
      return res.status(503).json({ error: "L'ajout d'un second départ n'est pas encore ouvert. Réessaie bientôt." });
    }
    return res.status(500).json({ error: "Impossible d'enregistrer ce départ. Réessaie." });
  }
  return res.status(200).json(await loadMe(meRows[0]));
}
