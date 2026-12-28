import { useState, useRef, useEffect } from "react";
import WorldMap, { HomeGlobe, DirectoryPage } from "./WorldMap";
import { ShareBar, SITE_URL, destinationMessage, waButton, WhatsAppIcon } from "./share";
import { avatarColor } from "./avatarColor";
import { Avatar, LinkedinButton } from "./Avatar";
import { tr, getLang, setLang, onLangChange, countryName, cityName, countryEn, cityEn, toFrCountry, toFrCity, plural, periodLabel } from "./i18n";
import Dashboard, { DestinationBanner, departProgress, yearLabel } from "./Dashboard";
const DOMAIN = "@edu.em-lyon.com";

async function getStats() {
    const res = await fetch("/api/stats");
    return res.ok ? await res.json() : { total: 0, countries: 0 };
}

async function getDestinationPreview(school) {
    const res = await fetch(`/api/stats?school=${encodeURIComponent(school)}`);
    return res.ok ? await res.json() : { count: 0, initials: [] };
}

// Stage / freemover : combien d'étudiants emlyon dans la ville
async function getCityPreview(city, country) {
    const res = await fetch(`/api/stats?city=${encodeURIComponent(city)}&country=${encodeURIComponent(country)}`);
    return res.ok ? await res.json() : { count: 0, initials: [] };
}

// Jeton de session (renvoyé par /api/verify-code) gardé sur l'appareil pour rester connecté.
const TOKEN_KEY = "tpo_session";
function loadToken() { try { return localStorage.getItem(TOKEN_KEY); } catch { return null; } }
function saveToken(t) { try { t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY); } catch {} }
// Sans jeton, le navigateur envoie quand même le cookie de session posé par le serveur
const authHeaders = (token) => (token ? { "Content-Type": "application/json", Authorization: `Bearer ${token}` } : { "Content-Type": "application/json" });

async function getMatches(token) {
    const res = await fetch("/api/matches", {
          method: "POST",
          headers: authHeaders(token),
          body: "{}",
    });
    if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          const e = new Error(err.error || tr("Email introuvable. Vérifie ou inscris-toi.", "Email not found. Check it or sign up."));
          e.status = res.status;
          throw e;
    }
    return res.json();
}

async function insertStudent(s, token) {
    const res = await fetch("/api/register", {
          method: "POST",
          headers: authHeaders(token),
          body: JSON.stringify({
                  firstName: s.firstName,
                  lastName: s.lastName,
                  email: s.email,
                  whatsapp: s.whatsappNumber?.trim() || null,
                  semester: s.semester,
                  lookingFor: s.lookingFor || [],
                  tripType: s.tripType,
                  // Ancien qui s'inscrit après coup : année passée, et visible comme ancien (c'est le but)
                  academicYear: s.past ? s.academicYear : s.nextYear ? CURRENT_YEAR + 1 : CURRENT_YEAR,
                  alumniOk: s.past ? true : !!s.alumniOk,
                  destination: pickedDestination(s),
          }),
    });
    if (!res.ok) {
          const err = await res.json();
          throw new Error(err.error || tr("Erreur lors de l'inscription.", "Sign-up failed."));
    }
    return res.json();
}

const DESTINATIONS = [
  {country:"Allemagne",city:"Francfort",school:"Frankfurt School of Finance & Management"},
  {country:"Allemagne",city:"Würzburg",school:"University of Würzburg"},
  {country:"Allemagne",city:"Munich",school:"Ludwig-Maximilians-Universität München"},
  {country:"Allemagne",city:"Munich",school:"Munich Business School"},
  {country:"Allemagne",city:"Munich",school:"TUM School of Management"},
  {country:"Allemagne",city:"Münster",school:"Westfälische Wilhelms-Universität Münster"},
  {country:"Allemagne",city:"Mannheim",school:"Universität Mannheim Business School"},
  {country:"Allemagne",city:"Cologne",school:"University of Cologne"},
  {country:"Allemagne",city:"Vallendar",school:"WHU – Otto Beisheim School of Management"},
  {country:"Allemagne",city:"Oestrich-Winkel",school:"EBS Business School"},
  {country:"Argentine",city:"Buenos Aires",school:"Universidad Austral"},
  {country:"Argentine",city:"Buenos Aires",school:"Universidad del CEMA"},
  {country:"Argentine",city:"Buenos Aires",school:"Universidad Torcuato Di Tella"},
  {country:"Autriche",city:"Innsbruck",school:"MCI Management Center Innsbruck"},
  {country:"Autriche",city:"Vienne",school:"WU Wirtschaftsuniversität Wien"},
  {country:"Belgique",city:"Louvain",school:"Katholieke Universiteit Leuven"},
  {country:"Belgique",city:"Liège",school:"Université de Liège"},
  {country:"Brésil",city:"São Paulo",school:"Insper – Instituto de Ensino e Pesquisa"},
  {country:"Bulgarie",city:"Sofia",school:"Sofia University St. Kliment Ohridski"},
  {country:"Cambodge",city:"Phnom Penh",school:"NUM National University of Management"},
  {country:"Canada",city:"Ottawa",school:"Carleton University"},
  {country:"Canada",city:"Halifax",school:"Dalhousie University"},
  {country:"Canada",city:"Montréal",school:"ESG UQAM"},
  {country:"Canada",city:"Toronto",school:"Glendon College, York University"},
  {country:"Canada",city:"Calgary",school:"Haskayne Business School, Calgary University"},
  {country:"Canada",city:"Kingston",school:"Smith School of Business, Queen's University"},
  {country:"Canada",city:"Sherbrooke",school:"Université de Sherbrooke"},
  {country:"Canada",city:"Rimouski",school:"Université du Québec à Rimouski"},
  {country:"Canada",city:"Saskatoon",school:"University of Saskatchewan, Edwards School of Business"},
  {country:"Canada",city:"Victoria",school:"University of Victoria"},
  {country:"Canada",city:"Toronto",school:"York University, Schulich School of Business"},
  {country:"Chili",city:"Santiago",school:"Universidad Adolfo Ibáñez"},
  {country:"Chili",city:"Santiago",school:"Universidad de Chile"},
  {country:"Chili",city:"Santiago",school:"Universidad de los Andes"},
  {country:"Chine",city:"Shenzhen",school:"Chinese University of Hong Kong – Shenzhen"},
  {country:"Chine",city:"Shanghai",school:"emlyon campus Shanghai"},
  {country:"Chine",city:"Pékin",school:"Renmin University"},
  {country:"Chine",city:"Shanghai",school:"SILC"},
  {country:"Chine",city:"Shanghai",school:"Tongji University"},
  {country:"Chine",city:"Hangzhou",school:"Zhejiang University"},
  {country:"Corée du Sud",city:"Séoul",school:"Hankuk University of Foreign Studies (HUFS)"},
  {country:"Corée du Sud",city:"Daegu",school:"Kyungpook National University"},
  {country:"Corée du Sud",city:"Séoul",school:"Seoul National University"},
  {country:"Corée du Sud",city:"Séoul",school:"Sungkyunkwan University"},
  {country:"Croatie",city:"Zagreb",school:"University of Zagreb, Faculty of Economics and Business"},
  {country:"Croatie",city:"Zagreb",school:"Zagreb School of Economics and Management"},
  {country:"Danemark",city:"Copenhague",school:"Copenhagen Business School"},
  {country:"Égypte",city:"Le Caire",school:"American University in Cairo (AUC)"},
  {country:"Espagne",city:"Bilbao / Madrid",school:"Deusto Business School"},
  {country:"Espagne",city:"Madrid",school:"ESIC Business and Marketing School"},
  {country:"Espagne",city:"Madrid",school:"IE Universidad"},
  {country:"Espagne",city:"Madrid",school:"Universidad Carlos III"},
  {country:"Espagne",city:"Grenade",school:"Universidad de Granada"},
  {country:"Espagne",city:"Pamplona",school:"Universidad de Navarra"},
  {country:"Espagne",city:"Salamanque",school:"Universidad de Salamanca"},
  {country:"Espagne",city:"Valence",school:"Universidad de Valencia"},
  {country:"Espagne",city:"Barcelone",school:"Universitat Pompeu Fabra"},
  {country:"Estonie",city:"Tallinn",school:"Tallinn University of Technology"},
  {country:"États-Unis",city:"Worcester (MA)",school:"Clark University"},
  {country:"États-Unis",city:"Murray (KY)",school:"Murray State University"},
  {country:"États-Unis",city:"Dartmouth (MA)",school:"University of Massachusetts Dartmouth"},
  {country:"États-Unis",city:"Portland (OR)",school:"University of Portland"},
  {country:"États-Unis",city:"Columbia (SC)",school:"University of South Carolina, Darla Moore School of Business"},
  {country:"États-Unis",city:"Bowling Green (KY)",school:"Western Kentucky University (WKU)"},
  {country:"Finlande",city:"Helsinki",school:"Aalto University School of Business"},
  {country:"Finlande",city:"Turku",school:"Åbo Akademi"},
  {country:"Finlande",city:"Helsinki",school:"Hanken School of Economics"},
  {country:"Grèce",city:"Athènes",school:"Athens University of Economics and Business"},
  {country:"Hong Kong",city:"Hong Kong",school:"City University of Hong Kong"},
  {country:"Hong Kong",city:"Hong Kong",school:"Hong Kong Baptist University"},
  {country:"Hong Kong",city:"Hong Kong",school:"Lingnan University"},
  {country:"Inde",city:"Indore",school:"IIM Indore"},
  {country:"Inde",city:"Sonipat",school:"O.P. Jindal Global University"},
  {country:"Indonésie",city:"Jakarta",school:"Binus University"},
  {country:"Indonésie",city:"Jakarta",school:"IPMI International Business School"},
  {country:"Irlande",city:"Limerick",school:"University of Limerick, Kemmy Business School"},
  {country:"Italie",city:"Venise",school:"Cà Foscari, University of Venice"},
  {country:"Italie",city:"Rome",school:"Luiss Università Guido Carli"},
  {country:"Italie",city:"Milan",school:"Politecnico di Milano"},
  {country:"Italie",city:"Milan",school:"Università Bocconi"},
  {country:"Italie",city:"Milan",school:"Università Cattolica del Sacro Cuore"},
  {country:"Italie",city:"Brescia",school:"Università degli Studi di Brescia"},
  {country:"Italie",city:"Trente",school:"Università degli Studi di Trento"},
  {country:"Japon",city:"Nagoya",school:"Nagoya University of Commerce and Business"},
  {country:"Japon",city:"Tokyo",school:"Waseda University"},
  {country:"Kazakhstan",city:"Almaty",school:"Almaty Management University"},
  {country:"Lettonie",city:"Riga",school:"Stockholm School of Economics in Riga (SSE Riga)"},
  {country:"Lituanie",city:"Vilnius",school:"ISM University of Management and Economics"},
  {country:"Malaisie",city:"Kuala Lumpur",school:"Universiti Kebangsaan Malaysia"},
  {country:"Maroc",city:"Ifrane",school:"Al Akhawayn University"},
  {country:"Maroc",city:"Benguerir",school:"Mohammed VI Polytechnic University (UM6P)"},
  {country:"Maroc",city:"Rabat",school:"Rabat Business School"},
  {country:"Mexique",city:"Mexico",school:"Anáhuac México University"},
  {country:"Mexique",city:"Monterrey",school:"Tecnológico de Monterrey"},
  {country:"Mexique",city:"Puebla",school:"Universidad de las Américas"},
  {country:"Pays-Bas",city:"Rotterdam",school:"Erasmus University, Rotterdam School of Management"},
  {country:"Pays-Bas",city:"Maastricht",school:"Maastricht University"},
  {country:"Pays-Bas",city:"Amsterdam",school:"University of Amsterdam, Economics and Business"},
  {country:"Pays-Bas",city:"Groningue",school:"University of Groningen"},
  {country:"Pérou",city:"Lima",school:"Universidad del Pacifico"},
  {country:"Pérou",city:"Lima",school:"Universidad ESAN"},
  {country:"Philippines",city:"Manille",school:"Ateneo de Manila University"},
  {country:"Pologne",city:"Varsovie",school:"Kozminski University"},
  {country:"Pologne",city:"Varsovie",school:"SGH Warsaw School of Economics"},
  {country:"Portugal",city:"Lisbonne",school:"ISEG – Lisbon School of Economics & Management"},
  {country:"Portugal",city:"Lisbonne",school:"Nova University Lisbon"},
  {country:"Portugal",city:"Lisbonne",school:"Universidade Católica Portuguesa, Lisbon"},
  {country:"Portugal",city:"Porto",school:"Católica Porto Business School"},
  {country:"République tchèque",city:"Prague",school:"Faculty of Social Sciences, Charles University"},
  {country:"République tchèque",city:"Prague",school:"Prague University of Economics and Business (VSE)"},
  {country:"Roumanie",city:"Bucarest",school:"The Bucharest University of Economic Studies"},
  {country:"Royaume-Uni",city:"Birmingham",school:"Aston University"},
  {country:"Royaume-Uni",city:"Belfast",school:"Queen's Business School"},
  {country:"Royaume-Uni",city:"Londres",school:"The London Interdisciplinary School"},
  {country:"Sénégal",city:"Dakar",school:"ISM Dakar"},
  {country:"Singapour",city:"Singapour",school:"Singapore Management University"},
  {country:"Slovaquie",city:"Bratislava",school:"University of Economics in Bratislava"},
  {country:"Slovénie",city:"Ljubljana",school:"University of Ljubljana"},
  {country:"Slovénie",city:"Maribor",school:"University of Maribor"},
  {country:"Suède",city:"Stockholm",school:"Stockholm School of Economics"},
  {country:"Suède",city:"Linköping",school:"Linköping University"},
  {country:"Suède",city:"Lund",school:"Lund University"},
  {country:"Suède",city:"Stockholm",school:"Stockholm University, Stockholm Business School"},
  {country:"Suisse",city:"Bâle",school:"University of Applied Sciences Northwestern Switzerland (FHNW)"},
  {country:"Suisse",city:"Saint-Gall",school:"University of St. Gallen"},
  {country:"Taïwan",city:"Taipei",school:"National Chengchi University"},
  {country:"Taïwan",city:"Chiayi",school:"National Chung Cheng University, College of Management"},
  {country:"Taïwan",city:"Kaohsiung",school:"National Sun Yat-Sen University"},
  {country:"Taïwan",city:"Taipei",school:"National Taiwan University"},
  {country:"Thaïlande",city:"Bangkok",school:"Chulalongkorn Business School"},
  {country:"Thaïlande",city:"Bangkok",school:"Thammasat Business School"},
  {country:"Tunisie",city:"Tunis",school:"Esprit School of Business (ESB)"},
  {country:"Turquie",city:"Istanbul",school:"Bogazici University"},
  {country:"Turquie",city:"Istanbul",school:"Koç University"},
  {country:"Turquie",city:"Istanbul",school:"Ozyegin University (OzU)"},
  {country:"Uruguay",city:"Montevideo",school:"Universidad Católica del Uruguay"},
  {country:"Uruguay",city:"Montevideo",school:"Universidad de Montevideo"},
  {country:"Uruguay",city:"Montevideo",school:"Universidad ORT"},
  {country:"Vietnam",city:"Hô Chi Minh-Ville",school:"Ton Duc Thang University"},
  {country:"Vietnam",city:"Hanoï",school:"VinUniversity"},
  ];
const PARTNER_SCHOOLS = new Set(DESTINATIONS.map(d => d.school)).size;
const PARTNER_COUNTRIES = new Set(DESTINATIONS.map(d => d.country)).size;


const COUNTRY_CODES = [
    ["+33","FR"],["+1","US"],["+44","GB"],["+49","DE"],["+34","ES"],
    ["+39","IT"],["+31","NL"],["+32","BE"],["+41","CH"],["+46","SE"],
    ["+47","NO"],["+45","DK"],["+358","FI"],["+351","PT"],["+48","PL"],
    ["+55","BR"],["+52","MX"],["+54","AR"],["+56","CL"],["+57","CO"],
    ["+51","PE"],["+598","UY"],["+86","CN"],["+81","JP"],["+82","KR"],
    ["+91","IN"],["+65","SG"],["+60","MY"],["+66","TH"],["+84","VN"],
    ["+62","ID"],["+63","PH"],["+971","AE"],["+212","MA"],["+221","SN"],
    ["+20","EG"],["+7","RU"],["+380","UA"],["+420","CZ"],["+36","HU"],
    ["+40","RO"],["+359","BG"],["+385","HR"],["+386","SI"],["+421","SK"],
    ["+370","LT"],["+371","LV"],["+372","EE"],["+30","GR"],["+90","TR"],
    ["+972","IL"],["+61","AU"],["+27","ZA"],["+234","NG"],["+254","KE"],
  ];

// Année académique en cours (2026 = 2026–2027)
const CURRENT_YEAR = (d => (d.getMonth() >= 7 ? d.getFullYear() : d.getFullYear() - 1))(new Date());
const PAST_YEARS = Array.from({ length: 8 }, (_, i) => CURRENT_YEAR - 1 - i);

const SEMESTER_LABELS = { fall: "Fall", spring: "Spring", get double() { return tr("Double diplôme", "Double degree"); } };

// Charte graphique inspirée d'emlyon business school : sobre, beaucoup d'espace, peu d'effets
// Style épuré inspiré d'Apple : blanc, gris très clair, texte presque noir, bleu pour les actions, police du système
const T = {
    bg: "#ffffff", bgCard: "#ffffff", bgHover: "#f5f5f7", bgSoft: "#f5f5f7",
    border: "#e8e8ed", borderStrong: "#d2d2d7",
    text: "#1d1d1f", muted: "#6e6e73", faint: "#86868b",
    accent: "#0071e3", accentHover: "#0077ed", accentFg: "#ffffff", accentSoft: "#e8f2fd",
    navy: "#1d1d1f", navySoft: "#f5f5f7", gold: "rgba(255,255,255,0.86)",
    green: "#1d8a3a", greenBg: "#eef8f0",
    red: "#e30000", radius: "14px", radiusLg: "22px",
    shadow: "none",
    shadowMd: "0 4px 24px rgba(0,0,0,0.08)",
    serif: "-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'SF Pro Text', 'Helvetica Neue', 'Segoe UI', Roboto, Arial, sans-serif",
};

// Boutons et titres réutilisés partout
// Boutons en pilule, comme Apple : bleu plein pour l'action principale, contour bleu pour la secondaire
const btnPrimary = (enabled = true) => ({
    padding: "13px 22px", background: enabled ? T.accent : T.bgHover, color: enabled ? T.accentFg : T.faint,
    border: "none", borderRadius: 980, fontSize: 17, fontWeight: 400, letterSpacing: "-0.01em", width: "100%",
    cursor: enabled ? "pointer" : "not-allowed",
    boxShadow: enabled ? "0 6px 18px rgba(0,113,227,0.28)" : "none",
});
const btnSecondary = { padding: "12px 22px", background: "transparent", color: T.accent, border: `1px solid ${T.accent}`, borderRadius: 980, fontSize: 17, fontWeight: 400, letterSpacing: "-0.01em", cursor: "pointer", width: "100%" };
const btnGhost = { padding: "10px", background: "transparent", color: T.accent, border: "none", borderRadius: T.radius, fontSize: 15, cursor: "pointer", width: "100%" };
const pillBack = { display: "inline-flex", alignItems: "center", gap: 6, background: "none", border: "none", padding: "4px 0", fontSize: 15, color: T.accent, cursor: "pointer" };
const eyebrow = { fontSize: 15, fontWeight: 600, color: T.accent, margin: "0 0 10px" };
const h2Style = { fontFamily: T.serif, fontSize: "clamp(32px, 4.6vw, 44px)", fontWeight: 700, letterSpacing: "-0.035em", lineHeight: 1.06, color: T.text, margin: "0 0 12px" };

// Choix de la langue (en haut à droite)
function LangSwitch() {
    const lang = getLang();
    const opt = l => ({ padding: "3px 7px", border: "none", borderRadius: 980, cursor: "pointer", fontSize: 12, fontWeight: lang === l ? 600 : 400,
                        background: lang === l ? T.bgHover : "transparent", color: lang === l ? T.text : T.faint });
    return (
          <div role="group" aria-label={tr("Langue", "Language")} style={{ display: "inline-flex", gap: 2 }}>
            <button onClick={() => setLang("fr")} aria-pressed={lang === "fr"} style={opt("fr")}>FR</button>
            <button onClick={() => setLang("en")} aria-pressed={lang === "en"} style={opt("en")}>EN</button>
          </div>
        );
}

// En-tête commun
function Header({ go, registered }) {
    return (
          <header style={{ position: "sticky", top: 0, zIndex: 50, background: "rgba(255,255,255,0.8)", backdropFilter: "saturate(180%) blur(20px)", WebkitBackdropFilter: "saturate(180%) blur(20px)", borderBottom: "1px solid rgba(0,0,0,0.08)" }}>
            <div style={{ maxWidth: 1024, margin: "0 auto", padding: "0 clamp(16px, 4vw, 22px)", height: 52, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
              <button onClick={() => go("welcome")} aria-label={tr("Accueil", "Home")} style={{ display: "flex", alignItems: "center", gap: 10, background: "none", border: "none", cursor: "pointer", padding: 0 }}>
                <span style={{ fontFamily: T.serif, fontSize: "clamp(16px, 4.6vw, 18px)", fontWeight: 600, letterSpacing: "-0.02em", color: T.text, whiteSpace: "nowrap" }}>Tu pars où ?</span>
              </button>
              <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
              <LangSwitch />
              <nav className="tpo-nav" style={{ display: "flex", alignItems: "center" }}>
                <button className="tpo-hide-xs" onClick={() => go("map")} style={{ background: "none", border: "none", color: "rgba(0,0,0,0.8)", fontSize: 13, cursor: "pointer", padding: 0 }}>{tr("Carte", "Map")}</button>
                <button className="tpo-hide-xs" onClick={() => go("directory")} style={{ background: "none", border: "none", color: "rgba(0,0,0,0.8)", fontSize: 13, cursor: "pointer", padding: 0 }}>{tr("Annuaire", "Directory")}</button>
                {!registered && <button onClick={() => go("lookup")} style={{ background: "none", border: "none", color: "rgba(0,0,0,0.8)", fontSize: 13, cursor: "pointer", padding: 0, whiteSpace: "nowrap" }}>{tr("Connexion", "Log in")}</button>}
                <button onClick={() => go(registered ? "matches" : "register")} style={{ background: T.accent, color: "#fff", border: "none", borderRadius: 980, padding: "6px clamp(10px, 3vw, 14px)", fontSize: 13, fontWeight: 400, cursor: "pointer", whiteSpace: "nowrap" }}>
                  {registered ? tr("Mon espace", "My space") : tr("S'inscrire", "Sign up")}
                </button>
              </nav>
              </div>
            </div>
          </header>
        );
}

// Pied de page commun
function Footer({ go }) {
    const link = { background: "none", border: "none", padding: 0, color: T.muted, fontSize: 12, cursor: "pointer" };
    return (
          <footer style={{ marginTop: "auto", background: T.bgSoft }}>
            <div style={{ maxWidth: 1024, margin: "0 auto", padding: "20px 22px 24px", display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12, borderTop: `1px solid ${T.borderStrong}` }}>
              <p style={{ fontSize: 12, color: T.faint }}>{tr("Projet non affilié à emlyon", "Project not affiliated with emlyon")}</p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 20 }}>
                <button style={link} onClick={() => go("map")}>{tr("Carte", "Map")}</button>
                <button style={link} onClick={() => go("matches")}>{tr("Mon espace", "My space")}</button>
                <button style={link} onClick={() => go("privacy")}>{tr("Confidentialité", "Privacy")}</button>
              </div>
            </div>
          </footer>
        );
}

// Mise en page de chaque écran : en-tête, contenu centré, pied de page
function Page({ go, registered, width = 440, center = false, children }) {
    return (
          <div style={{ minHeight: "100vh", background: T.bg, display: "flex", flexDirection: "column" }}>
            <Header go={go} registered={registered} />
            <main style={{ flex: 1, display: "flex", alignItems: center ? "center" : "flex-start", justifyContent: "center", padding: "clamp(40px, 7vw, 80px) 22px clamp(64px, 9vw, 112px)" }}>
              <div className="tpo-fade" style={{ width: "100%", maxWidth: width }}>{children}</div>
            </main>
            <Footer go={go} />
          </div>
        );
}

// ── Barre d'onglets en bas de l'écran (téléphone) ──
const NAV_ICONS = {
    home: "M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z",
    globe: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm-9 9h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3Z",
    users: "M16 19v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm13 8v-1a4 4 0 0 0-3-3.9M16 4.1a3.5 3.5 0 0 1 0 6.8",
    user: "M20 21v-1a5 5 0 0 0-5-5H9a5 5 0 0 0-5 5v1M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z",
    login: "M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3",
    plus: "M12 5v14M5 12h14",
    search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Zm5-2 5 5",
};
function BottomNav({ go, registered, screen, section }) {
    const items = registered
          ? [["matches", "Matchs", "users", "matchs"], ["directory", tr("Annuaire", "Directory"), "search", null], ["map", tr("Carte", "Map"), "globe", null], ["matches", tr("Profil", "Profile"), "user", "profil"]]
          : [["home", tr("Accueil", "Home"), "home", null], ["map", tr("Carte", "Map"), "globe", null], ["lookup", tr("Connexion", "Log in"), "login", null], ["register", tr("S'inscrire", "Sign up"), "plus", null]];
    const cur = screen === "home" && registered ? "matches" : screen;
    const isActive = (s, sec) => cur === s && (s !== "matches" || (sec === "profil") === (section === "profil"));
    return (
          <nav className="tpo-bottomnav" aria-label={tr("Navigation principale", "Main navigation")}>
            {items.map(([s, label, icon, sec]) => {
              const on = isActive(s, sec);
              return (
                <button key={label} onClick={() => go(s, sec)} aria-current={on ? "page" : undefined}
                        style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 3, padding: "8px 0 6px", background: "none", border: "none", cursor: "pointer", color: on ? T.navy : T.faint, fontSize: 11, fontWeight: on ? 600 : 400, position: "relative" }}>
                  {on && <span style={{ position: "absolute", top: 0, width: 24, height: 2, borderRadius: 2, background: T.accent }} />}
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={NAV_ICONS[icon]} /></svg>
                  {label}
                </button>
              );
            })}
          </nav>
        );
}

const inputStyle = {
    width: "100%", height: 52, padding: "0 16px",
    border: "1px solid transparent", borderRadius: T.radius,
    background: T.bgSoft, color: T.text, fontSize: 17,
    fontFamily: "inherit", outline: "none", transition: "border-color 0.15s",
    boxSizing: "border-box",
};

function norm(s) {
    return s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
}

function getResults(q) {
    if (!q || q.length < 2) return [];
    const n = norm(q);
    return DESTINATIONS.filter(d =>
          norm(d.country).includes(n) || norm(d.city).includes(n) || norm(d.school).includes(n)
          || norm(countryEn(d.country)).includes(n) || norm(cityEn(d.city)).includes(n)
                                 ).slice(0, 7);
}

function ProgressBar({ step, total }) {
    return (
          <div style={{ display: "flex", gap: 6, marginBottom: 36 }} role="progressbar" aria-valuemin={1} aria-valuemax={total} aria-valuenow={step}>
            {Array.from({ length: total }).map((_, i) => (
                    <div key={i} style={{ flex: 1, height: 6, borderRadius: 99, background: i < step ? T.accent : T.border, transition: "background 0.3s" }} />
                  ))}
          </div>
        );
}

function EmailInput({ value, onChange, onEnter }) {
    const showPill = value.length > 0 && !value.includes("@");
    const ref = useRef(null);
    function complete() { if (value.length > 0 && !value.includes("@")) onChange(value + DOMAIN); }
    function handleKey(e) {
          if ((e.key === "Tab" || e.key === "ArrowRight") && showPill) { e.preventDefault(); complete(); }
          if (e.key === "Enter") { complete(); if (onEnter) setTimeout(onEnter, 50); }
    }
    return (
          <div style={{ position: "relative" }}>
                  <input type="text" placeholder="prenom.nom@edu.em-lyon.com" value={value}
                            onChange={e => onChange(e.target.value)} onKeyDown={handleKey} onBlur={complete}
                            autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck="false"
                            pattern=".*"
                            style={{ ...inputStyle, paddingRight: showPill ? 200 : 14 }} ref={ref} />
            {showPill && (
                    <div onMouseDown={e => { e.preventDefault(); complete(); ref.current?.focus(); }}
                                style={{ position: "absolute", right: 10, top: "50%", transform: "translateY(-50%)", background: "#f0f0ed", color: T.muted, fontSize: 12, padding: "3px 8px", borderRadius: 6, cursor: "pointer", userSelect: "none", whiteSpace: "nowrap", maxWidth: 180, overflow: "hidden", textOverflow: "ellipsis" }}>
                      {value + DOMAIN}
                    </div>
                  )}
          </div>
        );
}

// Villes proposées pour un stage : celles des partenaires, celles de la carte et quelques grandes villes
const MORE_CITIES = [["Paris", "France"], ["Lyon", "France"], ["Londres", "Royaume-Uni"], ["Genève", "Suisse"], ["Zurich", "Suisse"], ["Bruxelles", "Belgique"], ["Luxembourg", "Luxembourg"], ["Amsterdam", "Pays-Bas"], ["Berlin", "Allemagne"], ["Madrid", "Espagne"], ["Lisbonne", "Portugal"], ["Dublin", "Irlande"], ["New York", "États-Unis"], ["San Francisco", "États-Unis"], ["Montréal", "Canada"], ["Dubaï", "Émirats arabes unis"], ["Dakar", "Sénégal"], ["Casablanca", "Maroc"], ["Abidjan", "Côte d'Ivoire"], ["Tokyo", "Japon"], ["Sydney", "Australie"]].map(([city, country]) => ({ city, country }));
function getCityResults(q, mapCities) {
    const typed = q.trim();
    if (typed.length < 2) return [];
    const n = norm(typed), seen = new Set(), list = [];
    for (const { city, country } of [...(mapCities || []), ...DESTINATIONS, ...MORE_CITIES]) {
          const k = norm(`${city}|${country}`);
          if (seen.has(k) || ![city, cityEn(city), country, countryEn(country)].some(v => norm(v || "").includes(n))) continue;
          seen.add(k); list.push({ city, country });
    }
    const starts = d => (norm(d.city).startsWith(n) || norm(cityEn(d.city)).startsWith(n) ? 0 : 1);
    const top = list.sort((a, b) => starts(a) - starts(b)).slice(0, 6);
    // Ville absente de la liste : on peut quand même la choisir
    if (!top.some(d => norm(d.city) === n || norm(cityEn(d.city)) === n)) top.push({ city: typed[0].toUpperCase() + typed.slice(1), country: "", free: true });
    return top;
}

// cities : null = recherche d'une université partenaire ; liste (carte) = recherche d'une ville, pour un stage
function DestSearch({ value, onChange, onSelect, cityMode = false, cities = null }) {
    const [open, setOpen] = useState(false);
    const [hi, setHi] = useState(0);
    const results = cityMode ? getCityResults(value, cities) : getResults(value);
    const ref = useRef(null);
    const picked = useRef(false);   // après un choix, la liste ne se rouvre pas
    useEffect(() => { setHi(0); setOpen(!picked.current && results.length > 0 && value.length >= 2); picked.current = false; }, [value]);
    const choose = d => { picked.current = true; onSelect(d); setOpen(false); };
    useEffect(() => {
          const fn = e => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
          document.addEventListener("mousedown", fn);
          return () => document.removeEventListener("mousedown", fn);
    }, []);
    function handleKey(e) {
          if (!open) return;
          if (e.key === "ArrowDown") { e.preventDefault(); setHi(h => Math.min(h + 1, results.length - 1)); }
          if (e.key === "ArrowUp") { e.preventDefault(); setHi(h => Math.max(h - 1, 0)); }
          if (e.key === "Enter" && results[hi]) { e.preventDefault(); choose(results[hi]); }
          if (e.key === "Escape") setOpen(false);
    }
    return (
          <div ref={ref} style={{ position: "relative" }}>
                  <input type="text" placeholder={cityMode ? tr("Londres, Dubaï, Shanghai…", "London, Dubai, Shanghai…") : tr("Milan, Corée du Sud, Bocconi…", "Milan, South Korea, Bocconi…")} value={value}
                            onChange={e => onChange(e.target.value)} onKeyDown={handleKey}
                            onFocus={() => results.length > 0 && value.length >= 2 && setOpen(true)}
                            autoComplete="off" style={inputStyle} />
            {open && (
                    <div style={{ position: "absolute", top: "calc(100% + 6px)", left: 0, right: 0, background: T.bgCard, border: "1px solid rgba(0,0,0,0.05)", boxShadow: "0 1px 2px rgba(0,0,0,0.04), 0 12px 32px rgba(0,0,0,0.06)", borderRadius: T.radiusLg, zIndex: 9999, overflow: "hidden", boxShadow: T.shadowMd }}>
                      {results.map((d, i) => (
                                  <div key={i} onMouseDown={() => choose(d)} onMouseEnter={() => setHi(i)}
                                                  style={{ padding: "11px 14px", background: i === hi ? T.bgHover : "transparent", cursor: "pointer", borderBottom: i < results.length - 1 ? `1px solid ${T.border}` : "none" }}>
                                                  <span style={{ fontSize: 14, fontWeight: 500, color: T.text }}>{cityMode ? cityName(d.city) : d.school}</span>
                                                  <span style={{ fontSize: 12, color: T.muted, marginLeft: 8 }}>{!cityMode ? placeLabel(d) : d.free ? tr("Choisir cette ville", "Use this city") : countryName(d.country)}</span>
                                  </div>
                                ))}
                    </div>
                  )}
          </div>
        );
}

function SemBadge({ semester, light = false }) {
    return <span style={{ fontSize: 13, color: light ? "rgba(255,255,255,0.75)" : T.muted }}>{SEMESTER_LABELS[semester] || semester}</span>;
}

// Choix du semestre : trois options simples
const SEMESTER_OPTIONS = [
    { val: "fall", label: "Fall", get sub() { return tr("Sept – Déc", "Sept – Dec"); } },
    { val: "spring", label: "Spring", get sub() { return tr("Janv – Juin", "Jan – June"); } },
    { val: "double", get label() { return tr("Double diplôme", "Double degree"); }, get sub() { return tr("Année complète", "Full year"); } },
];

function SemCard({ label, sub, active, onClick }) {
    return (
          <button onClick={onClick} aria-pressed={active}
                  style={{ padding: "14px 16px", textAlign: "left", background: active ? T.accentSoft : T.bgSoft, border: `1.5px solid ${active ? T.accent : "transparent"}`, borderRadius: 16, cursor: "pointer", transition: "border-color 0.15s, background 0.15s" }}>
            <span style={{ display: "block", fontSize: 15, fontWeight: 600, color: active ? T.accent : T.text }}>{label}</span>
            <span style={{ display: "block", fontSize: 13, color: T.muted, marginTop: 2 }}>{sub}</span>
          </button>
        );
}

// ── Type de départ : échange, freemover ou stage ──
const TRIP_OPTIONS = [
    { val: "exchange", get label() { return tr("Échange", "Exchange"); }, get sub() { return tr("Université partenaire", "Partner university"); } },
    { val: "internship", get label() { return tr("Stage", "Internship"); }, get sub() { return tr("En entreprise", "At a company"); } },
    { val: "freemover", label: "Freemover", get sub() { return tr("Université hors accords", "Non-partner university"); } },
];
const TRIP_LABELS = { get exchange() { return tr("Échange", "Exchange"); }, freemover: "Freemover", get internship() { return tr("Stage", "Internship"); } };
const COUNTRIES = [...new Set(DESTINATIONS.map(d => d.country))].sort((a, b) => a.localeCompare(b, "fr"));
// Destination affichée dans la langue choisie
const placeLabel = d => `${cityName(d.city)} · ${countryName(d.country)}`;

// Semestre : « Double diplôme » n'a de sens que pour un échange
function semesterOptions(tripType) {
    // Stage : les mois d'abord, pas « Fall / Spring »
    if (tripType === "internship") return [["fall", tr("1er semestre", "1st semester")], ["spring", tr("2e semestre", "2nd semester")], ["double", tr("Sept – Juin", "Sept – June")]]
          .map(([val, sub]) => ({ val, label: periodLabel(val, "internship"), sub }));
    return tripType === "exchange" ? SEMESTER_OPTIONS
          : SEMESTER_OPTIONS.map(o => (o.val === "double" ? { val: "double", label: tr("Année complète", "Full year"), sub: tr("Sept – Juin", "Sept – June") } : { val: o.val, label: o.label, sub: o.sub }));
}
function semLabel(semester, tripType) {
    return periodLabel(semester, tripType) || semester;
}

const listedSchool = school => DESTINATIONS.find(d => norm(d.school) === norm((school || "").trim())) || null;
// Champs libres (entreprise, université hors liste) plutôt que la liste des partenaires
const isFreeEntry = f => f.tripType !== "exchange" || !!f.manualSchool;
// Destination choisie dans le formulaire (ou null si incomplète)
function pickedDestination(f) {
    if (f.tripType === "exchange" && !f.manualSchool) return f.destination;
    const school = f.orgName.trim(), city = toFrCity(f.city.trim()), country = toFrCountry(f.country.trim());
    if (!school || !city || !country) return null;
    if (f.tripType !== "exchange") return { school, city, country };
    // École saisie à la main : si elle est en fait dans la liste, on prend celle de la liste (mêmes matchs)
    return listedSchool(school) || { school, city, country, manual: true };
}
// État de départ du sélecteur, à partir d'un profil existant (ou vide)
function pickerState(me) {
    const t = me?.tripType || "exchange", d = me?.destination;
    const manualSchool = t === "exchange" && !!d && !listedSchool(d.school);
    const free = t !== "exchange" || manualSchool;
    return {
          tripType: t, manualSchool,
          destQuery: !free && d ? `${d.school} – ${cityName(d.city)}` : "", destination: !free ? d || null : null,
          orgName: free ? d?.school || "" : "", city: free ? d?.city || "" : "", country: free ? d?.country || "" : "",
    };
}

function DestinationPicker({ value: f, onChange, onExchangePicked, onPlaceChange }) {
    const label = { display: "block", fontSize: 14, fontWeight: 500, color: T.text, margin: "0 0 8px" };
    // Échange : école absente de la liste, à saisir à la main (on reprend ce qui a été tapé dans la recherche)
    const manualBox = f.tripType === "exchange" && (
          <label style={{ display: "flex", alignItems: "center", gap: 10, margin: "10px 0 0", fontSize: 14, color: T.text, cursor: "pointer" }}>
            <input type="checkbox" checked={!!f.manualSchool} style={{ width: 18, height: 18, flexShrink: 0, cursor: "pointer", accentColor: T.navy }}
                   onChange={e => onChange(e.target.checked ? { manualSchool: true, orgName: f.orgName || (f.destination ? "" : f.destQuery.trim()), destQuery: "", destination: null } : { manualSchool: false })} />
            {tr("Mon école n'est pas dans la liste", "My school isn't on the list")}
          </label>
    );
    return (
          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))", gap: 8 }}>
              {TRIP_OPTIONS.map(o => <SemCard key={o.val} {...o} active={f.tripType === o.val} onClick={() => onChange({ tripType: o.val })} />)}
            </div>
            {!isFreeEntry(f) ? (
              <div>
                <label style={label}>{tr("Université partenaire", "Partner university")}</label>
                <DestSearch value={f.destQuery} onChange={v => onChange({ destQuery: v, destination: null })}
                            onSelect={d => { onChange({ destQuery: `${d.school} – ${cityName(d.city)}`, destination: d }); onExchangePicked?.(d); }} />
                {manualBox}
              </div>
            ) : (
              <>
                <div>
                  <label style={label}>{f.tripType === "internship" ? tr("Entreprise", "Company") : tr("Université", "University")}</label>
                  <input value={f.orgName} onChange={e => onChange({ orgName: e.target.value })} style={inputStyle}
                         placeholder={f.tripType === "internship" ? tr("Nom de l'entreprise", "Company name") : tr("Nom de l'université", "University name")} />
                  {manualBox}
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                  <div>
                    <label style={label}>{tr("Ville", "City")}</label>
                    <input value={f.city} onChange={e => onChange({ city: e.target.value })} onBlur={() => onPlaceChange?.(f)} style={inputStyle} placeholder={tr("Ex : Dubaï", "E.g. Dubai")} />
                  </div>
                  <div>
                    <label style={label}>{tr("Pays", "Country")}</label>
                    <input value={f.country} list="tpo-countries" onChange={e => onChange({ country: e.target.value })} onBlur={() => onPlaceChange?.(f)} style={inputStyle} placeholder={tr("Ex : Émirats arabes unis", "E.g. United Arab Emirates")} />
                    <datalist id="tpo-countries">{COUNTRIES.map(c => <option key={c} value={countryName(c)} />)}</datalist>
                  </div>
                </div>
                <p style={{ margin: "-8px 0 0", fontSize: 13, color: T.faint }}>
                  {tr("Tes matchs : les étudiants emlyon dans la même ville que toi", "Your matches: emlyon students in the same city as you")}{f.tripType !== "internship" ? tr(" ou dans la même université", " or at the same university") : ""}.
                </p>
              </>
            )}
          </div>
        );
}

const lookingOptions = () => [["coloc", tr("Une coloc", "A flatshare")], ["amis", tr("Des amis", "Friends")], ["conseils", tr("Des conseils", "Advice")], ["activites", tr("Des activités", "Activities")]];
const LOOKING_LABELS = { get coloc() { return tr("Coloc", "Flatshare"); }, get amis() { return tr("Amis", "Friends"); }, get conseils() { return tr("Conseils", "Advice"); }, get activites() { return tr("Activités", "Activities"); } };

// Un match : une ligne simple (initiales, nom, infos, bouton de contact)
function StudentCard({ student, isNew = false }) {
    const initials = (student.firstName[0] + student.lastName[0]).toUpperCase();
    const t = student.tripType || "exchange";
    // Pour un stage ou un freemover, on précise le type et l'organisation (les matchs peuvent venir d'une autre école de la ville)
    const where = t === "exchange" ? student.destination.school : `${TRIP_LABELS[t]} · ${student.destination.school}`;
    const details = [where, semLabel(student.semester, t), student.academicYear > CURRENT_YEAR && yearLabel(student.academicYear), ...(student.alumni ? [] : (student.lookingFor || []).map(lf => LOOKING_LABELS[lf] || lf))].filter(Boolean).join(" · ");
    const contact = student.whatsapp
          ? { href: `https://wa.me/${student.whatsapp.replace(/\D/g, "")}?text=${encodeURIComponent(student.alumni
              ? tr(`Salut ${student.firstName} ! Je t'ai trouvé sur Tu pars où ?. Je pars à ${student.destination.city} et j'aurais quelques questions, tu aurais 5 minutes ?`, `Hi ${student.firstName}! I found you on Tu pars où ?. I'm going to ${cityEn(student.destination.city)} and have a few questions, do you have 5 minutes?`)
              : tr(`Salut ${student.firstName} ! Je t'ai trouvé sur Tu pars où ?, je pars aussi à ${student.destination.city}.`, `Hi ${student.firstName}! I found you on Tu pars où ?, I'm also going to ${cityEn(student.destination.city)}.`))}`, label: "WhatsApp", ext: true }
          : student.email ? { href: `mailto:${student.email}?subject=${encodeURIComponent("Tu pars où ? — " + student.destination.school)}`, label: "Email" } : null;
    return (
          <div style={{ display: "flex", alignItems: "center", gap: 14, padding: "16px 0", borderBottom: `1px solid ${T.border}` }}>
            <Avatar name={`${student.firstName} ${student.lastName}`} photo={student.photo} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <p style={{ margin: 0, fontWeight: 500, fontSize: 15, color: T.text }}>
                {student.firstName} {student.lastName}
                {isNew && <span style={{ marginLeft: 8, fontSize: 12, fontWeight: 500, color: T.accent }}>{tr("Nouveau", "New")}</span>}
                {student.alumni && <span style={{ marginLeft: 8, fontSize: 12, fontWeight: 500, color: T.muted, background: T.bgHover, padding: "2px 8px", borderRadius: 99 }}>{tr("Ancien", "Alumni")} · {yearLabel(student.academicYear)}</span>}
              </p>
              <p style={{ margin: "2px 0 0", fontSize: 13, color: T.muted, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{details}</p>
            </div>
            <LinkedinButton url={student.linkedin} />
            {contact && (
              <a href={contact.href} {...(contact.ext ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                 style={contact.ext
                   ? { ...waButton, flexShrink: 0, padding: "8px 14px", borderRadius: T.radius, fontSize: 14 }
                   : { flexShrink: 0, padding: "8px 14px", border: `1px solid ${T.borderStrong}`, borderRadius: T.radius, fontSize: 14, fontWeight: 500, color: T.text, textDecoration: "none", background: T.bgCard }}>
                {contact.ext && <WhatsAppIcon size={16} />}{contact.label}
              </a>
            )}
          </div>
        );
}

// Ajout ou modification du second départ (ex. un échange puis un stage)
function SecondTripForm({ trip, defaultType = "internship", onSave, onCancel, onRemove }) {
    const [f, setF] = useState(() => ({ semester: trip?.semester || "spring", ...pickerState(trip || { tripType: defaultType }) }));
    const [saving, setSaving] = useState(false);
    const [err, setErr] = useState("");
    const set = patch => setF(x => ({ ...x, ...patch, ...(patch.tripType && patch.tripType !== x.tripType && x.semester === "double" ? { semester: "spring" } : {}) }));
    const label = { display: "block", fontSize: 14, fontWeight: 500, color: T.text, margin: "0 0 8px" };
    async function save() {
          setErr("");
          const destination = pickedDestination(f);
          if (!destination) return setErr(!isFreeEntry(f) ? tr("Choisis ta destination dans la liste.", "Pick your destination from the list.") : tr("Indique l'université ou l'entreprise, la ville et le pays.", "Enter the university or company, the city and the country."));
          setSaving(true);
          try { await onSave({ tripType: f.tripType, semester: f.semester, destination }); }
          catch (e) { setErr(e.message || tr("Impossible d'enregistrer. Réessaie.", "Couldn't save. Try again.")); setSaving(false); }
    }
    return (
          <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
            <div>
              <label style={label}>{tr("Ce départ, c'est…", "This trip is…")}</label>
              <DestinationPicker value={f} onChange={set} />
            </div>
            <div>
              <label style={label}>{f.tripType === "internship" ? tr("Période", "Period") : tr("Semestre", "Semester")}</label>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))", gap: 8 }}>
                {semesterOptions(f.tripType).map(o => <SemCard key={o.val} {...o} active={f.semester === o.val} onClick={() => set({ semester: o.val })} />)}
              </div>
            </div>
            {err && <p style={{ margin: 0, fontSize: 14, color: T.red }}>{err}</p>}
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
              <button onClick={save} disabled={saving} style={{ ...btnPrimary(!saving), width: "auto", padding: "12px 24px" }}>{saving ? tr("Enregistrement…", "Saving…") : trip ? tr("Enregistrer", "Save") : tr("Ajouter ce départ", "Add this trip")}</button>
              <button onClick={onCancel} disabled={saving} style={{ ...btnSecondary, width: "auto", padding: "12px 24px" }}>{tr("Annuler", "Cancel")}</button>
              {trip && onRemove && (
                <button onClick={async () => { setSaving(true); try { await onRemove(); } catch (e) { setErr(e.message); setSaving(false); } }} disabled={saving}
                        style={{ background: "none", border: "none", padding: 0, marginLeft: "auto", fontSize: 14, color: T.muted, cursor: "pointer" }}>{tr("Supprimer ce départ", "Remove this trip")}</button>
              )}
            </div>
          </div>
        );
}

// Formulaire de modification du profil (affiché dans « Mon espace »)
function ProfileForm({ me, onSave, onCancel }) {
    const d = me.destination;
    const [f, setF] = useState({
          firstName: me.firstName, lastName: me.lastName, whatsapp: me.whatsapp || "", linkedin: me.linkedin || "",
          semester: me.semester || "fall", lookingFor: me.lookingFor || [],
          ...pickerState(me),
    });
    const [saving, setSaving] = useState(false);
    const [err, setErr] = useState("");
    const set = patch => setF(x => ({ ...x, ...patch }));
    const label = { display: "block", fontSize: 14, fontWeight: 500, color: T.text, margin: "0 0 8px" };

    async function save() {
          setErr("");
          if (!f.firstName.trim() || !f.lastName.trim()) return setErr(tr("Entre ton prénom et ton nom.", "Enter your first and last name."));
          if (!f.whatsapp.trim()) return setErr(tr("Entre ton numéro WhatsApp.", "Enter your WhatsApp number."));
          if (!pickedDestination(f)) return setErr(!isFreeEntry(f) ? tr("Choisis ta destination dans la liste.", "Pick your destination from the list.") : tr("Indique l'université ou l'entreprise, la ville et le pays.", "Enter the university or company, the city and the country."));
          setSaving(true);
          try { await onSave(f); }
          catch (e) { setErr(e.message || tr("Impossible d'enregistrer. Réessaie.", "Couldn't save. Try again.")); setSaving(false); }
    }

    return (
          <div style={{ display: "flex", flexDirection: "column", gap: 24, paddingTop: 8 }}>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <div><label style={label}>{tr("Prénom", "First name")}</label><input value={f.firstName} onChange={e => set({ firstName: e.target.value })} style={inputStyle} /></div>
              <div><label style={label}>{tr("Nom", "Last name")}</label><input value={f.lastName} onChange={e => set({ lastName: e.target.value })} style={inputStyle} /></div>
            </div>
            <div>
              <label style={label}>Email</label>
              <p style={{ margin: 0, fontSize: 15, color: T.muted }}>{me.email} <span style={{ color: T.faint, fontSize: 13 }}>· {tr("ne peut pas être modifié", "can't be changed")}</span></p>
            </div>
            <div>
              <label style={label}>WhatsApp</label>
              <input value={f.whatsapp} inputMode="tel" placeholder="+33 6 12 34 56 78" onChange={e => set({ whatsapp: e.target.value })} style={inputStyle} />
              <p style={{ margin: "6px 0 0", fontSize: 13, color: T.faint }}>{tr("Avec l'indicatif si ton numéro n'est pas français.", "Include the country code if your number isn't French.")}</p>
            </div>
            <div>
              <label style={label}>LinkedIn <span style={{ fontWeight: 400, color: T.faint }}>{tr("(facultatif)", "(optional)")}</span></label>
              <input value={f.linkedin} placeholder="linkedin.com/in/ton-profil" inputMode="url" autoCapitalize="none" onChange={e => set({ linkedin: e.target.value })} style={inputStyle} />
            </div>
            <div>
              <label style={label}>{tr("Destination", "Destination")}</label>
              <DestinationPicker value={f} onChange={patch => set({ ...patch, ...(patch.tripType && patch.tripType !== f.tripType && f.semester === "double" ? { semester: "fall" } : {}) })} />
              {pickedDestination(f) && (pickedDestination(f).school !== d.school || pickedDestination(f).city !== d.city) && (
                <p style={{ margin: "6px 0 0", fontSize: 13, color: T.muted }}>{tr("Tes matchs seront mis à jour pour cette nouvelle destination.", "Your matches will be updated for this new destination.")}</p>
              )}
            </div>
            <div>
              <label style={label}>{f.tripType === "internship" ? tr("Période", "Period") : tr("Semestre", "Semester")}</label>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))", gap: 8 }}>
                {semesterOptions(f.tripType).map(o => <SemCard key={o.val} {...o} active={f.semester === o.val} onClick={() => set({ semester: o.val })} />)}
              </div>
            </div>
            <div>
              <label style={label}>{tr("Je cherche", "I'm looking for")} <span style={{ fontWeight: 400, color: T.faint }}>{tr("(facultatif)", "(optional)")}</span></label>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {lookingOptions().map(([val, text]) => {
                  const on = f.lookingFor.includes(val);
                  return (
                    <button key={val} aria-pressed={on} onClick={() => set({ lookingFor: on ? f.lookingFor.filter(x => x !== val) : [...f.lookingFor, val] })}
                            style={{ padding: "9px 16px", fontSize: 15, borderRadius: 99, background: on ? T.accent : T.bgSoft, color: on ? "#fff" : T.text, border: "none", cursor: "pointer" }}>
                      {text}
                    </button>
                  );
                })}
              </div>
            </div>
            {err && <p style={{ margin: 0, fontSize: 14, color: T.red }}>{err}</p>}
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <button onClick={save} disabled={saving} style={{ ...btnPrimary(!saving), width: "auto", padding: "12px 24px" }}>{saving ? tr("Enregistrement…", "Saving…") : tr("Enregistrer", "Save")}</button>
              <button onClick={onCancel} disabled={saving} style={{ ...btnSecondary, width: "auto", padding: "12px 24px" }}>{tr("Annuler", "Cancel")}</button>
            </div>
          </div>
        );
}

// Politique de confidentialité, version anglaise
const PRIVACY_EN = [
    { title: "Who are we?", content: "Tu pars où ? is an app built by emlyon students for emlyon students going on an academic exchange or an internship. This project is not officially affiliated with emlyon business school." },
    { title: "What data do we collect?", content: "When you sign up, we collect: your first and last name, your @edu.em-lyon.com email address, the type of trip (exchange, freemover or internship), your destination (university or company, city, country), your semester or period, what you're looking for (flatshare, friends…) and your WhatsApp number. For an internship, a freemover or a school added by hand, we also store the approximate coordinates of the city, to place it on the map." },
    { title: "Why do we collect this data?", content: "For two reasons. First, to connect you with the other emlyon students going to the same place as you. Second, to help you settle in your city: our team draws on the experience of former students who went to the same places to find the best tips for each city (housing, transport, paperwork, daily life). Your destination, semester, what you're looking for and your contact details may be used to recommend these tips to you." },
    { title: "Who can see my data?", content: "Your matches see your name, destination, semester, what you're looking for and your WhatsApp number. Your matches are the registered emlyon students going to the same university (or company) as you, and those in the same city when one of you is on an internship, a freemover or at a school added by hand. All logged-in emlyon students can see on the map and in the directory your first name, the initial of your last name, your school or company and your semester (see below). Other registered students can ask to connect with you from the directory: your WhatsApp is only shown to them if you accept. The project team has access to send you recommendations suited to your destination. Your email is never shown to other students. Your data is never sold or passed on to third parties." },
    { title: "The student map", content: "The map shows where students are going. Visitors who aren't logged in only see the number of students per city. Logged-in emlyon students (address verified by a code sent by email) can click on a city to see who's going there: first name, initial of the last name, university or company, type of trip and semester. Your full last name only appears if you tick \u201cShow my full last name\u201d in your space. Your email and WhatsApp number never appear there. You're visible by default, and you can remove yourself from the map or go back to the initial at any time in your space (\u201cMy profile\u201d section)." },
    { title: "Stop receiving tips", content: "You can ask at any time to stop receiving recommendations by writing to monzatpaul@gmail.com. You stay registered and keep access to your matches." },
    { title: "How long do we keep your data?", content: "Your data is kept until the end of the academic year of your stay, or until you ask for it to be deleted. If you stay as an alumnus (\u201cStay as alumni after my stay\u201d box, ticked by default at sign-up and which you can untick at any time), your name, destination, year of your stay and WhatsApp number remain visible to students going to the same destination, until you untick the box or delete your account." },
    { title: "Your rights (GDPR)", content: "You have the right to access your data, correct it, object to its use for recommendations, remove yourself from the map and delete it at any time, via \u201cDelete my registration\u201d in your space. For any question, contact monzatpaul@gmail.com." },
    { title: "Security", content: "Data is stored on Supabase, a secure infrastructure hosted in Europe. Your WhatsApp number is only visible to your matches, the students whose connection request you accepted, and the project team. To place the city of an internship, a freemover or a school added by hand on the map, only the city and country names are sent to the OpenStreetMap mapping service, with no information about you." },
];

export default function App() {
    // Changement de langue : on réaffiche tout le site
    const [, setLangTick] = useState(0);
    useEffect(() => onLangChange(() => setLangTick(n => n + 1)), []);
    const [screen, setScreen] = useState(() => (typeof window !== "undefined" && new URLSearchParams(window.location.search).has("carte") ? "map" : "home"));
    const [regStep, setRegStep] = useState(1);
    const [form, setForm] = useState({ firstName: "", lastName: "", email: "", ...pickerState(null), semester: "fall", lookingFor: [], countryCode: "+33", whatsappNumber: "", consent: false, past: false, nextYear: false, academicYear: CURRENT_YEAR - 1, alumniOk: true });
    const [verifCode, setVerifCode] = useState("");
    const [verifError, setVerifError] = useState("");
    const [lookupEmail, setLookupEmail] = useState("");
    const [lookupCodeSent, setLookupCodeSent] = useState(false);
    const [lookupCode, setLookupCode] = useState("");
    const [token, setToken] = useState(null);
    const [registered, setRegistered] = useState(null);
    const [matches, setMatches] = useState([]);
    const [secondMatches, setSecondMatches] = useState([]);
    const [alumni, setAlumni] = useState({ main: [], second: [] });   // anciens de mes destinations
    const [stats, setStats] = useState(null); // null tant que les chiffres chargent
    const [destPreview, setDestPreview] = useState({ count: 0, initials: [] });
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [mapCities, setMapCities] = useState(null);       // villes de la carte (globe de l'accueil, accroche)
    const [homeQuery, setHomeQuery] = useState("");
    const [homeTrip, setHomeTrip] = useState("exchange");   // « En échange » ou « En stage » sur l'accueil
    const [homePick, setHomePick] = useState(null);         // destination tapée sur l'accueil + aperçu
    const [dashSection, setDashSection] = useState(null);   // section de « Mon espace » à afficher

  useEffect(() => {
        // Reconnexion automatique : jeton gardé sur l'appareil, ou à défaut cookie de session du serveur.
        // Le site s'ouvre toujours sur la page d'accueil ; « Mon espace » reste à un clic.
        const saved = loadToken();
        getMatches(saved).then(result => {
                const t = result.token || saved;
                setToken(t); saveToken(t);
                setRegistered(result.student); setMatches(result.matches || []); setSecondMatches(result.secondMatches || []); setAlumni({ main: result.alumni || [], second: result.secondAlumni || [] });
        }).catch(e => {
                // On n'oublie la connexion que si le serveur la refuse vraiment (pas sur une panne passagère)
                if (e.status === 401 || e.status === 404) saveToken(null);
        });
  }, []);

  // Retour de la connexion LinkedIn (?linkedin=ok|erreur…) : on ouvre Mon espace et on nettoie l'adresse
  const [linkedinNotice] = useState(() => (typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("linkedin") : null));
  useEffect(() => {
        if (!linkedinNotice) return;
        window.history.replaceState(null, "", window.location.pathname);
        setScreen("matches");
        const msg = { ok: tr("Ta photo LinkedIn est ajoutée.", "Your LinkedIn photo has been added."), sansphoto: tr("LinkedIn est connecté, mais ton profil n'a pas de photo.", "LinkedIn is connected, but your profile has no photo."), annule: tr("Connexion LinkedIn annulée.", "LinkedIn connection cancelled."), connexion: tr("Connecte-toi d'abord au site, puis réessaie.", "Log in to the site first, then try again.") }[linkedinNotice] || tr("La connexion LinkedIn n'a pas marché. Réessaie.", "The LinkedIn connection didn't work. Try again.");
        setTimeout(() => alert(msg), 600);
  }, []);

  useEffect(() => {
        fetch("/api/map").then(r => (r.ok ? r.json() : Promise.reject())).then(d => setMapCities(d.cities || [])).catch(() => setMapCities([]));
  }, []);

  useEffect(() => {
        getStats().then(setStats).catch(() => setStats({ total: "—", countries: "—" }));
  }, []);

  function step1Valid() { return form.firstName.trim() && form.lastName.trim() && form.email.endsWith(DOMAIN) && form.consent; }
    function step2Valid() { return !!pickedDestination(form); }

  async function sendVerifCode() {
        setLoading(true); setVerifError("");
        try {
                const res = await fetch("/api/send-code", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: form.email }) });
                const data = await res.json();
                if (!res.ok) { setVerifError(data.error); setLoading(false); return; }
                setRegStep(2);
        } catch { setVerifError(tr("Erreur réseau. Réessaie.", "Network error. Try again.")); }
        setLoading(false);
  }

  async function verifyCode() {
        setLoading(true); setVerifError("");
        try {
                const res = await fetch("/api/verify-code", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: form.email, code: verifCode, purpose: "register" }) });
                const data = await res.json();
                if (!res.ok) { setVerifError(data.error); setLoading(false); return; }
                setToken(data.token); saveToken(data.token);
                // Déjà inscrit ? Le code prouve que l'adresse lui appartient : on le connecte
                // directement à son espace au lieu de lui refaire remplir l'inscription.
                if (await openExistingAccount(data.token)) { setLoading(false); return; }
                setRegStep(3);
        } catch { setVerifError(tr("Erreur réseau. Réessaie.", "Network error. Try again.")); }
        setLoading(false);
  }

  // Charge le compte lié au jeton et ouvre « Mon espace ». Renvoie false s'il n'existe pas encore.
  async function openExistingAccount(t) {
        try {
                const result = await getMatches(t);
                setRegistered(result.student);
                setMatches(result.matches || []); setSecondMatches(result.secondMatches || []); setAlumni({ main: result.alumni || [], second: result.secondAlumni || [] });
                setRegStep(1); setVerifCode(""); setError(""); setVerifError("");
                setScreen("matches");
                window.scrollTo(0, 0);
                return true;
        } catch { return false; }
  }

  async function handleSubmit() {
        setError(""); setLoading(true);
        try {
                const result = await insertStudent(form, token);
                setRegistered(result.student);
                setMatches(result.matches || []); setSecondMatches(result.secondMatches || []); setAlumni({ main: result.alumni || [], second: result.secondAlumni || [] });
                if (result.matches && result.matches.length > 0) {
                          fetch("/api/notify", { method: "POST", headers: authHeaders(token), body: "{}" }).catch(() => {});
                }
                setScreen("matches");
        } catch (e) {
                // Filet de sécurité : si le compte existe déjà, on ouvre simplement son espace.
                if (token && await openExistingAccount(token)) { setLoading(false); return; }
                setError(e.message || tr("Une erreur est survenue.", "Something went wrong."));
        }
        setLoading(false);
  }

  // Retrouver ses matchs : on prouve qu'on possède l'adresse avec un code envoyé par email.
  async function sendLookupCode() {
        setError(""); setLoading(true);
        try {
                const res = await fetch("/api/send-code", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: lookupEmail.toLowerCase().trim() }) });
                const data = await res.json();
                if (!res.ok) throw new Error(data.error);
                setLookupCodeSent(true);
        } catch (e) { setError(e.message || tr("Erreur réseau. Réessaie.", "Network error. Try again.")); }
        setLoading(false);
  }

  async function handleLookup() {
        setError(""); setLoading(true);
        try {
                const vr = await fetch("/api/verify-code", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: lookupEmail.toLowerCase().trim(), code: lookupCode }) });
                const vdata = await vr.json();
                if (!vr.ok) throw new Error(vdata.error);
                setToken(vdata.token); saveToken(vdata.token);
                const result = await getMatches(vdata.token);
                setRegistered(result.student);
                setMatches(result.matches || []); setSecondMatches(result.secondMatches || []); setAlumni({ main: result.alumni || [], second: result.secondAlumni || [] });
                setScreen("matches");
        } catch (e) {
                setError(e.message || tr("Une erreur est survenue.", "Something went wrong."));
        }
        setLoading(false);
  }

  // Navigation entre les écrans (en-tête, pied de page, boutons)
  function go(s, section = null) {
        if (s === "register") setRegStep(1);
        setDashSection(s === "matches" && section ? { id: section, n: Date.now() } : null);
        if (s === "matches" && !registered) s = "lookup";
        if (s === "lookup" && registered) s = "matches";
        setError(""); setVerifError("");
        setScreen(s);
        window.scrollTo(0, 0);
  }

  // Réglages de la carte (apparaître / nom complet), utilisés dans Mon espace et sur la page Carte
  async function saveMapSettings({ show, fullName, alumniOk }) {
        const res = await fetch("/api/map-visibility", { method: "POST", headers: authHeaders(token), body: JSON.stringify({ show, fullName, alumniOk }) });
        if (!res.ok) {
                const data = await res.json().catch(() => ({}));
                throw new Error(`${data.error || tr("Impossible d'enregistrer ton choix. Réessaie.", "Couldn't save your choice. Try again.")}${data.code ? ` (code ${data.code})` : ` (${tr("erreur", "error")} ${res.status})`}`);
        }
        setRegistered(r => ({ ...r, ...(show !== undefined && { showOnMap: show }), ...(fullName !== undefined && { showFullName: fullName }), ...(alumniOk !== undefined && { alumniOk }) }));
  }

  // Chaque écran, puis la barre d'onglets du téléphone
  // Connecté : l'accueil, c'est directement son espace (une seule page à comprendre)
  const view = ((screen) => {
  // Accroche de l'accueil : destination tapée ou ville touchée sur le globe
  function pickHome(d) {
        const city = (mapCities || []).find(c => c.city === d.city && c.country === d.country);
        const pick = { dest: d, cityCount: city?.count || 0, schoolCount: 0, initials: [] };
        setHomeQuery(d.school ? `${d.school} – ${cityName(d.city)}` : cityName(d.city));
        setHomePick(pick);
        if (d.school) getDestinationPreview(d.school).then(p => setHomePick(cur => (cur && cur.dest === d ? { ...cur, schoolCount: p.count || 0, initials: p.initials || [] } : cur))).catch(() => {});
  }
  // Inscription avec la destination déjà choisie sur l'accueil
  function startRegister(d) {
        if (homeTrip === "internship") {
              setForm(f => ({ ...f, ...pickerState(null), tripType: "internship", city: d ? cityName(d.city) : "", country: d?.country ? countryName(d.country) : "", semester: "spring" }));
              setDestPreview({ count: 0, initials: [] });
              if (d?.country) getCityPreview(d.city, d.country).then(setDestPreview).catch(() => {});
              return go("register");
        }
        if (d?.school) setForm(f => ({ ...f, ...pickerState(null), destQuery: `${d.school} – ${cityName(d.city)}`, destination: { school: d.school, city: d.city, country: d.country } }));
        go("register");
  }

  // ── HOME ──
  if (screen === "home" && registered) {
        // Accueil personnel : destination, matchs, préparation, globe centré sur sa ville
        const prog = departProgress(registered);
        const firstNames = matches.slice(0, 3).map(m => m.firstName).join(", ");
        const tile = { display: "block", width: "100%", textAlign: "left", padding: "18px 20px", background: T.bgCard, border: "1px solid rgba(0,0,0,0.05)", boxShadow: "0 1px 2px rgba(0,0,0,0.04), 0 12px 32px rgba(0,0,0,0.06)", borderRadius: T.radiusLg, cursor: "pointer" };
        return (
          <Page go={go} registered={registered} width={1080} center>
            <div className="tpo-hero">
              <div>
                <p style={{ fontSize: 14, color: T.muted, margin: "0 0 6px" }}>{tr("Bon retour", "Welcome back")}</p>
                <h1 style={{ fontFamily: T.serif, fontSize: "clamp(32px, 5vw, 46px)", fontWeight: 600, color: T.text, margin: "0 0 24px", lineHeight: 1.1, letterSpacing: "-0.8px" }}>
                  {tr("Bonjour", "Hi")} {registered.firstName}
                </h1>
                <DestinationBanner T={T} me={registered} compact />
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginTop: 12 }}>
                  <button onClick={() => go("matches", "matchs")} style={tile}>
                    <span style={{ display: "block", fontSize: 13, color: T.muted }}>{tr("Mes matchs", "My matches")}</span>
                    <span style={{ display: "block", fontSize: 28, fontWeight: 600, color: T.text, lineHeight: 1.2, margin: "4px 0" }}>{matches.length}</span>
                    <span style={{ display: "block", fontSize: 13, color: T.muted, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{matches.length ? firstNames : tr("Partage le lien aux autres étudiants", "Share the link with other students")}</span>
                  </button>
                  <button onClick={() => go("matches", "depart")} style={tile}>
                    <span style={{ display: "block", fontSize: 13, color: T.muted }}>{tr("Mon départ", "My departure")}</span>
                    <span style={{ display: "block", fontSize: 28, fontWeight: 600, color: T.text, lineHeight: 1.2, margin: "4px 0" }}>{prog.done}<span style={{ fontSize: 16, color: T.faint }}> / {prog.total}</span></span>
                    <span style={{ display: "block", height: 4, background: T.bgHover, borderRadius: 2, marginTop: 8 }}><span style={{ display: "block", height: 4, width: `${(prog.done / prog.total) * 100}%`, background: T.navy, borderRadius: 2 }} /></span>
                  </button>
                </div>
                <button onClick={() => go("matches")} style={{ ...btnPrimary(), width: "auto", padding: "14px 28px", marginTop: 24 }}>{tr("Aller à mon espace", "Go to my space")}</button>
              </div>
              <HomeGlobe T={T} cities={mapCities} myDest={registered.destination} onPick={() => go("map")} onOpenMap={() => go("map")} />
            </div>
          </Page>
        );
  }

  // Page d'accueil (inscription / connexion) ; « welcome » = clic sur le logo, même connecté
  if (screen === "home" || screen === "welcome") {
        const pick = homePick;
        const avatars = pick ? (pick.initials.length ? pick.initials : ["AM", "LB", "TR", "JC", "SD"]).slice(0, Math.min(5, Math.max(pick.cityCount, pick.initials.length))) : [];
        return (
          <Page go={go} registered={registered} width={1080} center>
            <div className="tpo-hero">
              <div>
                {/* Petit badge « en direct » au-dessus du titre */}
                <p style={{ margin: "0 0 18px", fontSize: 15, fontWeight: 600, color: T.accent }}>
                  {tr("Pour tous les étudiants emlyon", "For all emlyon students")}
                </p>
                <h1 style={{ fontFamily: T.serif, fontSize: "clamp(42px, 6.4vw, 68px)", fontWeight: 700, color: T.text, margin: "0 0 20px", lineHeight: 1.04, letterSpacing: "-0.035em" }}>
                  {tr("Tu pars où\u00a0?", "Where are you going?")}
                </h1>
                <p style={{ fontSize: "clamp(18px, 2vw, 21px)", color: T.muted, margin: "0 0 28px", lineHeight: 1.5, maxWidth: 460, letterSpacing: "-0.01em" }}>
                  {tr("En échange ou en stage, trouve les étudiants emlyon qui partent au même endroit que toi.", "On exchange or for an internship, find the emlyon students going to the same place as you.")}
                </p>

                {/* Accroche : on tape sa destination et on voit tout de suite qui y part (avant de s'inscrire) */}
                <div style={{ maxWidth: 460, margin: "0 0 18px" }}>
                  <div role="group" aria-label={tr("Type de départ", "Type of trip")} style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 4, padding: 4, borderRadius: 99, background: T.bgSoft, margin: "0 0 16px" }}>
                    {[["exchange", tr("En échange", "On exchange")], ["internship", tr("En stage", "Internship")]].map(([v, l]) => (
                      <button key={v} type="button" aria-pressed={homeTrip === v} onClick={() => { if (homeTrip !== v) { setHomeTrip(v); setHomeQuery(""); setHomePick(null); } }}
                              style={{ padding: "10px 12px", border: "none", borderRadius: 99, cursor: "pointer", fontSize: 15, fontWeight: 600, background: homeTrip === v ? T.bgCard : "transparent", color: homeTrip === v ? T.text : T.muted, boxShadow: homeTrip === v ? "0 1px 4px rgba(0,0,0,0.12)" : "none" }}>{l}</button>
                    ))}
                  </div>
                  <label style={{ display: "block", fontSize: 15, fontWeight: 600, color: T.text, margin: "0 0 8px" }}>{homeTrip === "internship" ? tr("Tape la ville de ton stage", "Type your internship city") : tr("Tape ta destination", "Type your destination")}</label>
                  <DestSearch key={homeTrip} value={homeQuery} cityMode={homeTrip === "internship"} cities={mapCities} onChange={v => { setHomeQuery(v); setHomePick(null); }} onSelect={d => pickHome(d)} />
                  {homeTrip === "exchange" && !pick && homeQuery.trim().length >= 3 && getResults(homeQuery.trim()).length === 0 && (
                    <button type="button" onClick={() => { setForm(f => ({ ...f, ...pickerState(null), manualSchool: true, orgName: homeQuery.trim() })); setDestPreview({ count: 0, initials: [] }); go("register"); }}
                            style={{ background: "none", border: "none", padding: 0, marginTop: 10, fontSize: 14, color: T.accent, cursor: "pointer", textAlign: "left" }}>
                      {tr("Ton école n'est pas dans la liste ? Ajoute-la à l'inscription", "School not on the list? Add it when you sign up")}
                    </button>
                  )}
                </div>

                {pick ? (
                  <div className="tpo-fade" style={{ maxWidth: 460, padding: "20px 20px 18px", borderRadius: T.radiusLg, background: T.bgCard, border: "1px solid rgba(0,0,0,0.05)", boxShadow: "0 1px 2px rgba(0,0,0,0.04), 0 12px 32px rgba(0,0,0,0.06)" }}>
                    {pick.cityCount > 0 ? (
                      <>
                        <div style={{ display: "flex", marginBottom: 12 }}>
                          {avatars.map((ini, i) => (
                            <span key={i} aria-hidden="true" style={{ width: 34, height: 34, marginLeft: i ? -8 : 0, borderRadius: "50%", background: T.text, color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 600, filter: "blur(2.5px)", border: "2px solid #fff" }}>{ini}</span>
                          ))}
                        </div>
                        <p style={{ margin: 0, fontSize: 17, color: T.text, lineHeight: 1.45 }}>
                          {tr(<><strong style={{ fontWeight: 600 }}>{pick.cityCount} étudiant{pick.cityCount > 1 ? "s" : ""} emlyon</strong> {pick.cityCount > 1 ? "partent" : "part"} à {pick.dest.city}</>,
                              <><strong style={{ fontWeight: 600 }}>{pick.cityCount} emlyon student{pick.cityCount > 1 ? "s" : ""}</strong> {pick.cityCount > 1 ? "are" : "is"} going to {cityName(pick.dest.city)}</>)}
                        </p>
                        {pick.dest.school && pick.schoolCount > 0 && (
                          <p style={{ margin: "2px 0 0", fontSize: 14, color: T.muted }}>{tr(`dont ${pick.schoolCount} à ${pick.dest.school}`, `including ${pick.schoolCount} at ${pick.dest.school}`)}</p>
                        )}
                      </>
                    ) : (
                      <p style={{ margin: 0, fontSize: 17, color: T.text, lineHeight: 1.45 }}>
                        {tr(`Personne n'est encore inscrit à ${pick.dest.city}. Sois le premier : on te prévient dès que quelqu'un te rejoint.`, `Nobody has signed up for ${cityName(pick.dest.city)} yet. Be the first: we'll let you know when someone joins.`)}
                      </p>
                    )}
                    <button onClick={() => startRegister(pick.dest)} style={{ ...btnPrimary(), marginTop: 16 }}>
                      {pick.cityCount > 0 ? tr("Voir qui part", "See who's going") : tr("M'inscrire", "Sign up")}
                    </button>
                    <p style={{ margin: "10px 0 0", fontSize: 13, color: T.faint, textAlign: "center" }}>
                      {tr("1 minute, avec ton adresse emlyon · ", "1 minute, with your emlyon email · ")}
                      <button onClick={() => go("lookup")} style={{ background: "none", border: "none", padding: 0, fontSize: 13, color: T.accent, cursor: "pointer" }}>{tr("J'ai déjà un compte", "I already have an account")}</button>
                    </p>
                  </div>
                ) : (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(190px, 100%), 1fr))", gap: 12, maxWidth: 460 }}>
                  <button onClick={() => startRegister(null)}
                          style={{ ...btnPrimary(), padding: "14px 18px", textAlign: "left" }}>
                    <span style={{ display: "block", fontSize: 16, fontWeight: 600 }}>{tr("Je m'inscris", "Sign up")}</span>
                    <span style={{ display: "block", fontSize: 13, fontWeight: 400, opacity: 0.85, marginTop: 2 }}>{tr("C'est ma première visite", "It's my first visit")}</span>
                  </button>
                  <button onClick={() => go("lookup")}
                          style={{ ...btnSecondary, padding: "13px 18px", textAlign: "left", borderColor: T.accent }}>
                    <span style={{ display: "block", fontSize: 16, fontWeight: 600 }}>{tr("Je me connecte", "Log in")}</span>
                    <span style={{ display: "block", fontSize: 13, fontWeight: 400, color: T.muted, marginTop: 2 }}>{tr("Je suis déjà inscrit", "I've already signed up")}</span>
                  </button>
                </div>
                )}

                {/* Comment ça marche, en 3 étapes */}
                <ol style={{ listStyle: "none", padding: 0, margin: "28px 0 0", display: "flex", flexDirection: "column", gap: 12, maxWidth: 460 }}>
                  {[
                    tr("Inscris-toi avec ton email emlyon", "Sign up with your emlyon email"),
                    tr("Indique où tu pars", "Say where you're going"),
                    tr("Contacte tes matchs sur WhatsApp", "Message your matches on WhatsApp"),
                  ].map((title, i) => (
                    <li key={i} style={{ display: "flex", alignItems: "center", gap: 14 }}>
                      <span aria-hidden="true" style={{ flexShrink: 0, width: 36, height: 36, borderRadius: 11, background: T.accentSoft, color: T.accent, display: "flex", alignItems: "center", justifyContent: "center" }}>
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                          <path d={["M4 6h16v12H4zM4 7l8 6 8-6", "M12 21s-6-5.4-6-10a6 6 0 1 1 12 0c0 4.6-6 10-6 10zM12 11.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z", "M21 12a8 8 0 0 1-11.8 7L4 20l1.1-4.6A8 8 0 1 1 21 12z"][i]} />
                        </svg>
                      </span>
                      <span style={{ fontSize: 16, fontWeight: 500, color: T.text }}>{title}</span>
                    </li>
                  ))}
                </ol>

                {/* Les chiffres en tuiles */}
                {stats && typeof stats.total === "number" && (
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10, maxWidth: 460, marginTop: 28 }}>
                    {[
                      [stats.total, tr("inscrits", "students")],
                      [stats.countries, tr("pays", "countries")],
                      [mapCities ? mapCities.length : "–", tr("villes", "cities")],
                    ].map(([v, l]) => (
                      <div key={l} style={{ padding: "14px 14px 12px", borderRadius: 16, background: T.bgSoft }}>
                        <span style={{ display: "block", fontSize: 26, fontWeight: 700, letterSpacing: "-0.03em", color: T.text, lineHeight: 1.1 }}>{v}</span>
                        <span style={{ display: "block", fontSize: 13, color: T.muted, marginTop: 2 }}>{l}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div>
                <HomeGlobe T={T} cities={mapCities} focus={pick?.dest || null} onPick={c => pickHome({ city: c.city, country: c.country })} onOpenMap={() => go("map")} />
              </div>
            </div>
          </Page>
        );
  }

  // ── REGISTER ──
  const stepHeader = (n, title, sub) => (
        <>
          <p style={eyebrow}>{tr(`Étape ${n} sur 4`, `Step ${n} of 4`)}</p>
          <h2 style={h2Style}>{title}</h2>
          {sub && <p style={{ fontSize: 17, color: T.muted, margin: "0 0 32px", lineHeight: 1.5 }}>{sub}</p>}
        </>
      );
  const errText = msg => msg ? <p style={{ margin: 0, fontSize: 14, color: T.red }}>{msg}</p> : null;

  if (screen === "register") return (
        <Page go={go} registered={registered}>
          <button onClick={() => { if (regStep === 1) go("home"); else setRegStep(s => s - 1); setError(""); setVerifError(""); }} style={{ ...pillBack, marginBottom: 24 }}>
            ← {tr("Retour", "Back")}
          </button>
          <ProgressBar step={regStep} total={4} />

          {regStep === 1 && (
            <div>
              {stepHeader(1, tr("Qui es-tu ?", "Who are you?"), tr("Utilise ton adresse email emlyon.", "Use your emlyon email address."))}
              <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                  <input placeholder={tr("Prénom", "First name")} value={form.firstName} autoFocus
                         onChange={e => { const firstName = e.target.value; const email = firstName && form.lastName ? `${norm(firstName)}.${norm(form.lastName)}${DOMAIN}` : form.email; setForm(f => ({ ...f, firstName, email })); }}
                         style={inputStyle} />
                  <input placeholder={tr("Nom", "Last name")} value={form.lastName}
                         onChange={e => { const lastName = e.target.value; const email = form.firstName && lastName ? `${norm(form.firstName)}.${norm(lastName)}${DOMAIN}` : form.email; setForm(f => ({ ...f, lastName, email })); }}
                         style={inputStyle} />
                </div>
                <EmailInput value={form.email} onChange={v => setForm(f => ({ ...f, email: v }))} onEnter={() => step1Valid() && sendVerifCode()} />
                {errText(verifError)}
                {errText(error)}
                <label style={{ display: "flex", alignItems: "flex-start", gap: 10, cursor: "pointer", margin: "8px 0" }}>
                  <input type="checkbox" checked={form.consent} onChange={e => setForm(f => ({ ...f, consent: e.target.checked }))} style={{ marginTop: 3, width: 16, height: 16, flexShrink: 0, cursor: "pointer", accentColor: T.navy }} />
                  <span style={{ fontSize: 13, color: T.muted, lineHeight: 1.6 }}>
                    {tr("J'accepte que mes matchs voient mon WhatsApp, que mon prénom apparaisse sur la carte et dans l'annuaire, et de recevoir des bons plans pour ma ville.",
                        "I agree that my matches see my WhatsApp, that my first name appears on the map and in the directory, and to receive tips for my city.")}{" "}
                    <span onClick={e => { e.preventDefault(); go("privacy"); }} style={{ color: T.text, cursor: "pointer" }}>{tr("En savoir plus", "Learn more")}</span>
                  </span>
                </label>
                <button onClick={(e) => { e.preventDefault(); setError(""); if (!form.firstName.trim() || !form.lastName.trim()) { setError(tr("Entre ton prénom et ton nom.", "Enter your first and last name.")); return; } if (!form.email.endsWith(DOMAIN)) { setError(tr("Utilise ton adresse @edu.em-lyon.com", "Use your @edu.em-lyon.com address")); return; } if (!form.consent) { setError(tr("Tu dois accepter les conditions pour continuer.", "You need to accept the terms to continue.")); return; } setError(""); sendVerifCode(); }}
                        disabled={!step1Valid() || loading}
                        style={{ ...btnPrimary(!!step1Valid()), opacity: loading ? 0.7 : 1 }}>
                  {loading ? tr("Envoi du code…", "Sending code…") : tr("Continuer", "Continue")}
                </button>
              </div>
            </div>
          )}

          {regStep === 2 && (
            <div>
              {stepHeader(2, tr("Vérifie ton email", "Check your email"))}
              <p style={{ fontSize: 15, color: T.muted, margin: "0 0 32px", lineHeight: 1.6 }}>
                {tr("Entre le code à 6 chiffres envoyé à", "Enter the 6-digit code sent to")} <span style={{ color: T.text, fontWeight: 500, wordBreak: "break-all" }}>{form.email}</span>
              </p>
              <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                <input type="text" inputMode="numeric" maxLength={6} autoComplete="one-time-code" placeholder="000000" value={verifCode}
                       onChange={e => setVerifCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                       onKeyDown={e => e.key === "Enter" && verifCode.length === 6 && verifyCode()}
                       autoFocus style={{ ...inputStyle, height: 56, fontSize: 24, fontWeight: 500, letterSpacing: 8, textAlign: "center" }} />
                {errText(verifError)}
                <button onClick={verifyCode} disabled={loading || verifCode.length !== 6}
                        style={{ ...btnPrimary(verifCode.length === 6), opacity: loading ? 0.7 : 1 }}>
                  {loading ? tr("Vérification…", "Checking…") : tr("Confirmer", "Confirm")}
                </button>
                <button onClick={() => { setVerifCode(""); sendVerifCode(); }} disabled={loading} style={btnGhost}>
                  {tr("Renvoyer le code", "Resend the code")}
                </button>
              </div>
            </div>
          )}

          {regStep === 3 && (
            <div>
              {stepHeader(3, form.past ? tr("Tu es parti où ?", "Where did you go?") : tr("Tu pars où ?", "Where are you going?"), tr("En échange, en stage ou en freemover.", "On exchange, for an internship or as a freemover."))}
              <div style={{ display: "flex", flexDirection: "column", gap: 28 }}>
                {/* Futur départ, ou ancien qui y est déjà allé */}
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 8 }}>
                  <SemCard label={tr("Je pars / j'y suis", "I'm going / I'm there")} sub={`${tr("Cette année", "This year")} · ${yearLabel(CURRENT_YEAR)}`} active={!form.past && !form.nextYear} onClick={() => setForm(f => ({ ...f, past: false, nextYear: false }))} />
                  <SemCard label={tr("Je pars l'an prochain", "I'm going next year")} sub={yearLabel(CURRENT_YEAR + 1)} active={!form.past && form.nextYear} onClick={() => setForm(f => ({ ...f, past: false, nextYear: true }))} />
                  <SemCard label={tr("J'y suis déjà allé", "I've already been")} sub={tr("Je deviens ancien", "I become an alumnus")} active={form.past} onClick={() => setForm(f => ({ ...f, past: true, nextYear: false }))} />
                </div>
                <div>
                  <DestinationPicker value={form}
                    onChange={patch => { setForm(f => ({ ...f, ...patch, ...(patch.tripType && patch.tripType !== f.tripType && f.semester === "double" ? { semester: "fall" } : {}) })); if (patch.tripType || patch.manualSchool !== undefined) setDestPreview({ count: 0, initials: [] }); }}
                    onExchangePicked={d => getDestinationPreview(d.school).then(setDestPreview).catch(() => setDestPreview({ count: 0, initials: [] }))}
                    onPlaceChange={f => { if (f.city.trim() && f.country.trim()) getCityPreview(f.city.trim(), f.country.trim()).then(setDestPreview).catch(() => {}); }} />
                  {pickedDestination(form) && (!isFreeEntry(form) || destPreview.count > 0) && (
                    <p style={{ margin: "10px 0 0", fontSize: 14, color: destPreview.count > 0 ? T.green : T.muted }}>
                      {destPreview.count > 0
                        ? tr(`${destPreview.count} étudiant${destPreview.count > 1 ? "s" : ""} emlyon ${destPreview.count > 1 ? "y sont" : "y est"} déjà inscrit${destPreview.count > 1 ? "s" : ""}${!isFreeEntry(form) ? "" : ` à ${form.city.trim()}`}.`,
                             `${destPreview.count} emlyon student${destPreview.count > 1 ? "s have" : " has"} already signed up${!isFreeEntry(form) ? " here" : ` in ${form.city.trim()}`}.`)
                        : tr("Tu es le premier pour cette destination.", "You're the first for this destination.")}
                    </p>
                  )}
                </div>
                <div>
                  {form.past && (
                    <div style={{ marginBottom: 20 }}>
                      <p style={{ fontSize: 14, fontWeight: 500, color: T.text, margin: "0 0 12px" }}>{tr("Année", "Year")}</p>
                      <select value={form.academicYear} onChange={e => setForm(f => ({ ...f, academicYear: Number(e.target.value) }))} style={{ ...inputStyle, cursor: "pointer" }}>
                        {PAST_YEARS.map(y => <option key={y} value={y}>{yearLabel(y)}</option>)}
                      </select>
                    </div>
                  )}
                  <p style={{ fontSize: 14, fontWeight: 500, color: T.text, margin: "0 0 12px" }}>{form.tripType === "internship" ? tr("Période", "Period") : tr("Semestre", "Semester")}</p>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))", gap: 8 }}>
                    {semesterOptions(form.tripType).map(o => (
                      <SemCard key={o.val} {...o} active={form.semester === o.val} onClick={() => setForm(f => ({ ...f, semester: o.val }))} />
                    ))}
                  </div>
                </div>
                <button onClick={() => step2Valid() && setRegStep(4)} disabled={!step2Valid()} style={btnPrimary(step2Valid())}>
                  {tr("Continuer", "Continue")}
                </button>
              </div>
            </div>
          )}

          {regStep === 4 && (
            <div>
              {stepHeader(4, tr("Ton numéro WhatsApp", "Your WhatsApp number"), tr("Tes matchs pourront te contacter directement.", "Your matches will be able to contact you directly."))}
              <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                <input type="text" placeholder="+33 6 12 34 56 78" value={form.whatsappNumber} autoFocus pattern=".*" inputMode="tel"
                       onChange={e => setForm(f => ({ ...f, whatsappNumber: e.target.value }))}
                       style={inputStyle} />
                <p style={{ margin: 0, fontSize: 13, color: T.faint }}>{tr("Avec l'indicatif si ton numéro n'est pas français.", "Include the country code if your number isn't French.")}</p>
                {form.past ? (
                  <p style={{ margin: "8px 0", fontSize: 14, color: T.muted, lineHeight: 1.6 }}>
                    {tr("Tu seras visible comme ancien : les étudiants qui partent à ta destination pourront te demander conseil.", "You'll be visible as an alumnus: students going to your destination can ask you for advice.")}
                  </p>
                ) : (
                  <label style={{ display: "flex", alignItems: "flex-start", gap: 10, cursor: "pointer", margin: "8px 0" }}>
                    <input type="checkbox" checked={form.alumniOk} onChange={e => setForm(f => ({ ...f, alumniOk: e.target.checked }))} style={{ marginTop: 3, width: 16, height: 16, flexShrink: 0, cursor: "pointer", accentColor: T.navy }} />
                    <span style={{ fontSize: 14, color: T.text, lineHeight: 1.5 }}>
                      {tr("Après mon séjour, rester visible comme ancien pour conseiller les futurs étudiants", "After my stay, stay visible as an alumnus to advise future students")}
                      <span style={{ display: "block", fontSize: 13, color: T.muted }}>{tr("Décoche si tu ne veux pas. Modifiable à tout moment dans ton profil.", "Untick if you don't want to. You can change it anytime in your profile.")}</span>
                    </span>
                  </label>
                )}
                {errText(error)}
                <button onClick={() => { if (!form.whatsappNumber.trim()) { setError(tr("Entre ton numéro WhatsApp pour continuer.", "Enter your WhatsApp number to continue.")); return; } handleSubmit(); }} disabled={loading}
                        style={{ ...btnPrimary(!!form.whatsappNumber.trim()), cursor: "pointer", opacity: loading ? 0.7 : 1 }}>
                  {loading ? tr("Inscription en cours…", "Signing you up…") : form.past ? tr("Terminer", "Finish") : tr("Voir mes matchs", "See my matches")}
                </button>
              </div>
            </div>
          )}
        </Page>
      );

    // ── LOOKUP ──
    if (screen === "lookup") return (
          <Page go={go} registered={registered}>
            <button onClick={() => go("home")} style={{ ...pillBack, marginBottom: 40 }}>← {tr("Retour", "Back")}</button>
            <h2 style={h2Style}>{tr("Accéder à mon espace", "Go to my space")}</h2>
            <p style={{ fontSize: 15, color: T.muted, margin: "0 0 32px", lineHeight: 1.6 }}>
              {!lookupCodeSent ? tr("Entre l'adresse avec laquelle tu t'es inscrit. On t'envoie un code.", "Enter the address you signed up with. We'll send you a code.") : <>{tr("Entre le code à 6 chiffres envoyé à", "Enter the 6-digit code sent to")} <span style={{ color: T.text, fontWeight: 500 }}>{lookupEmail}</span></>}
            </p>
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              {!lookupCodeSent ? (<>
                <EmailInput value={lookupEmail} onChange={setLookupEmail} onEnter={sendLookupCode} />
                {errText(error)}
                <button onClick={sendLookupCode} disabled={loading || !lookupEmail.includes("@")}
                        style={btnPrimary(!loading && lookupEmail.includes("@"))}>
                  {loading ? tr("Envoi du code…", "Sending code…") : tr("Recevoir un code", "Get a code")}
                </button>
              </>) : (<>
                <input type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="000000" value={lookupCode} autoFocus
                       onChange={e => setLookupCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                       onKeyDown={e => e.key === "Enter" && lookupCode.length === 6 && handleLookup()}
                       style={{ ...inputStyle, height: 56, fontSize: 24, fontWeight: 500, letterSpacing: 8, textAlign: "center" }} />
                {errText(error)}
                <button onClick={handleLookup} disabled={loading || lookupCode.length !== 6}
                        style={btnPrimary(!loading && lookupCode.length === 6)}>
                  {loading ? tr("Vérification…", "Checking…") : tr("Accéder à mon espace", "Go to my space")}
                </button>
                <button onClick={() => { setLookupCodeSent(false); setLookupCode(""); setError(""); }} style={btnGhost}>
                  {tr("Changer d'adresse", "Use another address")}
                </button>
              </>)}
              <p style={{ margin: "24px 0 0", fontSize: 14, color: T.muted, textAlign: "center" }}>
                {tr("Pas encore inscrit ?", "Not signed up yet?")}{" "}
                <button onClick={() => go("register")} style={{ background: "none", border: "none", padding: 0, fontSize: 14, color: T.accent, cursor: "pointer" }}>{tr("S'inscrire", "Sign up")}</button>
              </p>
            </div>
          </Page>
        );

    // ── MON ESPACE (étudiant connecté) ──
    if (screen === "matches" && registered) return (
          <Page go={go} registered={registered} width={1040}>
            <Dashboard token={token} T={T} me={registered} matches={matches} secondMatches={secondMatches} alumni={alumni.main} secondAlumni={alumni.second} go={go} initialSection={dashSection}
                       StudentCard={StudentCard} ShareBar={ShareBar} ProfileForm={ProfileForm} TripForm={SecondTripForm}
                       onSaveSecondTrip={async trip => {
                         const res = await fetch("/api/update-profile", { method: "POST", headers: authHeaders(token), body: JSON.stringify({ secondTrip: trip }) });
                         const data = await res.json().catch(() => ({}));
                         if (!res.ok) throw new Error(data.error || tr("Impossible d'enregistrer. Réessaie.", "Couldn't save. Try again."));
                         setRegistered(data.student);
                         setMatches(data.matches || []); setSecondMatches(data.secondMatches || []); setAlumni({ main: data.alumni || [], second: data.secondAlumni || [] });
                       }}
                       onMapSettings={saveMapSettings}
                       onSaveProfile={async f => {
                         const res = await fetch("/api/update-profile", { method: "POST", headers: authHeaders(token),
                           body: JSON.stringify({ firstName: f.firstName, lastName: f.lastName, whatsapp: f.whatsapp, linkedin: f.linkedin, semester: f.semester, lookingFor: f.lookingFor, tripType: f.tripType, destination: pickedDestination(f) }) });
                         const data = await res.json().catch(() => ({}));
                         if (!res.ok) throw new Error(data.error || tr("Impossible d'enregistrer. Réessaie.", "Couldn't save. Try again."));
                         setRegistered(data.student);
                         setMatches(data.matches || []); setSecondMatches(data.secondMatches || []); setAlumni({ main: data.alumni || [], second: data.secondAlumni || [] });
                       }}
                       shareProps={{ url: SITE_URL, message: destinationMessage(registered.destination, registered.semester, registered.tripType), title: tr("Plus on est d'inscrits, plus tu as de matchs", "The more people sign up, the more matches you get"), subtitle: tr("Envoie le lien dans tes groupes emlyon.", "Send the link to your emlyon group chats.") }}
                       onLogout={() => { fetch("/api/matches", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ logout: true }) }).catch(() => {}); saveToken(null); setToken(null); setRegistered(null); setMatches([]); setScreen("home"); window.scrollTo(0, 0); }}
                       onDelete={async () => {
                         try {
                           const res = await fetch("/api/delete-me", { method: "POST", headers: authHeaders(token), body: "{}" });
                           if (!res.ok) throw new Error();
                           saveToken(null); setToken(null);
                           setRegistered(null); setMatches([]); setScreen("home"); window.scrollTo(0, 0);
                         } catch { alert(tr("Erreur lors de la suppression. Contacte monzatpaul@gmail.com", "Deletion failed. Contact monzatpaul@gmail.com")); }
                       }} />
          </Page>
        );
  // ── ANNUAIRE ──
  if (screen === "directory") return (
        <Page go={go} registered={registered} width={720}>
          <DirectoryPage T={T} token={registered ? token : null} onLogin={() => go(registered ? "matches" : "register")} />
        </Page>
      );
  // ── CARTE ──
if (screen === "map") {
      const fromMatches = !!registered;
      return (
        <Page go={go} registered={registered} width={820}>
          <WorldMap T={T} myDest={registered?.destination || null} token={registered ? token : null} onLogin={() => go("lookup")} me={registered} onMapSettings={saveMapSettings}
                    backLabel={fromMatches ? tr("Mon espace", "My space") : tr("Retour", "Back")}
                    onBack={() => { if (window.location.search) window.history.replaceState(null, "", window.location.pathname); go(fromMatches ? "matches" : "home"); }} />
        </Page>
      );
    }
    // ── PRIVACY ──
    if (screen === "privacy") return (
          <Page go={go} registered={registered} width={620}>
                        <button onClick={() => go(registered ? "matches" : "home")} style={{ ...pillBack, marginBottom: 40 }}>← {tr("Retour", "Back")}</button>
                        <h1 style={h2Style}>{tr("Politique de confidentialité", "Privacy policy")}</h1>
                        <p style={{ fontSize: 14, color: T.faint, margin: "0 0 48px" }}>{tr("Dernière mise à jour : novembre 2026", "Last updated: November 2026")}</p>
                  {tr([
            { title: "Qui sommes-nous ?", content: "Tu pars où ? est une application créée par des étudiants emlyon pour les étudiants emlyon qui partent en échange académique ou en stage. Ce projet n'est pas affilié officiellement à emlyon business school." },
            { title: "Quelles données collectons-nous ?", content: "Lors de ton inscription, nous collectons : ton prénom et ton nom, ton adresse email @edu.em-lyon.com, le type de départ (échange, freemover ou stage), ta destination (université ou entreprise, ville, pays), ton semestre ou ta période, ce que tu recherches (coloc, amis…) et ton numéro WhatsApp. Pour un stage, un freemover ou une école ajoutée à la main, nous enregistrons aussi les coordonnées approximatives de la ville, pour la placer sur la carte." },
            { title: "Pourquoi collectons-nous ces données ?", content: "Pour deux raisons. D'abord, te mettre en relation avec les autres étudiants emlyon qui partent au même endroit que toi. Ensuite, t'aider à t'installer dans ta ville : notre équipe s'appuie sur l'expérience des anciens étudiants partis aux mêmes endroits pour repérer les meilleurs bons plans de chaque ville (logement, transports, démarches, vie sur place). Ta destination, ton semestre, ce que tu recherches et tes coordonnées peuvent être utilisés pour te recommander ces bons plans." },
            { title: "Qui peut voir mes données ?", content: "Tes matchs voient ton nom, ta destination, ton semestre, ce que tu recherches et ton numéro WhatsApp. Tes matchs sont les étudiants emlyon inscrits qui vont dans la même université (ou la même entreprise) que toi, ainsi que ceux qui sont dans la même ville quand l'un de vous est en stage, freemover ou dans une école ajoutée à la main. Tous les étudiants emlyon connectés peuvent voir sur la carte et dans l'annuaire ton prénom, l'initiale de ton nom, ton école ou ton entreprise et ton semestre (voir ci-dessous). Les autres étudiants inscrits peuvent te demander à se connecter depuis l'annuaire : ton WhatsApp ne leur est montré que si tu acceptes. L'équipe du projet y a accès pour t'envoyer des recommandations adaptées à ta destination. Ton email n'est jamais affiché aux autres étudiants. Tes données ne sont ni vendues ni transmises à des tiers." },
            { title: "La carte des étudiants", content: "La carte montre où partent les étudiants. Les visiteurs non connectés ne voient que le nombre d'étudiants par ville. Les étudiants emlyon connectés (adresse vérifiée par un code envoyé par email) peuvent cliquer sur une ville pour voir qui y part : prénom, initiale du nom, université ou entreprise, type de départ et semestre. Ton nom de famille complet n'apparaît que si tu coches « Afficher mon nom de famille en entier » dans ton espace. Ton email et ton numéro WhatsApp n'y apparaissent jamais. Tu es visible par défaut, et tu peux te retirer de la carte ou revenir à l'initiale à tout moment dans ton espace (partie « Mon profil »)." },
            { title: "Ne plus recevoir de bons plans", content: "Tu peux à tout moment demander à ne plus recevoir de recommandations en écrivant à monzatpaul@gmail.com. Tu restes inscrit et tu gardes l'accès à tes matchs." },
            { title: "Combien de temps garde-t-on tes données ?", content: "Tes données sont conservées jusqu'à la fin de l'année académique de ton séjour, ou jusqu'à ce que tu demandes leur suppression. Si tu restes ancien (case « Rester ancien après mon séjour », cochée par défaut à l'inscription et que tu peux décocher à tout moment), ton nom, ta destination, l'année de ton séjour et ton numéro WhatsApp restent visibles par les étudiants qui partent à la même destination, jusqu'à ce que tu décoches la case ou supprimes ton compte." },
            { title: "Tes droits (RGPD)", content: "Tu as le droit d'accéder à tes données, de les corriger, de t'opposer à leur utilisation pour les recommandations, de te retirer de la carte et de les supprimer à tout moment, via « Supprimer mon inscription » dans ton espace. Pour toute question, contacte monzatpaul@gmail.com." },
            { title: "Sécurité", content: "Les données sont stockées sur Supabase, une infrastructure sécurisée hébergée en Europe. Ton numéro WhatsApp n'est visible que par tes matchs, par les étudiants dont tu as accepté la demande de connexion et par l'équipe du projet. Pour placer sur la carte la ville d'un stage, d'un freemover ou d'une école ajoutée à la main, seuls le nom de la ville et du pays sont envoyés au service de cartographie OpenStreetMap, sans aucune information sur toi." },
                    ], PRIVACY_EN).map(({ title, content }) => (
                                <div key={title} style={{ marginBottom: 32 }}>
                                            <h2 style={{ fontSize: 16, fontWeight: 600, color: T.text, margin: "0 0 6px" }}>{title}</h2>
                                            <p style={{ fontSize: 15, color: T.muted, lineHeight: 1.75, margin: 0 }}>{content}</p>
                                </div>
                              ))}
                        <p style={{ margin: "16px 0 0", paddingTop: 24, borderTop: `1px solid ${T.border}`, fontSize: 14, color: T.muted }}>{tr("Contact :", "Contact:")} <span style={{ color: T.text }}>monzatpaul@gmail.com</span></p>
          </Page>
        );
  
    return null;
  })(screen === "home" && registered ? "matches" : screen);

  return (
        <>
          {view}
          <BottomNav go={go} registered={registered} screen={screen} section={dashSection?.id} />
        </>
      );
}
