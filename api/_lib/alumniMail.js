// Email de fin de séjour : « Veux-tu rester dans le réseau d'anciens ? »
// Envoyé une seule fois par étudiant, environ 10 jours avant la fin de son séjour,
// par la tâche quotidienne de Vercel (voir vercel.json → /api/stats, protégée par CRON_SECRET).
// Les deux boutons de l'email enregistrent le choix en un clic (lien signé, voir map-visibility.js).
import crypto from "crypto";
import { sbFetch } from "./students.js";
import { stayEnd, isYearOver } from "./alumni.js";
import { isDemo } from "./demo.js";
import { escapeHtml } from "./auth.js";

export const SITE_URL = "https://tu-pars-ou.vercel.app";
const DAYS_BEFORE_END = 10;
const MAX_PER_RUN = 80; // marge sous le quota quotidien de Brevo
const LINK_DAYS = 60;   // durée de validité des liens de l'email

function secret() {
  const base = process.env.SESSION_SECRET || process.env.SUPABASE_SERVICE_KEY;
  return crypto.createHash("sha256").update("tu-pars-ou-alumni:" + base).digest();
}
const b64 = buf => Buffer.from(buf).toString("base64url");

// Lien signé : ne permet QUE de répondre oui / non pour cet email, pendant 60 jours
export function signChoice(email) {
  const payload = b64(JSON.stringify({ email, exp: Date.now() + LINK_DAYS * 864e5 }));
  return `${payload}.${b64(crypto.createHmac("sha256", secret()).update(payload).digest())}`;
}
export function verifyChoice(token) {
  if (typeof token !== "string" || !token.includes(".")) return null;
  const [payload, sig] = token.split(".");
  const expected = b64(crypto.createHmac("sha256", secret()).update(payload).digest());
  const a = Buffer.from(sig || ""), b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const d = JSON.parse(Buffer.from(payload, "base64url").toString());
    return d.email && Date.now() <= d.exp ? d.email : null;
  } catch { return null; }
}

export async function sendEmail(to, subject, html) {
  const r = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": process.env.BREVO_API_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ sender: { name: "Tu pars où ?", email: "monzatpaul@gmail.com" }, to: [{ email: to }], subject, htmlContent: html }),
  });
  return r.ok;
}

function emailHtml(row, link) {
  const city = escapeHtml(row.city || row.school);
  const btn = (href, label, primary) => `<a href="${href}" style="display:inline-block;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:600;font-size:15px;${primary ? "background:#001931;color:#ffffff" : "background:#ffffff;color:#001931;border:1px solid #cfccc6"}">${label}</a>`;
  return `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;max-width:460px;margin:0 auto;padding:2rem 1rem;color:#001931">
    <p style="font-size:13px;font-weight:600;color:#5d6673;margin:0 0 8px">Tu pars où ?</p>
    <h1 style="font-size:22px;margin:0 0 12px">Ton séjour à ${city} se termine</h1>
    <p style="font-size:15px;line-height:1.6;color:#5d6673;margin:0 0 20px">Veux-tu rester dans le réseau d'anciens ? Les étudiants emlyon qui partiront à ${city} pourront voir ton nom et te demander conseil sur WhatsApp. Tu peux changer d'avis à tout moment dans ton espace.</p>
    <p style="margin:0 0 24px">${btn(link("oui"), "Oui, je reste ancien", true)}&nbsp;&nbsp;${btn(link("non"), "Non merci", false)}</p>
    <p style="font-size:13px;line-height:1.6;color:#9aa1ab;margin:0 0 6px">Sans réponse de ta part, ${row.alumni_ok ? "tu restes ancien, comme choisi à ton inscription" : "tes données seront supprimées à la fin de l'année académique"}.</p>
    <p style="font-size:13px;line-height:1.6;color:#9aa1ab;margin:0">Your stay in ${city} is ending. Want to stay in the alumni network so future emlyon students can ask you for advice? Use the buttons above: "Oui" = yes, "Non merci" = no thanks.</p>
  </div>`;
}

// Appelée chaque jour par la tâche planifiée
export async function sendAlumniEmails(now = new Date()) {
  const { ok, data } = await sbFetch("students?select=*&alumni_email_sent_at=is.null&is_seeded=eq.false&order=created_at.asc&limit=1000");
  if (!ok || !Array.isArray(data)) return { sent: 0, error: "colonnes manquantes ? (supabase/alumni.sql)" };
  const due = data.filter(r => {
    if (!r.email || isDemo(r.email) || r.email.includes("+seed") || isYearOver(r, now)) return false;
    const end = stayEnd(r.academic_year, r.semester).getTime();
    return now.getTime() >= end - DAYS_BEFORE_END * 864e5; // à 10 jours de la fin, ou déjà terminé
  }).slice(0, MAX_PER_RUN);

  let sent = 0;
  for (const r of due) {
    const t = signChoice(r.email);
    const link = choice => `${SITE_URL}/api/map-visibility?ancien=${choice}&t=${encodeURIComponent(t)}`;
    const okMail = await sendEmail(r.email, `Ton séjour à ${r.city || r.school} se termine : tu restes dans le réseau ?`, emailHtml(r, link));
    if (!okMail) continue;
    sent++;
    await sbFetch(`students?email=eq.${encodeURIComponent(r.email)}`, {
      method: "PATCH", prefer: "return=minimal", body: JSON.stringify({ alumni_email_sent_at: now.toISOString() }),
    });
  }
  return { sent, due: due.length };
}
