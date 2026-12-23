// Messages d'erreur en anglais quand le site est affiché en anglais (en-tête X-Lang: en).
// Appeler localize(req, res) au début de chaque route : res.json traduit alors body.error.

const EN = {
  "Semestre invalide.": "Invalid semester.",
  "Impossible de supprimer ce départ. Réessaie.": "Couldn't remove this trip. Try again.",
  "Compte introuvable. Reconnecte-toi.": "Account not found. Log in again.",
  "Un code a déjà été envoyé. Attends 1 minute.": "A code was already sent. Wait 1 minute.",
  "Impossible d'enregistrer. Réessaie.": "Couldn't save. Try again.",
  "Erreur lors de l'inscription.": "Sign-up failed.",
  "Session expirée. Reconnecte-toi avec ton email.": "Session expired. Log in again with your email.",
  "Cette adresse email est deja inscrite.": "This email address is already registered.",
  "Les profils stage et freemover ne sont pas encore ouverts. Réessaie bientôt.": "Internship and freemover profiles aren't open yet. Try again soon.",
  "Les inscriptions stage et freemover ne sont pas encore ouvertes. Réessaie bientôt.": "Internship and freemover sign-ups aren't open yet. Try again soon.",
  "Inscription introuvable.": "Registration not found.",
  "Impossible de charger la carte.": "Couldn't load the map.",
  "Adresse email emlyon requise.": "An emlyon email address is required.",
  "Trop de tentatives. Demande un nouveau code.": "Too many attempts. Ask for a new code.",
  "Impossible de charger la liste.": "Couldn't load the list.",
  "Code expiré. Demande un nouveau code.": "Code expired. Ask for a new code.",
  "Informations invalides.": "Invalid information.",
  "Erreur lors de la suppression.": "Deletion failed.",
  "Impossible d'enregistrer ton choix. Réessaie.": "Couldn't save your choice. Try again.",
  "Code invalide ou expiré. Demande un nouveau code.": "Invalid or expired code. Ask for a new code.",
  "Numéro WhatsApp invalide.": "Invalid WhatsApp number.",
  "Réglage pas encore activé côté base de données.": "This setting isn't enabled in the database yet.",
  "Informations trop longues.": "Information too long.",
  "Email et code requis.": "Email and code required.",
  "Entre ton numéro WhatsApp.": "Enter your WhatsApp number.",
  "Email introuvable. Verifie ou inscris-toi.": "Email not found. Check it or sign up.",
  "Entre ton prénom et ton nom.": "Enter your first and last name.",
  "Choix invalide.": "Invalid choice.",
  "Indique la ville et le pays.": "Enter the city and the country.",
  "Informations manquantes ou invalides.": "Missing or invalid information.",
  "Type de départ invalide.": "Invalid trip type.",
  "Impossible d'enregistrer ce départ. Réessaie.": "Couldn't save this trip. Try again.",
  "L'ajout d'un second départ n'est pas encore ouvert. Réessaie bientôt.": "Adding a second trip isn't open yet. Try again soon.",
  "Impossible d'envoyer l'email. Réessaie.": "Couldn't send the email. Try again.",
  "Indique ton entreprise.": "Enter your company.",
  "Indique ton université.": "Enter your university.",
  "Choisis ta destination dans la liste.": "Pick your destination from the list.",
  "Non connecté.": "Not logged in.",
  "Année invalide.": "Invalid year.",
  "Lien LinkedIn invalide.": "Invalid LinkedIn link.",
  "Trop de demandes en attente.": "Too many pending requests.",
  "Impossible d'envoyer la demande. Réessaie.": "Couldn't send the request. Try again.",
  "Colle le lien d'invitation du groupe (il commence par https://chat.whatsapp.com/).": "Paste the group's invite link (it starts with https://chat.whatsapp.com/).",
  "Les groupes WhatsApp ne sont pas encore ouverts. Réessaie bientôt.": "WhatsApp groups aren't open yet. Try again soon.",
  "Un groupe existe déjà pour cette ville. Recharge la page pour le rejoindre.": "A group already exists for this city. Reload the page to join it.",
  "Impossible d'enregistrer le lien. Réessaie.": "Couldn't save the link. Try again.",
  "Pas disponible avec le compte démo.": "Not available with the demo account.",
};

export const wantsEnglish = req => String(req.headers?.["x-lang"] || "").toLowerCase() === "en";

export function translate(msg) {
  if (typeof msg !== "string") return msg;
  if (EN[msg]) return EN[msg];
  const m = msg.match(/^Code incorrect\. (\d+) tentatives? restantes?\.$/);
  if (m) return `Wrong code. ${m[1]} attempt${m[1] === "1" ? "" : "s"} left.`;
  return msg;
}

export function localize(req, res) {
  if (!wantsEnglish(req) || res.__localized) return;
  res.__localized = true;
  const json = res.json.bind(res);
  res.json = body => json(body && typeof body.error === "string" ? { ...body, error: translate(body.error) } : body);
}
