// Langue du site : français (par défaut) ou anglais, au choix en haut à droite.
// Usage : tr("Texte français", "English text"). Le choix est gardé sur l'appareil.

const KEY = "tpo_lang";

function detect() {
    try {
        const saved = localStorage.getItem(KEY);
        if (saved === "fr" || saved === "en") return saved;
    } catch { /* stockage indisponible */ }
    // Première visite : français (le public est d'abord emlyon) ; le visiteur passe en anglais d'un clic
    return "fr";
}

let LANG = detect();
if (typeof document !== "undefined") document.documentElement.lang = LANG;

export const getLang = () => LANG;
export const isEn = () => LANG === "en";
const listeners = new Set();
export function setLang(l) {
    LANG = l === "en" ? "en" : "fr";
    try { localStorage.setItem(KEY, LANG); } catch { /* rien */ }
    if (typeof document !== "undefined") document.documentElement.lang = LANG;
    listeners.forEach(fn => fn(LANG));
}
// Prévenir l'application quand la langue change (pour tout réafficher)
export function onLangChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }

export const tr = (fr, en) => (LANG === "en" ? en : fr);

// Pluriel simple : plural(n, "étudiant", "étudiants")
export const plural = (n, one, many) => (n > 1 ? many : one);

// Les messages d'erreur du serveur suivent la langue choisie : on ajoute la langue à chaque appel /api/
if (typeof window !== "undefined" && !window.__tpoFetch) {
    const orig = window.fetch.bind(window);
    window.__tpoFetch = true;
    window.fetch = (url, opts = {}) => {
        if (typeof url === "string" && url.startsWith("/api/")) {
            opts = { ...opts, headers: { ...(opts.headers || {}), "X-Lang": LANG } };
        }
        return orig(url, opts);
    };
}

// ── Noms de lieux ─────────────────────────────────────────────────────────────
// Les données sont enregistrées en français ; on les affiche en anglais si besoin.
const COUNTRIES_EN = {
    "Allemagne": "Germany", "Argentine": "Argentina", "Autriche": "Austria", "Belgique": "Belgium", "Brésil": "Brazil",
    "Bulgarie": "Bulgaria", "Cambodge": "Cambodia", "Chili": "Chile", "Chine": "China", "Corée du Sud": "South Korea",
    "Croatie": "Croatia", "Danemark": "Denmark", "Égypte": "Egypt", "Espagne": "Spain", "Estonie": "Estonia",
    "États-Unis": "United States", "Finlande": "Finland", "Grèce": "Greece", "Inde": "India", "Indonésie": "Indonesia",
    "Irlande": "Ireland", "Italie": "Italy", "Japon": "Japan", "Lettonie": "Latvia", "Lituanie": "Lithuania",
    "Malaisie": "Malaysia", "Maroc": "Morocco", "Mexique": "Mexico", "Pays-Bas": "Netherlands", "Pérou": "Peru",
    "Pologne": "Poland", "République tchèque": "Czech Republic", "Roumanie": "Romania", "Royaume-Uni": "United Kingdom",
    "Sénégal": "Senegal", "Singapour": "Singapore", "Slovaquie": "Slovakia", "Slovénie": "Slovenia", "Suède": "Sweden",
    "Suisse": "Switzerland", "Taïwan": "Taiwan", "Thaïlande": "Thailand", "Tunisie": "Tunisia", "Turquie": "Turkey",
    "Émirats arabes unis": "United Arab Emirates", "Norvège": "Norway", "Hongrie": "Hungary", "Australie": "Australia",
    "Nouvelle-Zélande": "New Zealand", "Afrique du Sud": "South Africa", "Colombie": "Colombia", "Côte d'Ivoire": "Ivory Coast",
    "Liban": "Lebanon", "Arabie saoudite": "Saudi Arabia", "Qatar": "Qatar", "Israël": "Israel", "Luxembourg": "Luxembourg",
    "France": "France", "Canada": "Canada", "Portugal": "Portugal", "Philippines": "Philippines", "Vietnam": "Vietnam",
    "Hong Kong": "Hong Kong", "Kazakhstan": "Kazakhstan", "Uruguay": "Uruguay", "Russie": "Russia", "Ukraine": "Ukraine",
};
const CITIES_EN = {
    "Francfort": "Frankfurt", "Vienne": "Vienna", "Louvain": "Leuven", "Pékin": "Beijing", "Séoul": "Seoul",
    "Copenhague": "Copenhagen", "Barcelone": "Barcelona", "Grenade": "Granada", "Salamanque": "Salamanca",
    "Valence": "Valencia", "Athènes": "Athens", "Trente": "Trento", "Venise": "Venice", "Mexico": "Mexico City",
    "Groningue": "Groningen", "Manille": "Manila", "Varsovie": "Warsaw", "Lisbonne": "Lisbon", "Bucarest": "Bucharest",
    "Londres": "London", "Singapour": "Singapore", "Bâle": "Basel", "Saint-Gall": "St. Gallen", "Hanoï": "Hanoi",
    "Hô Chi Minh-Ville": "Ho Chi Minh City", "Le Caire": "Cairo", "Dubaï": "Dubai", "Genève": "Geneva",
    "Bruxelles": "Brussels", "Moscou": "Moscow", "Le Cap": "Cape Town", "New York": "New York", "Montréal": "Montreal",
};
const invert = o => Object.fromEntries(Object.entries(o).map(([fr, en]) => [en.toLowerCase(), fr]));
const COUNTRIES_FR = invert(COUNTRIES_EN);
const CITIES_FR = invert(CITIES_EN);

export const countryName = c => (LANG === "en" && c ? COUNTRIES_EN[c] || c : c);
export const cityName = c => (LANG === "en" && c ? CITIES_EN[c] || c : c);
export const countryEn = c => COUNTRIES_EN[c] || c;
export const cityEn = c => CITIES_EN[c] || c;
// Semestre affiché : un stage n'a pas de semestre « Fall / Spring », on montre les mois
export function periodLabel(semester, tripType = "exchange") {
    if (tripType === "internship") return { fall: tr("Sept – Déc", "Sept – Dec"), spring: tr("Janv – Juin", "Jan – June"), double: tr("Année complète", "Full year") }[semester] || "";
    return { fall: "Fall", spring: "Spring", double: tripType === "freemover" ? tr("Année complète", "Full year") : tr("Double diplôme", "Double degree") }[semester] || "";
}
// Saisie libre (stage, freemover) : un nom anglais connu est enregistré sous son nom français,
// pour que « Italy » et « Italie » donnent les mêmes matchs.
export const toFrCountry = c => COUNTRIES_FR[(c || "").trim().toLowerCase()] || c;
export const toFrCity = c => CITIES_FR[(c || "").trim().toLowerCase()] || c;

// « en Chine » / « in China », « au Japon », « aux États-Unis »…
const AU = new Set(["Brésil", "Cambodge", "Chili", "Danemark", "Japon", "Kazakhstan", "Maroc", "Mexique", "Pérou", "Portugal", "Royaume-Uni", "Sénégal", "Canada", "Vietnam", "Luxembourg", "Liban", "Qatar"]);
const AUX = new Set(["États-Unis", "Pays-Bas", "Philippines", "Émirats arabes unis"]);
export function inCountry(c) {
    if (LANG === "en") return `in ${countryName(c)}`;
    if (AUX.has(c)) return `aux ${c}`;
    if (AU.has(c)) return `au ${c}`;
    if (c === "Singapour" || c === "Hong Kong" || c === "Taïwan") return `à ${c}`;
    return `en ${c}`;
}
