import { CITY_POS } from "../../src/mapData.js";

// Groupes WhatsApp : un par continent suffit (5 groupes). Une grande ville peut aussi avoir le sien,
// qui passe alors avant celui du continent. Seuls les étudiants concernés reçoivent le lien.
//
// Pour ajouter un groupe : crée-le dans WhatsApp, puis Infos du groupe > Inviter via un lien > Copier le lien,
// et colle le lien entre les guillemets. Laisse "" pour un groupe qui n'existe pas encore (pas de bouton).
export const GROUPS = {
  "Europe": "",
  "Asie": "",
  "Amérique du Nord": "",
  "Amérique du Sud": "",
  "Afrique": "",
  "Océanie": "",
  // Groupe d'une ville, écrite comme sur le site : "Ville|Pays"
  // "Shanghai|Chine": "https://chat.whatsapp.com/XXXXXXXXXXXXXXXXXXXXXX",
};

// Continent d'une ville : liste des universités partenaires, sinon coordonnées enregistrées (stage, freemover)
export function continentOf({ city, lat, lng }) {
  if (CITY_POS[city]) return CITY_POS[city][2];
  if (lat == null || lng == null) return null;
  if (lng < -30) return lat > 13 ? "Amérique du Nord" : "Amérique du Sud";
  if (lat < -10 && lng > 110) return "Océanie";
  if (lat >= 35 && lng < 60) return "Europe";
  if (lng < 52 && lat < 35) return lng > 34 && lat > 12 ? "Asie" : "Afrique";
  return "Asie";
}

// { link, name } : le groupe de la ville s'il existe, sinon celui du continent
export function groupFor(trip) {
  const own = GROUPS[`${trip.city}|${trip.country}`];
  if (own) return { link: own, name: trip.city };
  const zone = continentOf(trip);
  return zone && GROUPS[zone] ? { link: GROUPS[zone], name: zone } : null;
}
