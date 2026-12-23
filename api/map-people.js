import { requireUser } from "./_lib/auth.js";
import { isDemo, DEMO_EMAIL, fakeMatches } from "./_lib/demo.js";
import { isYearOver, currentAcademicYear } from "./_lib/alumni.js";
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
//   { action: "community" }                    fil « En direct de la promo » + « Ça m'intéresse »
//   { action: "interest", id, on }             « Ça m'intéresse » sur une nouveauté à venir
//   { action: "group", city, country }         lien du groupe WhatsApp de sa ville (cette année)
//   { action: "set-group", city, country, link } enregistrer le lien du groupe qu'on vient de créer
export default async function handler(req, res) {
  localize(req, res);
  if (req.method !== "POST") return res.status(405).end();

  const cleanEmail = requireUser(req, res);
  if (!cleanEmail) return;

  // Compte démo : pas de vrais noms pendant une démo, seulement les matchs fictifs dans sa ville
  if (isDemo(cleanEmail)) {
    if (req.body?.action === "community") return res.status(200).json(await demoCommunity());
    if (req.body?.action === "interest") return res.status(200).json({ ok: true });
    if (req.body?.action === "group") return res.status(200).json({ link: null, mine: false });
    if (req.body?.action === "set-group") return res.status(400).json({ error: "Pas disponible avec le compte démo." });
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
    else if (action === "community") out = await community(cleanEmail);
    else if (action === "interest") out = await setInterest(cleanEmail, req.body.id, req.body.on === true);
    else if (action === "group") out = await cityGroup(viewer, req.body.city, req.body.country);
    else if (action === "set-group") out = await setCityGroup(viewer, req.body.city, req.body.country, req.body.link);
    else out = { error: "Choix invalide." };
    res.setHeader("Cache-Control", "private, no-store");
    return res.status(out.error ? 400 : 200).json(out);
  }
  const conns = viewer ? await connectionsOf(cleanEmail) : [];

  const cols = "select=id,email,first_name,last_name,school,city,country,semester,whatsapp";
  let r = await get(`${cols},show_full_name,trip_type,lat,academic_year,linkedin_url,photo_url&show_on_map=eq.true&email=neq.demo%40edu.em-lyon.com&order=first_name.asc`);
  if (!r.ok) r = await get(`${cols},show_full_name,trip_type,lat,academic_year&show_on_map=eq.true&email=neq.demo%40edu.em-lyon.com&order=first_name.asc`);
  if (!r.ok) r = await get(`${cols},show_full_name,trip_type,lat&show_on_map=eq.true&email=neq.demo%40edu.em-lyon.com&order=first_name.asc`);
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
  const r2 = await fetch(`${SUPABASE_URL}/rest/v1/extra_trips?select=email,trip_type,school,city,country,semester,lat&email=neq.demo%40edu.em-lyon.com`, {
    headers: { apikey: key, Authorization: `Bearer ${key}` },
  }).catch(() => null);
  if (r2?.ok) {
    const owners = new Map(rows.map(s => [(s.email || "").toLowerCase(), s]));
    for (const t of await r2.json()) {
      const o = owners.get((t.email || "").toLowerCase());
      if (o) rows.push({ ...o, trip_type: t.trip_type, school: t.school, city: t.city, country: t.country, semester: t.semester, lat: t.lat });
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
      year: Number(s.academic_year) > currentAcademicYear() ? Number(s.academic_year) : null, // départ l'an prochain
      me: isMe,
    });
  }

  res.setHeader("Cache-Control", "private, no-store");
  return res.status(200).json({ cities: Object.values(byCity) });
}

// ── Fil « En direct de la promo » et « Ça m'intéresse » ─────────────────────────

const shortName = s => {
  const last = (s.last_name || "").trim();
  return `${(s.first_name || "").trim()}${!last ? "" : s.show_full_name === true ? ` ${last}` : ` ${last[0].toUpperCase()}.`}`;
};

async function community(email) {
  const enc = encodeURIComponent;
  // Derniers inscrits eux-mêmes (pas les comptes importés ni le compte démo), visibles sur la carte
  let r = await sbFetch(`students?select=email,first_name,last_name,show_full_name,city,country,trip_type,created_at&show_on_map=eq.true&is_seeded=eq.false&email=neq.${enc("demo@edu.em-lyon.com")}&order=created_at.desc&limit=8`);
  if (!r.ok) r = await sbFetch(`students?select=email,first_name,last_name,city,country,created_at&is_seeded=eq.false&order=created_at.desc&limit=8`);
  const recent = (Array.isArray(r.data) ? r.data : [])
    .filter(s => s.city && s.created_at && (s.email || "").toLowerCase() !== email)
    .slice(0, 6)
    .map(s => ({ name: shortName(s), city: s.city, country: s.country, tripType: s.trip_type || "exchange", at: s.created_at }));

  // « Ça m'intéresse » : total par idée et choix de l'étudiant (colonne interests, voir supabase/interests.sql)
  const interests = { counts: {}, mine: [] };
  const ri = await sbFetch("students?select=email,interests&interests=not.is.null");
  if (ri.ok && Array.isArray(ri.data)) {
    for (const s of ri.data) {
      const list = String(s.interests || "").split(",").filter(Boolean);
      for (const id of list) interests.counts[id] = (interests.counts[id] || 0) + 1;
      if ((s.email || "").toLowerCase() === email) interests.mine = list;
    }
  }
  return { recent, interests };
}

async function setInterest(email, id, on) {
  if (!/^[a-z0-9-]{1,40}$/.test(id || "")) return { error: "Choix invalide." };
  const enc = encodeURIComponent(email);
  const cur = await sbFetch(`students?select=interests&email=eq.${enc}&limit=1`);
  if (!cur.ok) return { error: "Bientôt disponible." };
  const list = new Set(String(cur.data?.[0]?.interests || "").split(",").filter(Boolean));
  on ? list.add(id) : list.delete(id);
  const r = await sbFetch(`students?email=eq.${enc}`, { method: "PATCH", prefer: "return=minimal", body: JSON.stringify({ interests: [...list].join(",") || null }) });
  return r.ok ? { ok: true } : { error: "Impossible d'enregistrer ton choix. Réessaie." };
}

// Compte démo : un fil fictif (aucun vrai nom pendant une démo)
async function demoCommunity() {
  const names = [["Léa", "M.", "Séoul", "exchange"], ["Hugo", "B.", "Dubaï", "internship"], ["Inès", "P.", "Milan", "exchange"], ["Tom", "R.", "Montréal", "exchange"], ["Sarah", "K.", "Shanghai", "freemover"]];
  const now = Date.now();
  return {
    recent: names.map(([f, l, city, tripType], i) => ({ name: `${f} ${l}`, city, country: "", tripType, at: new Date(now - [2, 7, 26, 50, 80][i] * 3600e3).toISOString() })),
    interests: { counts: { "bons-plans": 23 }, mine: [] },
  };
}

// ── Groupe WhatsApp de la ville ──
// WhatsApp ne permet pas à un site de créer un groupe : le premier étudiant le crée dans l'application
// et colle ici le lien d'invitation ; les suivants le rejoignent en un clic. Un groupe par ville et par année.
const GROUP_LINK = /^https:\/\/chat\.whatsapp\.com\/(invite\/)?[A-Za-z0-9]{10,40}\/?$/;

// L'étudiant ne voit que le groupe d'une ville où il part (départ principal ou second départ)
async function myCity(viewer, city, country) {
  if (!city || !country) return false;
  if (viewer.city === city && viewer.country === country) return true;
  const r = await sbFetch(`extra_trips?select=city,country&email=eq.${encodeURIComponent(viewer.email)}&limit=1`);
  const t = r.ok && Array.isArray(r.data) ? r.data[0] : null;
  return !!t && t.city === city && t.country === country;
}
const groupKey = (viewer, city, country) => `city=eq.${encodeURIComponent(city)}&country=eq.${encodeURIComponent(country)}&academic_year=eq.${Number(viewer.academic_year) || currentAcademicYear()}`;

async function cityGroup(viewer, city, country) {
  if (!(await myCity(viewer, city, country))) return { error: "Choix invalide." };
  const r = await sbFetch(`city_groups?select=link,created_by&${groupKey(viewer, city, country)}&limit=1`);
  if (!r.ok) return { link: null, mine: false, unavailable: true };
  const g = Array.isArray(r.data) ? r.data[0] : null;
  return { link: g?.link || null, mine: !!g && g.created_by === viewer.email };
}

async function setCityGroup(viewer, city, country, link) {
  const clean = String(link || "").trim().split(/\s+/).find(w => w.startsWith("https://chat.whatsapp.com/")) || "";
  if (!GROUP_LINK.test(clean)) return { error: "Colle le lien d'invitation du groupe (il commence par https://chat.whatsapp.com/)." };
  if (!(await myCity(viewer, city, country))) return { error: "Choix invalide." };
  const key = groupKey(viewer, city, country);
  const cur = await sbFetch(`city_groups?select=created_by&${key}&limit=1`);
  if (!cur.ok) return { error: "Les groupes WhatsApp ne sont pas encore ouverts. Réessaie bientôt." };
  const g = Array.isArray(cur.data) ? cur.data[0] : null;
  // Un seul groupe par ville : seul celui qui l'a créé peut changer le lien
  if (g && g.created_by !== viewer.email) return { error: "Un groupe existe déjà pour cette ville. Recharge la page pour le rejoindre." };
  const row = { city, country, academic_year: Number(viewer.academic_year) || currentAcademicYear(), link: clean, created_by: viewer.email };
  const w = g
    ? await sbFetch(`city_groups?${key}`, { method: "PATCH", prefer: "return=minimal", body: JSON.stringify({ link: clean }) })
    : await sbFetch("city_groups", { method: "POST", prefer: "return=minimal", body: JSON.stringify(row) });
  if (!w.ok) return { error: w.status === 409 ? "Un groupe existe déjà pour cette ville. Recharge la page pour le rejoindre." : "Impossible d'enregistrer le lien. Réessaie." };
  return { link: clean, mine: true };
}
