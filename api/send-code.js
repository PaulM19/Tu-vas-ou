import crypto from "crypto";
import { isDemo, DEMO_CODE } from "./_lib/demo.js";
import { localize, wantsEnglish } from "./_lib/i18n.js";

const SUPABASE_URL = "https://fckolgfthpkjmtviysba.supabase.co";

const EMAILS_PAUSED = false; // Site en construction : mettre a false pour reactiver l'envoi des emails.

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

async function sendEmail(to, subject, html) {
  if (EMAILS_PAUSED) { console.log("[EMAILS_PAUSED] Email non envoye (pause construction) a", to, "-", subject); return true; }
  
  const BREVO_KEY = process.env.BREVO_API_KEY;
  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {
      "api-key": BREVO_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      sender: { name: "Tu pars où en échange ?", email: "monzatpaul@gmail.com" },
      to: [{ email: to }],
      subject,
      htmlContent: html,
    }),
  });
  const text = await res.text();
  console.log("Brevo response:", res.status, text);
  return res.ok;
}

export default async function handler(req, res) {
  localize(req, res);
  if (req.method !== "POST") return res.status(405).end();

  const { email } = req.body || {};
  if (!email || !email.toLowerCase().trim().endsWith("@edu.em-lyon.com")) {
    return res.status(403).json({ error: "Adresse email emlyon requise." });
  }

  const cleanEmail = email.toLowerCase().trim();

  // Compte démo : code fixe, aucun email envoyé
  if (isDemo(cleanEmail)) {
    await sbFetch(`verification_codes?email=eq.${encodeURIComponent(cleanEmail)}`, { method: "DELETE" });
    await sbFetch("verification_codes", {
      method: "POST", prefer: "return=minimal",
      body: JSON.stringify({ email: cleanEmail, code: DEMO_CODE, expires_at: new Date(Date.now() + 3600000).toISOString() }),
    });
    return res.status(200).json({ ok: true, demo: true });
  }

  try {
    const { data: existing } = await sbFetch(
      `verification_codes?email=eq.${encodeURIComponent(cleanEmail)}&select=created_at&order=created_at.desc&limit=1`
    );
    if (existing?.length > 0) {
      const lastSent = new Date(existing[0].created_at).getTime();
      if (Date.now() - lastSent < 60000) {
        return res.status(429).json({ error: "Un code a déjà été envoyé. Attends 1 minute." });
      }
    }
  } catch (e) {
    console.log("Rate limit check skipped:", e.message);
  }

  const code = String(crypto.randomInt(100000, 1000000)); // 6 chiffres, générateur cryptographique
  const expiresAt = new Date(Date.now() + 600000).toISOString();

  await sbFetch(`verification_codes?email=eq.${encodeURIComponent(cleanEmail)}`, { method: "DELETE" });
  await sbFetch("verification_codes", {
    method: "POST",
    prefer: "return=minimal",
    body: JSON.stringify({ email: cleanEmail, code, expires_at: expiresAt }),
  });

  const en = wantsEnglish(req);
  const L = (fr, eng) => (en ? eng : fr);
  const sent = await sendEmail(
    cleanEmail,
    L(`Ton code de vérification : ${code}`, `Your verification code: ${code}`),
    `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;max-width:420px;margin:0 auto;padding:2rem 1rem;color:#111110">
      <p style="font-size:13px;font-weight:600;color:#6f6f6b;text-transform:uppercase;letter-spacing:0.08em;margin:0 0 8px">Tu pars où en échange ?</p>
      <h1 style="font-size:22px;font-weight:700;margin:0 0 8px;letter-spacing:-0.3px">${L('Vérifie ton adresse', 'Verify your address')}</h1>
      <p style="color:#6f6f6b;font-size:14px;line-height:1.6;margin:0 0 2rem">${L("Entre ce code dans l'application pour confirmer que tu es bien étudiant emlyon.", "Enter this code in the app to confirm you're an emlyon student.")}</p>
      <div style="background:#f5f4f0;border-radius:12px;padding:2rem;text-align:center;margin-bottom:2rem">
        <p style="font-size:48px;font-weight:700;letter-spacing:16px;margin:0;color:#111110">${code}</p>
      </div>
      <p style="color:#9e9e9e;font-size:12px;margin:0">${L("Expire dans 10 minutes. Si tu n'as pas demandé ce code, ignore cet email.", "Expires in 10 minutes. If you didn't ask for this code, ignore this email.")}</p>
    </div>`
  );

  if (!sent) return res.status(500).json({ error: "Impossible d'envoyer l'email. Réessaie." });

  return res.status(200).json({ ok: true });
}
