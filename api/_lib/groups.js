// Groupes WhatsApp par ville : un étudiant qui part dans une ville de cette liste voit le bouton
// « Rejoindre le groupe de <ville> » dans Mon espace. Seuls les étudiants de cette ville reçoivent le lien.
//
// Pour ajouter un groupe : crée-le dans WhatsApp, puis Infos du groupe > Inviter via un lien > Copier le lien,
// et ajoute une ligne "Ville|Pays": "lien". La ville et le pays s'écrivent comme sur le site (en français).
// Une ville absente de la liste n'affiche pas de bouton.
export const GROUPS = {
  // "Shanghai|Chine": "https://chat.whatsapp.com/XXXXXXXXXXXXXXXXXXXXXX",
};

export const groupLink = (city, country) => GROUPS[`${city}|${country}`] || null;
