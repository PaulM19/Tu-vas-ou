import { requireUser } from "./_lib/auth.js";
import { isDemo, DEMO_EMAIL, fakeMatches } from "./_lib/demo.js";
import { isYearOver } from "./_lib/alumni.js";
import { sbFetch, isMatch } from "./_lib/students.js";
import { connectionsOf, statusWith, requestConnection, answerConnection, incomingRequests } from "./_lib/connections.js";
import { localize } from "./_lib/i18n.js";

const SUPABASE_URL = "https://fckolgfthpkjmtviysba.supabase.co";

// Qui part dans chaque ville (carte + annuaire). Réservé aux étudiants connectés (email emlyon vérifié).
// Renvoie le prénom, l'initiale du nom (ou le nom complet si l'étudiant l'a accepté), l'école et le semestre.
// Le numéro WhatsApp n'est renvoyé qu'aux étudiants INSCRITS, et seulement pour leurs matchs (même destination)
// ou les personnes qui ont accepté leur demande de connexion. Jamais d'email.
// Actions (même route, car l'offre gratuite de Vercel limite à 12 fonctions) :
//   { action: "request", to: <id> }            demander à se connecter
//   { action: "answer", from: <id>, accept }   accepter / refuser une demande reçue
//   { action: "requests" }                     demandes reçues en attente
export default async function handler(req, res) {
  localize(req, res);
  if (req.method !== "POST") return res.status(405).end();

  const cleanEmail = requireUser(req, res);
  if (!cleanEmail) return;

  // Compte démo : pas de vrais noms pendant une démo, seulement les matchs fictifs dans sa ville
  if (isDemo(cleanEmail)) {
    const people = [];
    const me = await fetch(`${SUPABASE_URL}/rest/v1/students?select=*&email=eq.${encodeURIComponent(DEMO_EMAIL)}&limit=1`, {
      headers: { apikey: process.env.SUPABASE_SERVICE_KEY, Authorization: `Bearer ${process.env.SUPABASE_SERVICE_KEY}` },
    }).then(r => (r.ok ? r.json() : [])).catch(() => []);
    const row = me[0];
    if (row?.city) {
      for (const m of fakeMatches(row)) people.push({ name: `${m.firstName} ${m.lastName[0]}.`, school: m.destination.school, semester: m.semester, tripType: m.tripType, whatsapp: m.whatsapp, me: false });
      people.push({ name: `${row.first_name} ${(row.last_name || " ")[0].toUpperCase()}.`, school: row.school, semester: row.semester, tripType: row.trip_type || "exchange", me: true });
    }
    res.setHeader("Cache-Control", "private, no-store");
    return res.status(200).json({ cities: row?.city ? [{ city: row.city, country: row.country, people }] : [] });
  }

  const key = process.env.SUPABASE_SERVICE_KEY;
  const get = query => fetch(`${SUPABASE_URL}/rest/v1/students?${query}`, {
    headers: { apikey: key, Authorization: `Bearer ${key}` },
  });

  // L'étudiant connecté doit être inscrit pour voir des numéros (pas seulement avoir vérifié son email)
  const { data: meRows } = await sbFetch(`students?select=*&email=eq.${encodeURIComponent(cleanEmail)}&limit=1`);
  const viewer = Array.isArray(meRows) ? meRows[0] : null;

  const action = req.body?.action;
  if (action) {
    if (!viewer) return res.status(403).json({ error: "Inscription introuvable." });
    let out;
    if (action === "request") out = await requestConnection(viewer, req.body.to);
    else if (action === "answer") out = await answerConnection(viewer, req.body.from, req.body.accept === true);
    else if (action === "requests") out = { requests: await incomingRequests(cleanEmail) };
    else out = { error: "Choix invalide." };
    res.setHeader("Cache-Control", "private, no-store");
    return res.status(out.error ? 400 : 200).json(out);
  }
  const conns = viewer ? await connectionsOf(cleanEmail) : [];

  const cols = "select=id,email,first_name,last_name,school,city,country,semester,whatsapp";
  let r = await get(`${cols},show_full_name,trip_type,academic_year,linkedin_url,photo_url&show_on_map=eq.true&email=neq.demo%40edu.em-lyon.com&order=first_name.asc`);
  if (!r.ok) r = await get(`${cols},show_full_name,trip_type,academic_year&show_on_map=eq.true&email=neq.demo%40edu.em-lyon.com&order=first_name.asc`);
  if (!r.ok) r = await get(`${cols},show_full_name,trip_type&show_on_map=eq.true&email=neq.demo%40edu.em-lyon.com&order=first_name.asc`);
  if (!r.ok) r = await get(`${cols},show_full_name&show_on_map=eq.true&email=neq.demo%40edu.em-lyon.com&order=first_name.asc`);
  // Colonnes pas encore créées (voir supabase/show-on-map.sql) : tout le monde visible, avec l'initiale seulement.
  if (!r.ok) {
    console.log("map-people: show_on_map indisponible, liste complète utilisée.", r.status);
    r = await get(`${cols}&email=neq.demo%40edu.em-lyon.com&order=first_name.asc`);
  }
  if (!r.ok) return res.status(500).json({ error: "Impossible de charger la liste." });
  // La carte montre la promo actuelle : pas les séjours terminés
  const rows = (await r.json()).filter(row => !isYearOver(row));
  // Seconds départs : même personne, autre ville (seulement si elle est visible sur la carte)
  const r2 = await fetch(`${SUPABASE_URL}/rest/v1/extra_trips?select=email,trip_type,school,city,country,semester&email=neq.demo%40edu.em-lyon.com`, {
    headers: { apikey: key, Authorization: `Bearer ${key}` },
  }).catch(() => null);
  if (r2?.ok) {
    const owners = new Map(rows.map(s => [(s.email || "").toLowerCase(), s]));
    for (const t of await r2.json()) {
      const o = owners.get((t.email || "").toLowerCase());
      if (o) rows.push({ ...o, trip_type: t.trip_type, school: t.school, city: t.city, country: t.country, semester: t.semester });
    }
  }

  const byCity = {};
  for (const s of rows) {
    if (!s.city) continue;
    const k = `${s.country}|${s.city}`;
    if (!byCity[k]) byCity[k] = { city: s.city, country: s.country, people: [] };
    const last = (s.last_name || "").trim();
    const isMe = (s.email || "").toLowerCase() === cleanEmail;
    // Lien avec l'étudiant connecté : match (même destination), connexion acceptée, demande en cours ou rien
    const link = !viewer || isMe ? "none" : isMatch(viewer, s) ? "match" : statusWith(conns, cleanEmail, s.email);
    const canContact = !!s.whatsapp && (link === "match" || link === "connected");
    byCity[k].people.push({
      uid: viewer && !isMe ? s.id : null,
      link,
      whatsapp: canContact ? s.whatsapp : null,
      linkedin: viewer ? s.linkedin_url || null : null,
      photo: viewer ? s.photo_url || null : null,
      name: `${(s.first_name || "").trim()}${!last ? "" : s.show_full_name === true ? ` ${last}` : ` ${last[0].toUpperCase()}.`}`,
      school: s.school,
      semester: s.semester,
      tripType: s.trip_type || "exchange",
      me: isMe,
    });
  }

  res.setHeader("Cache-Control", "private, no-store");
  return res.status(200).json({ cities: Object.values(byCity) });
}
