import { requireUser } from "./_lib/auth.js";
import { localize } from "./_lib/i18n.js";
import { verifyChoice, SITE_URL } from "./_lib/alumniMail.js";

const SUPABASE_URL = "https://fckolgfthpkjmtviysba.supabase.co";

// Réglages de la carte : apparaître ou non (show), et afficher son nom complet ou seulement l'initiale (fullName).
// On ne peut changer que ses propres réglages (email du jeton de session).
export default async function handler(req, res) {
  localize(req, res);
  // Clic sur un bouton de l'email de fin de séjour : ?ancien=oui|non&t=<lien signé>
  if (req.method === "GET") return emailChoice(req, res);
  if (req.method !== "POST") return res.status(405).end();

  const cleanEmail = requireUser(req, res);
  if (!cleanEmail) return;

  const { show, fullName, alumniOk, contactAll } = req.body || {};
  const patch = {};
  if (typeof show === "boolean") patch.show_on_map = show;
  if (typeof fullName === "boolean") patch.show_full_name = fullName;
  // Accord pour rester visible comme ancien après le séjour (réseau d'anciens)
  if (typeof alumniOk === "boolean") patch.alumni_ok = alumniOk;
  // WhatsApp visible par tous les étudiants inscrits (annuaire), pas seulement par les matchs
  if (typeof contactAll === "boolean") patch.contact_all = contactAll;
  if (!Object.keys(patch).length) return res.status(400).json({ error: "Choix invalide." });

  const key = process.env.SUPABASE_SERVICE_KEY;
  const r = await fetch(`${SUPABASE_URL}/rest/v1/students?email=eq.${encodeURIComponent(cleanEmail)}`, {
    method: "PATCH",
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json", Prefer: "return=minimal" },
    body: JSON.stringify(patch),
  });
  if (!r.ok) {
    const text = await r.text();
    console.log("map-visibility error:", r.status, text);
    let code = ""; try { code = JSON.parse(text).code || ""; } catch { /* réponse non JSON */ }
    // Colonne absente ou pas encore prise en compte par Supabase (voir supabase/show-on-map.sql)
    if (code === "PGRST204" || code === "42703") {
      return res.status(503).json({ error: "Réglage pas encore activé côté base de données.", code });
    }
    return res.status(500).json({ error: "Impossible d'enregistrer ton choix. Réessaie.", code: code || String(r.status) });
  }
  return res.status(200).json({ ok: true });
}

// Réponse en un clic depuis l'email « Tu restes dans le réseau d'anciens ? »
async function emailChoice(req, res) {
  const page = (title, text) => {
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).send(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Tu pars où ?</title></head>
<body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;max-width:440px;margin:15vh auto;padding:0 20px;color:#001931">
<h1 style="font-size:24px">${title}</h1><p style="font-size:16px;line-height:1.6;color:#5d6673">${text}</p>
<p><a href="${SITE_URL}" style="display:inline-block;margin-top:8px;padding:12px 20px;background:#001931;color:#fff;border-radius:8px;text-decoration:none;font-weight:600">Aller sur le site</a></p></body></html>`);
  };
  const email = verifyChoice(String(req.query?.t || ""));
  const choice = req.query?.ancien;
  if (!email || !["oui", "non"].includes(choice)) {
    return page("Lien expiré", "Ce lien n'est plus valable. Tu peux changer ton choix dans ton espace, partie « Mon profil ».");
  }
  const key = process.env.SUPABASE_SERVICE_KEY;
  const r = await fetch(`${SUPABASE_URL}/rest/v1/students?email=eq.${encodeURIComponent(email)}`, {
    method: "PATCH",
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json", Prefer: "return=minimal" },
    body: JSON.stringify({ alumni_ok: choice === "oui" }),
  });
  if (!r.ok) return page("Oups", "Ton choix n'a pas pu être enregistré. Réessaie plus tard, ou change-le dans ton espace.");
  return choice === "oui"
    ? page("Merci, tu restes ancien !", "Les futurs étudiants de ta destination pourront te demander conseil. Tu peux changer d'avis à tout moment dans ton espace.")
    : page("C'est noté", "Tu ne seras pas visible comme ancien. Tes données seront supprimées à la fin de l'année académique. Tu peux changer d'avis dans ton espace d'ici là.");
}
