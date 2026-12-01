// Compte de démonstration : pour montrer le site à de futurs utilisateurs.
// - Adresse : demo@edu.em-lyon.com, code toujours 123456 (aucun email n'est envoyé).
// - À chaque nouvelle inscription, l'ancien compte démo est effacé : on refait le parcours en entier.
// - Le compte démo n'apparaît nulle part pour les vrais étudiants (carte, compteurs, matchs),
//   et il ne voit que des matchs fictifs : aucun vrai nom ni numéro ne s'affiche pendant une démo.

export const DEMO_EMAIL = "demo@edu.em-lyon.com";
export const DEMO_CODE = "123456";

export const isDemo = email => (email || "").toLowerCase().trim() === DEMO_EMAIL;

// Filtre PostgREST à ajouter aux requêtes sur students / extra_trips
export const NOT_DEMO = `email=neq.${encodeURIComponent(DEMO_EMAIL)}`;

const FAKE = [
  ["Léa", "Martin", ["coloc", "amis"]],
  ["Hugo", "Bernard", ["amis", "activites"]],
  ["Inès", "Dubois", ["conseils"]],
];

// Matchs fictifs pour un départ du compte démo (même école, même ville)
export function fakeMatches(trip, prefix = "demo") {
  if (!trip?.school) return [];
  return FAKE.map(([firstName, lastName, lookingFor], i) => ({
    id: `${prefix}-${i}`,
    firstName,
    lastName,
    email: null,
    whatsapp: "+33600000000",
    semester: trip.semester || "fall",
    tripType: trip.trip_type || "exchange",
    lookingFor,
    destination: { school: trip.school, city: trip.city, country: trip.country },
  }));
}
