// Outils partagés par les routes qui lisent ou écrivent les étudiants.
// Le dossier _lib n'est pas exposé comme route par Vercel.

import { isDemo, NOT_DEMO, fakeMatches, fakeAlumni } from "./demo.js";
import { isAlumni, isHidden, isEnded, currentAcademicYear } from "./alumni.js";

export const SUPABASE_URL = "https://fckolgfthpkjmtviysba.supabase.co";

// Types de départ : échange dans une université partenaire, freemover (université hors accords), stage.
export const TRIP_TYPES = ["exchange", "freemover", "internship"];

export async function sbFetch(path, options = {}) {
  const key = process.env.SUPABASE_SERVICE_KEY;
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...options,
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      Prefer: options.prefer || "",
    },
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { ok: res.ok, status: res.status, data };
}

// Ce que l'application reçoit pour un étudiant. « school » contient l'université, ou l'entreprise pour un stage.
export function shape(row) {
  return {
    id: row.id,
    firstName: row.first_name,
    lastName: row.last_name,
    email: row.email,
    whatsapp: row.whatsapp,
    semester: row.semester,
    tripType: TRIP_TYPES.includes(row.trip_type) ? row.trip_type : "exchange",
    lookingFor: row.looking_for ? row.looking_for.split(",") : [],
    destination: { school: row.school, city: row.city, country: row.country },
    academicYear: Number(row.academic_year) || currentAcademicYear(),
    alumni: isAlumni(row),
    linkedin: row.linkedin_url || null,
    photo: row.photo_url || null,
  };
}

// Version de l'étudiant connecté, avec ses réglages
export function shapeMe(row) {
  return { ...shape(row), showOnMap: row.show_on_map !== false, showFullName: row.show_full_name === true,
           alumniOk: row.alumni_ok === true, stayEnded: isEnded(row),
           // Le bouton « Connecter mon LinkedIn » n'apparaît que si l'appli LinkedIn est configurée dans Vercel
           linkedinLogin: !!(process.env.LINKEDIN_CLIENT_ID && process.env.LINKEDIN_CLIENT_SECRET) };
}

const same = (a, b) => (a || "").trim().toLowerCase() === (b || "").trim().toLowerCase();

// Deux étudiants sont « matchs » s'ils vont dans la même université (ou entreprise),
// ou s'ils sont dans la même ville et que l'un des deux est freemover, en stage,
// ou dans une école saisie à la main (son nom peut être écrit différemment d'un étudiant à l'autre).
// La règle est symétrique : si A voit B, B voit A.
// Un échange n'a de coordonnées (lat) que si l'école a été saisie à la main : voir tripCoords.
const matchesByCity = r => (r.trip_type || "exchange") !== "exchange" || r.lat != null;
export function isMatch(a, b) {
  if (same(a.school, b.school)) return true;
  const sameCity = same(a.city, b.city) && same(a.country, b.country);
  return sameCity && (matchesByCity(a) || matchesByCity(b));
}

export async function findMatchRows(me) {
  const enc = encodeURIComponent;
  const [bySchool, byCity] = await Promise.all([
    sbFetch(`students?select=*&school=eq.${enc(me.school)}&${NOT_DEMO}&order=created_at.asc`),
    me.city ? sbFetch(`students?select=*&city=eq.${enc(me.city)}&country=eq.${enc(me.country || "")}&${NOT_DEMO}&order=created_at.asc`) : { data: [] },
  ]);
  const seen = new Map();
  for (const r of [...(bySchool.data || []), ...(byCity.data || [])]) seen.set(r.id, r);
  const myEmail = (me.email || "").toLowerCase();
  return [...seen.values()]
    .filter(s => (s.email || "").toLowerCase() !== myEmail && isMatch(me, s) && !isHidden(s));
}

export async function findMatches(me) {
  return (await findMatchRows(me)).map(shape);
}

// ── Second départ (ex. un échange puis un stage) ──────────────────────────────
// Table extra_trips (voir supabase/extra-trips.sql) : au plus un départ en plus par étudiant.
// Si la table n'existe pas encore, tout fonctionne comme avant (un seul départ).

const TRIP_COLS = ["trip_type", "school", "city", "country", "semester", "lat", "lng"];

// Fusionne le profil d'un étudiant avec un de ses départs supplémentaires
export function withTrip(student, trip) {
  const row = { ...student, id: `x${trip.id}` };
  for (const c of TRIP_COLS) row[c] = trip[c];
  return row;
}

export async function getExtraTrip(email) {
  const { ok, data } = await sbFetch(`extra_trips?select=*&email=eq.${encodeURIComponent(email)}&limit=1`);
  return ok && Array.isArray(data) && data[0] ? data[0] : null;
}

// Départs supplémentaires des autres étudiants dans la même école ou la même ville
async function findExtraMatchRows(me) {
  const enc = encodeURIComponent;
  const [bySchool, byCity] = await Promise.all([
    sbFetch(`extra_trips?select=*&school=eq.${enc(me.school)}&${NOT_DEMO}`),
    me.city ? sbFetch(`extra_trips?select=*&city=eq.${enc(me.city)}&country=eq.${enc(me.country || "")}&${NOT_DEMO}`) : { data: [] },
  ]);
  const trips = new Map();
  for (const t of [...(Array.isArray(bySchool.data) ? bySchool.data : []), ...(Array.isArray(byCity.data) ? byCity.data : [])]) trips.set(t.id, t);
  const myEmail = (me.email || "").toLowerCase();
  const list = [...trips.values()].filter(t => (t.email || "").toLowerCase() !== myEmail);
  if (!list.length) return [];
  const emails = [...new Set(list.map(t => t.email))].map(e => `"${e.replace(/"/g, "")}"`).join(",");
  const { data: owners } = await sbFetch(`students?select=*&email=in.(${enc(emails)})`);
  const byEmail = new Map((Array.isArray(owners) ? owners : []).map(o => [(o.email || "").toLowerCase(), o]));
  return list
    .map(t => { const o = byEmail.get((t.email || "").toLowerCase()); return o ? withTrip(o, t) : null; })
    .filter(r => r && isMatch(me, r) && !isHidden(r));
}

// Matchs pour un départ donné : profils principaux + départs supplémentaires des autres.
// Un même étudiant n'apparaît qu'une fois.
// Séparés en deux listes : ceux qui partent (matchs) et les anciens qui y sont allés
async function matchesForTrip(meTrip) {
  // Compte démo : uniquement des profils fictifs
  if (isDemo(meTrip.email)) return { matches: fakeMatches(meTrip, String(meTrip.id)), alumni: fakeAlumni(meTrip, String(meTrip.id)) };
  const [main, extra] = await Promise.all([findMatchRows(meTrip), findExtraMatchRows(meTrip)]);
  const seen = new Set(), matches = [], alumni = [];
  for (const r of [...main, ...extra]) {
    const k = (r.email || "").toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    (isAlumni(r) ? alumni : matches).push(shape(r));
  }
  // Les anciens les plus récents d'abord
  alumni.sort((a, b) => b.academicYear - a.academicYear);
  return { matches, alumni };
}

const shapeTrip = t => t && ({
  tripType: TRIP_TYPES.includes(t.trip_type) ? t.trip_type : "exchange",
  semester: t.semester,
  destination: { school: t.school, city: t.city, country: t.country },
});

// Tout ce qu'il faut à « Mon espace » : profil, matchs du départ principal, second départ et ses matchs
export async function loadMe(row) {
  const extra = await getExtraTrip(row.email);
  const [main, second] = await Promise.all([
    matchesForTrip(row),
    extra ? matchesForTrip(withTrip(row, extra)) : { matches: [], alumni: [] },
  ]);
  return {
    student: { ...shapeMe(row), secondTrip: shapeTrip(extra), memberNumber: await memberNumber(row) },
    matches: main.matches, alumni: main.alumni,
    secondMatches: second.matches, secondAlumni: second.alumni,
  };
}

// Numéro de membre : rang d'inscription parmi les étudiants inscrits eux-mêmes (« Membre fondateur » ≤ 200)
async function memberNumber(row) {
  if (!row.created_at || row.is_seeded === true) return null;
  try {
    const key = process.env.SUPABASE_SERVICE_KEY;
    const r = await fetch(`${SUPABASE_URL}/rest/v1/students?select=id&is_seeded=eq.false&email=neq.${encodeURIComponent("demo@edu.em-lyon.com")}&created_at=lte.${encodeURIComponent(row.created_at)}&limit=1`, {
      headers: { apikey: key, Authorization: `Bearer ${key}`, Prefer: "count=exact" },
    });
    const n = Number((r.headers.get("content-range") || "").split("/")[1]);
    return r.ok && n > 0 ? n : null;
  } catch { return null; }
}

// Coordonnées d'une ville (pour la placer sur la carte), via OpenStreetMap.
// Utilisé seulement pour les villes hors liste des universités partenaires. Renvoie null en cas d'échec.
export async function geocode(city, country) {
  if (!city) return null;
  try {
    const q = new URLSearchParams({ format: "json", limit: "1", city, country: country || "", "accept-language": "fr" });
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 4000);
    const r = await fetch(`https://nominatim.openstreetmap.org/search?${q}`, {
      headers: { "User-Agent": "TuParsOu/1.0 (https://tu-pars-ou.vercel.app)" },
      signal: ctrl.signal,
    });
    clearTimeout(t);
    if (!r.ok) return null;
    const [hit] = await r.json();
    return hit ? { lat: Number(hit.lat), lng: Number(hit.lon) } : null;
  } catch {
    return null;
  }
}

// Coordonnées à enregistrer : rien pour une université de la liste (sa ville est déjà connue du site)
export const tripCoords = (tripType, d) =>
  tripType === "exchange" && d.manual !== true ? null : geocode(d.city?.trim(), d.country?.trim());

// Lien LinkedIn saisi par l'étudiant : on n'accepte qu'un profil linkedin.com/in/…, renvoyé sous forme propre
export function cleanLinkedin(v) {
  if (v == null || String(v).trim() === "") return "";
  const m = String(v).trim().match(/^(?:https?:\/\/)?(?:[a-z]{2,3}\.)?linkedin\.com\/in\/([A-Za-z0-9\-_%.]{2,100})\/?(?:[?#].*)?$/i);
  return m ? `https://www.linkedin.com/in/${m[1]}` : null;
}

// Vérifie la destination envoyée par le navigateur. Renvoie un message d'erreur, ou null si tout va bien.
export function checkDestination(tripType, destination) {
  if (!TRIP_TYPES.includes(tripType)) return "Type de départ invalide.";
  if (!destination?.school?.trim()) {
    return tripType === "internship" ? "Indique ton entreprise." : tripType === "freemover" ? "Indique ton université." : "Choisis ta destination dans la liste.";
  }
  if ((tripType !== "exchange" || destination.manual === true) && (!destination.city?.trim() || !destination.country?.trim())) {
    return "Indique la ville et le pays.";
  }
  const tooLong = (v, n) => v != null && String(v).length > n;
  if (tooLong(destination.school, 150) || tooLong(destination.city, 80) || tooLong(destination.country, 80)) {
    return "Informations trop longues.";
  }
  return null;
}
