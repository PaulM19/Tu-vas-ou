// Demandes de connexion entre étudiants qui ne partent pas au même endroit.
// Tant que la demande n'est pas acceptée, aucun numéro n'est partagé. Une fois acceptée,
// les deux étudiants voient le WhatsApp l'un de l'autre (annuaire). Table : connections (supabase/linkedin.sql).
import { sbFetch } from "./students.js";
import { sendEmail, SITE_URL } from "./alumniMail.js";
import { escapeHtml } from "./auth.js";

const MAX_PENDING = 30; // demandes en attente envoyées par une même personne

const lc = e => (e || "").toLowerCase();

// Toutes les connexions où l'étudiant apparaît (envoyées ou reçues)
export async function connectionsOf(email) {
  const e = encodeURIComponent(lc(email));
  const { ok, data } = await sbFetch(`connections?select=*&or=(requester.eq.${e},target.eq.${e})`);
  return ok && Array.isArray(data) ? data : [];
}

// Statut vis-à-vis d'une autre personne : connected | pending_out | pending_in | none
export function statusWith(conns, me, other) {
  const m = lc(me), o = lc(other);
  let st = "none";
  for (const c of conns) {
    const out = lc(c.requester) === m && lc(c.target) === o, inc = lc(c.requester) === o && lc(c.target) === m;
    if (!out && !inc) continue;
    if (c.status === "accepted") return "connected";
    if (c.status === "pending") st = out ? "pending_out" : "pending_in";
  }
  return st;
}

async function studentById(id) {
  const { data } = await sbFetch(`students?select=*&id=eq.${encodeURIComponent(id)}&limit=1`);
  return Array.isArray(data) ? data[0] || null : null;
}

// Demander à se connecter avec l'étudiant `toId`
export async function requestConnection(viewer, toId) {
  const target = await studentById(toId);
  if (!target || lc(target.email) === lc(viewer.email)) return { error: "Choix invalide." };
  const conns = await connectionsOf(viewer.email);
  const st = statusWith(conns, viewer.email, target.email);
  if (st === "connected" || st === "pending_out") return { status: st };
  // L'autre m'avait déjà demandé : on accepte directement
  if (st === "pending_in") return answerConnection(viewer, toId, true);
  if (conns.filter(c => lc(c.requester) === lc(viewer.email) && c.status === "pending").length >= MAX_PENDING) {
    return { error: "Trop de demandes en attente." };
  }
  // Une demande refusée peut être renvoyée : on remplace l'ancienne ligne
  await sbFetch(`connections?requester=eq.${encodeURIComponent(lc(viewer.email))}&target=eq.${encodeURIComponent(lc(target.email))}`, { method: "DELETE" });
  const { ok } = await sbFetch("connections", {
    method: "POST", prefer: "return=minimal",
    body: JSON.stringify({ requester: lc(viewer.email), target: lc(target.email), status: "pending" }),
  });
  if (!ok) return { error: "Impossible d'envoyer la demande. Réessaie." };
  // Email à la personne demandée (jamais pour les étudiants importés ni le compte démo)
  if (!target.is_seeded && !lc(target.email).includes("+seed") && !lc(target.email).startsWith("demo@")) {
    const name = escapeHtml(`${viewer.first_name} ${(viewer.last_name || " ")[0]}.`);
    const where = escapeHtml(viewer.city || viewer.school || "");
    await sendEmail(target.email, `${viewer.first_name} veut se connecter avec toi sur Tu pars où ?`,
      `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;max-width:460px;margin:0 auto;padding:2rem 1rem;color:#001931">
        <p style="font-size:13px;font-weight:600;color:#5d6673;margin:0 0 8px">Tu pars où ?</p>
        <h1 style="font-size:22px;margin:0 0 12px">${name} veut se connecter avec toi</h1>
        <p style="font-size:15px;line-height:1.6;color:#5d6673;margin:0 0 20px">${name} part à ${where}. Si tu acceptes, vous verrez le WhatsApp l'un de l'autre. Tant que tu n'acceptes pas, ton numéro reste privé.</p>
        <a href="${SITE_URL}" style="display:inline-block;padding:12px 20px;border-radius:8px;background:#001931;color:#fff;text-decoration:none;font-weight:600">Voir la demande</a>
        <p style="font-size:13px;color:#9aa1ab;margin:20px 0 0">${name} wants to connect with you on Tu pars où ?. Open your space to accept or decline.</p>
      </div>`).catch(() => {});
  }
  return { status: "pending_out" };
}

// Accepter ou refuser la demande reçue de l'étudiant `fromId`
export async function answerConnection(viewer, fromId, accept) {
  const from = await studentById(fromId);
  if (!from) return { error: "Choix invalide." };
  const { ok } = await sbFetch(`connections?requester=eq.${encodeURIComponent(lc(from.email))}&target=eq.${encodeURIComponent(lc(viewer.email))}`, {
    method: "PATCH", prefer: "return=minimal",
    body: JSON.stringify({ status: accept ? "accepted" : "declined", answered_at: new Date().toISOString() }),
  });
  if (!ok) return { error: "Impossible d'enregistrer ton choix. Réessaie." };
  return { status: accept ? "connected" : "none" };
}

// Demandes reçues en attente, avec ce qu'il faut pour les afficher (pas de numéro)
export async function incomingRequests(email) {
  const conns = (await connectionsOf(email)).filter(c => lc(c.target) === lc(email) && c.status === "pending");
  if (!conns.length) return [];
  const list = conns.map(c => `"${lc(c.requester).replace(/"/g, "")}"`).join(",");
  const { data } = await sbFetch(`students?select=id,first_name,last_name,school,city,country,semester,trip_type,photo_url,linkedin_url&email=in.(${encodeURIComponent(list)})`);
  return (Array.isArray(data) ? data : []).map(s => ({
    uid: s.id, name: `${s.first_name} ${(s.last_name || " ")[0].toUpperCase()}.`, school: s.school, city: s.city, country: s.country,
    tripType: s.trip_type || "exchange", photo: s.photo_url || null, linkedin: s.linkedin_url || null,
  }));
}
