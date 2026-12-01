import { requireUser } from "./_lib/auth.js";
import { localize } from "./_lib/i18n.js";
import { verifyChoice, signChoice, SITE_URL } from "./_lib/alumniMail.js";

const SUPABASE_URL = "https://fckolgfthpkjmtviysba.supabase.co";

// Réglages de la carte : apparaître ou non (show), et afficher son nom complet ou seulement l'initiale (fullName).
// On ne peut changer que ses propres réglages (email du jeton de session).
export default async function handler(req, res) {
  localize(req, res);
  // Connexion LinkedIn (photo de profil) : ?linkedin=start, puis retour de LinkedIn sur /auth/linkedin
  if (req.method === "GET" && req.query?.linkedin) return linkedin(req, res);
  // Clic sur un bouton de l'email de fin de séjour : ?ancien=oui|non&t=<lien signé>
  if (req.method === "GET") return emailChoice(req, res);
  if (req.method !== "POST") return res.status(405).end();

  const cleanEmail = requireUser(req, res);
  if (!cleanEmail) return;

  const { show, fullName, alumniOk } = req.body || {};
  const patch = {};
  if (typeof show === "boolean") patch.show_on_map = show;
  if (typeof fullName === "boolean") patch.show_full_name = fullName;
  // Accord pour rester visible comme ancien après le séjour (réseau d'anciens)
  if (typeof alumniOk === "boolean") patch.alumni_ok = alumniOk;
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

// ── Connexion LinkedIn officielle (« Sign In with LinkedIn using OpenID Connect ») ──
// Seule façon autorisée de récupérer la photo de profil LinkedIn : l'étudiant se connecte à LinkedIn
// et accepte. On ne garde que l'adresse de sa photo. Nécessite LINKEDIN_CLIENT_ID et LINKEDIN_CLIENT_SECRET dans Vercel.
// L'adresse de retour à déclarer dans l'appli LinkedIn : https://tu-pars-ou.vercel.app/auth/linkedin
async function linkedin(req, res) {
  const id = process.env.LINKEDIN_CLIENT_ID, secretKey = process.env.LINKEDIN_CLIENT_SECRET;
  const redirectUri = `${SITE_URL}/auth/linkedin`;
  const back = status => { res.setHeader("Location", `${SITE_URL}/?linkedin=${status}`); return res.status(302).end(); };
  if (!id || !secretKey) return back("indisponible");

  if (req.query.linkedin === "start") {
    // Il faut être connecté au site (cookie de session) pour relier son LinkedIn
    const email = requireUser(req, { status: () => ({ json: () => null }) });
    if (!email) return back("connexion");
    const q = new URLSearchParams({ response_type: "code", client_id: id, redirect_uri: redirectUri, state: signChoice(email), scope: "openid profile" });
    res.setHeader("Location", `https://www.linkedin.com/oauth/v2/authorization?${q}`);
    return res.status(302).end();
  }

  // Retour de LinkedIn : state signé = email de l'étudiant (protège contre les liens forgés)
  const email = verifyChoice(String(req.query.state || ""));
  if (!email || !req.query.code) return back("annule");
  try {
    const tok = await fetch("https://www.linkedin.com/oauth/v2/accessToken", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ grant_type: "authorization_code", code: String(req.query.code), redirect_uri: redirectUri, client_id: id, client_secret: secretKey }),
    }).then(r => r.json());
    if (!tok.access_token) return back("erreur");
    const info = await fetch("https://api.linkedin.com/v2/userinfo", { headers: { Authorization: `Bearer ${tok.access_token}` } }).then(r => r.json());
    const photo = typeof info.picture === "string" && info.picture.startsWith("https://") ? info.picture : null;
    const key = process.env.SUPABASE_SERVICE_KEY;
    const r = await fetch(`${SUPABASE_URL}/rest/v1/students?email=eq.${encodeURIComponent(email)}`, {
      method: "PATCH",
      headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify({ photo_url: photo }),
    });
    return back(r.ok ? (photo ? "ok" : "sansphoto") : "erreur");
  } catch (e) {
    console.log("LinkedIn error:", e);
    return back("erreur");
  }
}
