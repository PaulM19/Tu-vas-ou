import { localize } from "./_lib/i18n.js";
import { sendAlumniEmails } from "./_lib/alumniMail.js";
const SUPABASE_URL = "https://fckolgfthpkjmtviysba.supabase.co";

async function sbFetch(path, options = {}) {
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
  return { ok: res.ok, data: text ? JSON.parse(text) : null };
}

export default async function handler(req, res) {
  localize(req, res);
  if (req.method !== "GET") return res.status(405).end();

  // Tâche quotidienne de Vercel (vercel.json, 8 h UTC) : emails de fin de séjour.
  // Seule la tâche planifiée connaît CRON_SECRET (variable à créer dans Vercel) : personne d'autre ne peut déclencher d'envoi.
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret && req.headers.authorization === `Bearer ${cronSecret}`) {
    try {
      const result = await sendAlumniEmails();
      console.log("Emails de fin de séjour :", result);
      return res.status(200).json({ ok: true, ...result });
    } catch (e) {
      console.log("Erreur emails de fin de séjour :", e);
      return res.status(500).json({ ok: false });
    }
  }

const { school, city, country } = req.query;

// Aperçu à l'inscription pour un stage / freemover : combien d'étudiants dans cette ville
if (!school && city) {
  const { data } = await sbFetch(
    `students?select=first_name&email=neq.demo%40edu.em-lyon.com&city=eq.${encodeURIComponent(city)}&country=eq.${encodeURIComponent(country || "")}`
    );
  return res.status(200).json({ count: (data || []).length, initials: [] });
}

if (school) {
  const { data } = await sbFetch(
    `students?select=first_name,last_name&email=neq.demo%40edu.em-lyon.com&school=eq.${encodeURIComponent(school)}&is_seeded=eq.false&order=created_at.asc`
    );
  const rows = data || [];
  const initials = rows.slice(0, 5).map(s => ((s.first_name?.[0] || "") + (s.last_name?.[0] || "")).toUpperCase());
  return res.status(200).json({ count: rows.length, initials });
}

const { data } = await sbFetch(`students?select=country&email=neq.demo%40edu.em-lyon.com`);
  const rows = data || [];
  const total = rows.length;
  const countries = new Set(rows.map(r => r.country)).size;
  return res.status(200).json({ total, countries });
}
