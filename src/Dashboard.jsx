import { useEffect, useMemo, useState } from "react";
import { CITY_PHOTOS } from "./cityPhotos";
import { avatarColor } from "./avatarColor";
import { waButton, WhatsAppIcon } from "./share";
import { Avatar, LinkedinButton } from "./Avatar";
import { connectAction } from "./WorldMap";
import { tr, getLang, cityName, countryName, cityEn, inCountry as inCountryLabel, periodLabel } from "./i18n";

// Espace personnel de l'étudiant connecté : un seul endroit, simple et lisible,
// pour retrouver sa destination, ses matchs, sa préparation et son profil.

// Début approximatif de chaque semestre (promo 2026–2027), au mois près
// Début et fin de chaque séjour, selon l'année académique (2026 = 2026–2027), au mois près
const semStart = (semester, y = 2026) => ({ fall: new Date(y, 8, 1), double: new Date(y, 8, 1), spring: new Date(y + 1, 0, 1) }[semester] || null);
const semEnd = (semester, y = 2026) => (semester === "fall" ? new Date(y + 1, 0, 1) : new Date(y + 1, 6, 1));
export const yearLabel = y => `${y}–${String(y + 1).slice(2)}`;
const MONTHS_FR = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const MONTHS_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const monthName = m => (getLang() === "en" ? MONTHS_EN : MONTHS_FR)[m];
const SEM_FULL = {
    get fall() { return tr("Fall (sept. – déc. 2026)", "Fall (Sept – Dec 2026)"); },
    get spring() { return tr("Spring (janv. – juin 2027)", "Spring (Jan – June 2027)"); },
    get double() { return tr("Double diplôme (2026–2027)", "Double degree (2026–2027)"); },
};
const LOOKING = {
    get coloc() { return tr("Une coloc", "A flatshare"); }, get amis() { return tr("Des amis", "Friends"); },
    get conseils() { return tr("Des conseils", "Advice"); }, get activites() { return tr("Des activités", "Activities"); },
};

// Checklist de préparation, gardée sur l'appareil
const CHECK_TEXT = {
    learning: ["Learning agreement validé", "Learning agreement approved"],
    logement: ["Logement trouvé", "Housing found"],
    visa: ["Visa ou titre de séjour, si besoin", "Visa or residence permit, if needed"],
    assurance: ["Assurance santé à l'étranger", "Health insurance abroad"],
    billet: ["Billet aller réservé", "One-way ticket booked"],
    banque: ["Carte bancaire sans frais à l'étranger", "Bank card with no fees abroad"],
    matchs: ["Prendre contact avec mes matchs", "Get in touch with my matches"],
};
const CHECKLIST = Object.keys(CHECK_TEXT).map(k => [k, null]);
const checkLabel = k => tr(...CHECK_TEXT[k]);

const SECTION_IDS = ["apercu", "matchs", "depart", "profil"];
const sections = () => [["apercu", tr("Aperçu", "Overview")], ["matchs", tr("Mes matchs", "My matches")], ["depart", tr("Mon départ", "My departure")], ["profil", tr("Mon profil", "My profile")]];

function departure(semester, tripType = "exchange", year = 2026, now = new Date()) {
    const start = semStart(semester, year);
    if (!start) return null;
    if (now >= semEnd(semester, year)) return tr(`Ancien · ${yearLabel(year)}`, `Alumni · ${yearLabel(year)}`);
    const label = `${monthName(start.getMonth())} ${start.getFullYear()}`;
    const word = tripType === "internship" ? tr("En stage", "On internship") : tr("En échange", "On exchange");
    if (now >= start) return tr(`${word} depuis ${label}`, `${word} since ${label}`);
    const weeks = Math.max(1, Math.round((start - now) / (7 * 24 * 3600 * 1000)));
    return tr(`Départ en ${label}, dans environ ${weeks} semaine${weeks > 1 ? "s" : ""}`, `Leaving in ${label}, in about ${weeks} week${weeks > 1 ? "s" : ""}`);
}

// Chiffre « temps » affiché dans la bannière : jours sur place, ou compte à rebours
function timeStat(semester, year = 2026, now = new Date()) {
    const start = semStart(semester, year);
    if (!start || now >= semEnd(semester, year)) return null;
    const days = Math.round((now - start) / 864e5);
    if (days >= 0) return { value: tr(`J+${days + 1}`, `Day ${days + 1}`), label: tr("sur place", "abroad") };
    const w = Math.max(1, Math.round(-days / 7));
    return { value: -days <= 31 ? tr(`J-${-days}`, `${-days} days`) : tr(`${w} sem.`, `${w} wks`), label: tr("avant le départ", "before departure") };
}

// Nouveautés à venir (bloc « Bientôt sur le site ») : une ligne par idée, id court sans espace
const UPCOMING = [
    { id: "bons-plans", title: ["Les bons plans de ta ville", "Your city's best tips"], sub: ["Logement, quartiers, démarches : les conseils des anciens qui y sont passés.", "Housing, neighbourhoods, paperwork: advice from alumni who've been there."] },
];

// « il y a 2 h », « hier »… (fil de la promo)
function timeAgo(iso) {
    const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
    if (m < 60) return m <= 1 ? tr("à l'instant", "just now") : tr(`il y a ${m} min`, `${m} min ago`);
    const h = Math.round(m / 60);
    if (h < 24) return tr(`il y a ${h} h`, `${h} h ago`);
    const d = Math.round(h / 24);
    if (d === 1) return tr("hier", "yesterday");
    return d < 30 ? tr(`il y a ${d} j`, `${d} days ago`) : tr(`il y a ${Math.round(d / 30)} mois`, `${Math.round(d / 30)} months ago`);
}

const read = (key, fallback) => { try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch { return fallback; } };
const write = (key, v) => { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* stockage indisponible */ } };

// Bannière « Ta destination » avec la photo de la ville (Mon espace et accueil connecté)
// Groupe WhatsApp : celui de la ville s'il existe, sinon celui du continent (liste api/_lib/groups.js)
const ZONE_EN = { "Europe": "Europe", "Asie": "Asia", "Amérique du Nord": "North America", "Amérique du Sud": "South America", "Afrique": "Africa", "Océanie": "Oceania" };
function CityGroup({ T, token, dest }) {
    const [g, setG] = useState(null);
    useEffect(() => {
          setG(null);
          connectAction(token, { action: "group", city: dest.city, country: dest.country }).then(d => setG(d.link ? d : null)).catch(() => {});
    }, [token, dest.city, dest.country]);
    if (!g) return null;
    const fr = g.city ? `de ${g.name}` : g.name;   // « Le groupe WhatsApp de Shanghai » / « Le groupe WhatsApp Asie »
    const en = g.city ? cityName(g.name) : ZONE_EN[g.name] || g.name;
    return (
          <div className="tpo-group">
            <div className="tpo-group-row">
              <span className="tpo-group-icon" aria-hidden="true"><WhatsAppIcon size={24} /></span>
              <div style={{ flex: "1 1 240px", minWidth: 0 }}>
                <p style={{ margin: 0, fontSize: 17, fontWeight: 700, color: T.text }}>{tr(`Le groupe WhatsApp ${fr}`, `The ${en} WhatsApp group`)}</p>
                <p style={{ margin: "2px 0 0", fontSize: 15, color: T.muted }}>
                  {g.city ? tr(`Tous les étudiants emlyon qui partent à ${g.name}.`, `All emlyon students going to ${en}.`) : tr(`Tous les étudiants emlyon qui partent en ${g.name}.`, `All emlyon students going to ${en}.`)}
                </p>
              </div>
              <a href={g.link} target="_blank" rel="noopener noreferrer" style={{ ...waButton, padding: "11px 20px", borderRadius: 99, fontSize: 15 }}>
                <WhatsAppIcon size={17} />{tr("Rejoindre le groupe", "Join the group")}
              </a>
            </div>
          </div>
    );
}

export function DestinationBanner({ T, me, trip: tripData = null, stats = null, compact = false, badge = null }) {
    const t = tripData || me;
    const dest = t.destination;
    const trip = t.tripType || "exchange";
    const photo = CITY_PHOTOS[dest.city] || null;
    return (
          <div style={{
                 position: "relative", overflow: "hidden", color: "#fff", borderRadius: T.radiusLg, padding: compact ? "28px 24px 24px" : "clamp(28px, 5vw, 40px) clamp(22px, 4vw, 36px) 28px", minHeight: compact ? 190 : 300,
                 display: "flex", flexDirection: "column",
                 backgroundColor: T.navy,
                 // Photo de la ville sous un voile bleu marine, plus dense à gauche pour garder le texte lisible
                 backgroundImage: photo ? `linear-gradient(90deg, rgba(0,0,0,0.90) 0%, rgba(0,0,0,0.62) 50%, rgba(0,0,0,0.22) 100%), linear-gradient(0deg, rgba(0,0,0,0.55) 0%, rgba(0,0,0,0) 45%), url("${photo.src}")` : "linear-gradient(135deg, #1d1d1f 0%, #3a3a3c 100%)",
                 backgroundSize: "cover", backgroundPosition: "center",
               }}>
            <p style={{ margin: "0 0 10px", fontSize: 13, letterSpacing: "0.4px", textTransform: "uppercase", color: "rgba(255,255,255,0.7)" }}>{trip === "internship" ? tr("Ton stage", "Your internship") : trip === "freemover" ? tr("Ta destination · Freemover", "Your destination · Freemover") : tr("Ta destination", "Your destination")}{badge && <span style={{ color: T.gold }}> · {badge}</span>}</p>
            <p style={{ margin: "0 0 6px", fontFamily: T.serif, fontWeight: 600, fontSize: compact ? 28 : "clamp(34px, 6vw, 48px)", lineHeight: 1.1, textShadow: "0 1px 12px rgba(0,0,0,0.4)" }}>{cityName(dest.city)}</p>
            <p style={{ margin: "0 0 20px", fontSize: 15, color: "rgba(255,255,255,0.85)" }}>{dest.school}, {countryName(dest.country)}</p>
            <p style={{ margin: 0, fontSize: 14, color: T.gold }}>{departure(t.semester, trip, t.academicYear || me.academicYear || 2026)}</p>
            {stats && stats.length > 0 && (
              <div style={{ marginTop: "auto", paddingTop: compact ? 18 : 28, display: "flex", flexWrap: "wrap", gap: "clamp(20px, 5vw, 44px)" }}>
                {stats.map(([value, label, onClick]) => {
                  const inner = <>
                    <span style={{ display: "block", fontFamily: T.serif, fontSize: "clamp(26px, 4vw, 34px)", fontWeight: 600, lineHeight: 1 }}>{value}</span>
                    <span style={{ display: "block", marginTop: 6, fontSize: 13, color: "rgba(255,255,255,0.78)" }}>{label}</span>
                  </>;
                  return onClick
                    ? <button key={label} onClick={onClick} style={{ background: "none", border: "none", padding: 0, color: "#fff", textAlign: "left", cursor: "pointer" }}>{inner}</button>
                    : <div key={label}>{inner}</div>;
                })}
              </div>
            )}
            {photo && (
              <a href={photo.page} target="_blank" rel="noopener noreferrer"
                 style={{ position: "absolute", right: 12, bottom: 8, maxWidth: "60%", fontSize: 10, color: "rgba(255,255,255,0.6)", textDecoration: "none", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                {tr("Photo :", "Photo:")} {photo.author} · {photo.license}
              </a>
            )}
          </div>
        );
}

// Nombre d'étapes cochées dans « Mon départ » (gardé sur l'appareil)
export function departProgress(me) {
    const c = read(`tpo_checklist_${me.email}`, {});
    return { done: CHECKLIST.filter(([k]) => c[k]).length, total: CHECKLIST.length };
}

export default function Dashboard({ token = null, T, me, matches, secondMatches = [], alumni = [], secondAlumni = [], StudentCard, ShareBar, ProfileForm, TripForm, shareProps, go, onLogout, onDelete, onSaveProfile, onSaveSecondTrip, onMapSettings, initialSection = null }) {
    // Départs de l'étudiant : le principal, et éventuellement un second (ex. un stage après l'échange)
    const trips = [
          { key: "main", tripType: me.tripType || "exchange", semester: me.semester, academicYear: me.academicYear || 2026, destination: me.destination, matches, alumni },
          ...(me.secondTrip ? [{ key: "second", ...me.secondTrip, academicYear: me.academicYear || 2026, matches: secondMatches, alumni: secondAlumni }] : []),
    ];
    const [tripKey, setTripKey] = useState("main");
    const cur = trips.find(t => t.key === tripKey) || trips[0];
    const [tripForm, setTripForm] = useState(false); // false | "add" | "edit"
    const [cities, setCities] = useState(null);
    const checksKey = `tpo_checklist_${me.email}`;
    const seenKey = `tpo_seen_${me.email}`;
    const [checks, setChecks] = useState(() => read(checksKey, {}));
    const [confirmDelete, setConfirmDelete] = useState(false);
    const [editing, setEditing] = useState(false);
    const showOnMap = me.showOnMap !== false;
    const [mapBusy, setMapBusy] = useState(false);
    const [mapError, setMapError] = useState("");
    const showFullName = me.showFullName === true;
    const saveMap = async patch => {
          setMapBusy(true); setMapError("");
          try { await onMapSettings(patch); } catch (e) { setMapError(e.message || tr("Impossible d'enregistrer ton choix. Réessaie.", "Couldn't save your choice. Try again.")); }
          setMapBusy(false);
    };
    const setVisibility = v => saveMap({ show: v });
    const initialName = `${me.firstName} ${(me.lastName || "").trim().charAt(0).toUpperCase()}.`;
    const fullName = `${me.firstName} ${me.lastName}`;
    // Message d'information sur la carte, affiché une seule fois (par appareil)
    const noticeKey = `tpo_map_notice_${me.email}`;
    const [showNotice, setShowNotice] = useState(() => !read(noticeKey, false));
    const closeNotice = () => { write(noticeKey, true); setShowNotice(false); };
    const [saved, setSaved] = useState(false);
    const [active, setActive] = useState("apercu");
    // Calculé une seule fois à l'ouverture : les matchs absents de la dernière visite sont « nouveaux »
    const [newIds] = useState(() => {
          const seen = read(seenKey, null);
          return seen ? new Set([...matches, ...secondMatches].filter(m => !seen.includes(m.id)).map(m => m.id)) : new Set();
    });
    useEffect(() => { write(seenKey, [...matches, ...secondMatches].map(m => m.id)); }, [seenKey, matches, secondMatches]);

    useEffect(() => {
          fetch("/api/map").then(r => (r.ok ? r.json() : Promise.reject())).then(d => setCities(d.cities || [])).catch(() => setCities([]));
    }, []);

    // Surligne la section visible dans le menu
    useEffect(() => {
          const els = SECTION_IDS.map(id => document.getElementById(`sec-${id}`)).filter(Boolean);
          if (!("IntersectionObserver" in window) || !els.length) return;
          const obs = new IntersectionObserver(entries => {
                  const vis = entries.filter(e => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
                  if (vis) setActive(vis.target.id.replace("sec-", ""));
          }, { rootMargin: "-100px 0px -55% 0px" });
          els.forEach(el => obs.observe(el));
          return () => obs.disconnect();
    }, []);

    const dest = cur.destination;
    const trip = cur.tripType || "exchange";
    const curMatches = cur.matches;
    // Demandes de connexion reçues (étudiants d'autres destinations)
    const [requests, setRequests] = useState([]);
    useEffect(() => { connectAction(token, { action: "requests" }).then(d => setRequests(d.requests || [])).catch(() => {}); }, [token]);
    // Fil « En direct de la promo » et « Ça m'intéresse »
    const [community, setCommunity] = useState(null);
    useEffect(() => { connectAction(token, { action: "community" }).then(d => setCommunity({ recent: d.recent || [], interests: d.interests || { counts: {}, mine: [] } })).catch(() => setCommunity({ recent: [], interests: { counts: {}, mine: [] } })); }, [token]);
    const toggleInterest = id => {
          const on = !community?.interests?.mine?.includes(id);
          setCommunity(c => ({ ...c, interests: {
                mine: on ? [...c.interests.mine, id] : c.interests.mine.filter(x => x !== id),
                counts: { ...c.interests.counts, [id]: Math.max(0, (c.interests.counts[id] || 0) + (on ? 1 : -1)) },
          } }));
          connectAction(token, { action: "interest", id, on }).catch(() => {});
    };
    const memberBadge = me.memberNumber ? (me.memberNumber <= 200 ? tr(`Membre fondateur n°${me.memberNumber}`, `Founding member #${me.memberNumber}`) : tr(`Membre n°${me.memberNumber}`, `Member #${me.memberNumber}`)) : null;
    const answer = async (r, accept) => {
          try { await connectAction(token, { action: "answer", from: r.uid, accept }); setRequests(list => list.filter(x => x.uid !== r.uid)); }
          catch { /* on laisse la demande affichée */ }
    };
    const curAlumni = cur.alumni || [];
    // Ancien qui revient sur le site : ses « matchs » sont ceux qui partent là où il était
    const iAmAlumni = me.stayEnded === true;
    // Rappel de fin de séjour : rester visible comme ancien ? (une fois, si pas encore accepté)
    const endKey = `tpo_alumni_asked_${me.email}`;
    const nearEnd = (() => { const e = semEnd(me.semester, me.academicYear || 2026); return Date.now() >= e.getTime() - 30 * 864e5; })();
    const [askAlumni, setAskAlumni] = useState(() => !read(endKey, false));
    const showAlumniAsk = askAlumni && !me.alumniOk && nearEnd;
    const answerAlumni = async yes => { write(endKey, true); setAskAlumni(false); if (yes) await saveMap({ alumniOk: true }); };
    const TRIP = { exchange: tr("Échange", "Exchange"), freemover: "Freemover", internship: tr("Stage", "Internship") };
    const city = cityName(dest.city);
    const inCity = useMemo(() => {
          if (!cities) return null;
          return cities.filter(c => c.city === dest.city && c.country === dest.country).reduce((s, c) => s + c.count, 0) || 1;
    }, [cities, dest.city, dest.country]);
    const inCountry = useMemo(() => {
          if (!cities) return null;
          return cities.filter(c => c.country === dest.country).reduce((s, c) => s + c.count, 0) || 1;
    }, [cities, dest.country]);

    const doneCount = CHECKLIST.filter(([k]) => checks[k]).length;
    // « Mon départ » : ouvert à la première visite, fermé ensuite (mémorisé sur l'appareil)
    const departKey = `tpo_depart_seen_${me.email}`;
    const [departOpen, setDepartOpen] = useState(() => !read(departKey, false));
    useEffect(() => { write(departKey, true); }, [departKey]);
    // Arrivée depuis l'accueil ou la barre d'onglets : on va directement à la bonne partie
    useEffect(() => {
          if (!initialSection?.id) return;
          if (initialSection.id === "depart") setDepartOpen(true);
          const t = setTimeout(() => document.getElementById(`sec-${initialSection.id}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 80);
          return () => clearTimeout(t);
    }, [initialSection?.n]);
    const toggle = k => setChecks(c => { const n = { ...c, [k]: !c[k] }; write(checksKey, n); return n; });
    const scrollTo = id => document.getElementById(`sec-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });

    const h2 = { fontFamily: T.serif, fontSize: 28, fontWeight: 700, color: T.text, margin: "0 0 6px", letterSpacing: "-0.03em" };
    const lead = { fontSize: 16, color: T.muted, margin: "0 0 20px", lineHeight: 1.5 };
    const textBtn = { background: "none", border: "none", padding: 0, fontSize: 14, color: T.accent, cursor: "pointer" };
    const section = { scrollMarginTop: 120, paddingBottom: 56, marginBottom: 56, borderBottom: `1px solid ${T.border}` };

    return (
          <div className="tpo-space">
              {/* ── MES MATCHS : l'essentiel, tout de suite ── */}
              <section id="sec-apercu" style={{ minWidth: 0 }}>
                <h1 style={{ fontFamily: T.serif, fontSize: "clamp(34px, 5vw, 48px)", fontWeight: 700, color: T.text, margin: "0 0 18px", letterSpacing: "-0.035em", lineHeight: 1.08 }}>
                  {tr("Bonjour", "Hi")} {me.firstName}
                </h1>

                {showAlumniAsk && (
                  <div style={{ marginBottom: 16, padding: "16px 18px", background: T.navySoft, borderRadius: T.radiusLg }}>
                    <p style={{ margin: "0 0 4px", fontSize: 15, fontWeight: 600, color: T.text }}>
                      {iAmAlumni ? tr(`Ton séjour à ${city} est terminé`, `Your stay in ${city} is over`) : tr(`Ton séjour à ${city} se termine bientôt`, `Your stay in ${city} ends soon`)}
                    </p>
                    <p style={{ margin: "0 0 12px", fontSize: 14, color: T.muted, lineHeight: 1.5 }}>
                      {tr("Reste visible comme ancien : les futurs étudiants pourront te demander conseil sur WhatsApp.", "Stay visible as an alumnus: future students will be able to ask you for advice on WhatsApp.")}
                    </p>
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      <button onClick={() => answerAlumni(true)} disabled={mapBusy} style={{ padding: "9px 16px", background: T.navy, color: "#fff", border: "none", borderRadius: T.radius, fontSize: 14, fontWeight: 500, cursor: "pointer" }}>{tr("Oui, je reste ancien", "Yes, keep me as alumni")}</button>
                      <button onClick={() => answerAlumni(false)} style={{ padding: "9px 16px", background: "transparent", color: T.muted, border: "none", fontSize: 14, cursor: "pointer" }}>{tr("Non merci", "No thanks")}</button>
                    </div>
                  </div>
                )}

                {/* Choix du départ quand il y en a deux */}
                {trips.length > 1 && (
                  <div role="tablist" aria-label={tr("Mes départs", "My trips")} style={{ display: "inline-flex", gap: 4, padding: 4, marginBottom: 16, background: T.bgHover, borderRadius: 99 }}>
                    {trips.map(t => {
                      const on = t.key === cur.key;
                      return (
                        <button key={t.key} role="tab" aria-selected={on} onClick={() => setTripKey(t.key)}
                                style={{ padding: "8px 16px", border: "none", borderRadius: 99, cursor: "pointer", fontSize: 14, fontWeight: on ? 500 : 400, background: on ? T.bgCard : "transparent", color: on ? T.text : T.muted, boxShadow: on ? "0 1px 3px rgba(0,0,0,0.12)" : "none", whiteSpace: "nowrap" }}>
                          {TRIP[t.tripType] || TRIP.exchange} · {cityName(t.destination.city)}
                        </button>
                      );
                    })}
                  </div>
                )}

                <DestinationBanner T={T} me={me} trip={cur} compact badge={memberBadge} stats={[
                  [String(curMatches.length), curMatches.length > 1 ? tr("matchs", "matches") : "match", () => scrollTo("matchs")],
                  ...(curAlumni.length ? [[String(curAlumni.length), curAlumni.length > 1 ? tr("anciens", "alumni") : tr("ancien", "alumnus"), () => scrollTo("anciens")]] : []),
                  ...(timeStat(cur.semester, cur.academicYear) ? [[timeStat(cur.semester, cur.academicYear).value, timeStat(cur.semester, cur.academicYear).label]] : []),
                ]} />
                {!me.secondTrip && (
                  <button onClick={() => { setTripForm("add"); setTimeout(() => document.getElementById("autre-depart")?.scrollIntoView({ behavior: "smooth", block: "start" }), 60); }}
                          style={{ ...textBtn, marginTop: 12, color: T.muted, fontSize: 14 }}>
                    + {trip === "internship" ? tr("Tu pars aussi en échange ? Ajoute-le", "Also going on exchange? Add it") : tr("Tu fais aussi un stage ? Ajoute-le", "Also doing an internship? Add it")}
                  </button>
                )}

                {requests.length > 0 && (
                  <div style={{ marginTop: 20, padding: "16px 18px", border: `1px solid ${T.borderStrong}`, borderRadius: T.radiusLg }}>
                    <p style={{ margin: "0 0 10px", fontSize: 15, fontWeight: 600, color: T.text }}>{tr("Demandes de connexion", "Connection requests")}</p>
                    {requests.map(r => (
                      <div key={r.uid} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 0", borderTop: `1px solid ${T.border}`, flexWrap: "wrap" }}>
                        <Avatar name={r.name} photo={r.photo} size={40} />
                        <div style={{ flex: "1 1 160px", minWidth: 0 }}>
                          <p style={{ margin: 0, fontSize: 15, fontWeight: 500, color: T.text }}>{r.name}</p>
                          <p style={{ margin: "2px 0 0", fontSize: 13, color: T.muted }}>{cityName(r.city)} · {r.school}</p>
                        </div>
                        <LinkedinButton url={r.linkedin} size={34} />
                        <button onClick={() => answer(r, true)} style={{ padding: "8px 14px", background: T.navy, color: "#fff", border: "none", borderRadius: T.radius, fontSize: 14, fontWeight: 500, cursor: "pointer" }}>{tr("Accepter", "Accept")}</button>
                        <button onClick={() => answer(r, false)} style={{ padding: "8px 10px", background: "none", color: T.muted, border: "none", fontSize: 14, cursor: "pointer" }}>{tr("Refuser", "Decline")}</button>
                      </div>
                    ))}
                    <p style={{ margin: "8px 0 0", fontSize: 13, color: T.faint }}>{tr("Si tu acceptes, vous verrez le WhatsApp l'un de l'autre.", "If you accept, you'll see each other's WhatsApp.")}</p>
                  </div>
                )}

                {/* ── Groupe WhatsApp de la ville (ou du continent) ── */}
                {!iAmAlumni && <CityGroup T={T} token={token} dest={dest} />}

                <div id="sec-matchs" style={{ scrollMarginTop: 100, marginTop: 28 }}>
                  <h2 style={h2}>{iAmAlumni ? tr(`Ils partent à ${city}`, `Heading to ${city}`) : tr("Tes matchs", "Your matches")}</h2>
                <p style={lead}>
                  {curMatches.length === 0
                    ? (trip === "exchange"
                        ? tr("Personne d'autre n'est encore inscrit dans ton école. On te prévient dès que quelqu'un te rejoint.", "Nobody else from your school has signed up yet. We'll let you know as soon as someone joins.")
                        : tr(`Personne d'autre n'est encore inscrit à ${dest.city}. On te prévient dès que quelqu'un arrive.`, `Nobody else has signed up in ${city} yet. We'll let you know as soon as someone arrives.`))
                    : trip === "exchange"
                      ? (() => {
                          const sameSchool = curMatches.filter(m => m.destination.school === dest.school).length, others = curMatches.length - sameSchool;
                          return tr(`${sameSchool ? `${sameSchool} étudiant${sameSchool > 1 ? "s" : ""} emlyon à ${dest.school}` : `Personne d'autre à ${dest.school} pour l'instant`}${others ? `, et ${others} autre${others > 1 ? "s" : ""} à ${dest.city}` : ""}.`,
                                    `${sameSchool ? `${sameSchool} emlyon student${sameSchool > 1 ? "s" : ""} at ${dest.school}` : `Nobody else at ${dest.school} for now`}${others ? `, and ${others} more in ${city}` : ""}.`);
                        })()
                      : tr(`${curMatches.length} étudiant${curMatches.length > 1 ? "s" : ""} emlyon à ${dest.city}${trip === "freemover" ? " ou dans ton université" : ""}.`,
                           `${curMatches.length} emlyon student${curMatches.length > 1 ? "s" : ""} in ${city}${trip === "freemover" ? " or at your university" : ""}.`)}
                </p>
                  {curMatches.length > 0 && (
                    <div style={{ borderTop: `1px solid ${T.border}` }}>
                      {[...curMatches].sort((a, b) => newIds.has(b.id) - newIds.has(a.id)).map(s => (
                        <StudentCard key={s.id} student={s} isNew={newIds.has(s.id)} />
                      ))}
                    </div>
                  )}
                  {curAlumni.length > 0 && (
                    <div id="sec-anciens" style={{ scrollMarginTop: 100, marginTop: 32 }}>
                      <h2 style={h2}>{tr(`Anciens à ${city}`, `Alumni in ${city}`)}</h2>
                      <p style={lead}>{trip === "internship" ? tr("Ils y sont déjà allés. Demande-leur conseil : logement, quartiers, bons plans.", "They've already been there. Ask them for advice: housing, neighbourhoods, tips.") : tr("Ils y sont déjà allés. Demande-leur conseil : logement, cours, bons plans.", "They've already been there. Ask them for advice: housing, classes, tips.")}</p>
                      <div style={{ borderTop: `1px solid ${T.border}` }}>
                        {curAlumni.map(s => <StudentCard key={s.id} student={s} />)}
                      </div>
                    </div>
                  )}
                  <div style={{ marginTop: 20 }}>
                    <ShareBar T={T} {...shareProps} />
                  </div>
                </div>
              </section>

              {/* ── PROFIL : une carte compacte à droite ── */}
              <div className="tpo-space-col">
              <aside id="sec-profil" style={{ scrollMarginTop: 100, border: "1px solid rgba(0,0,0,0.05)", boxShadow: "0 1px 2px rgba(0,0,0,0.04), 0 12px 32px rgba(0,0,0,0.06)", borderRadius: T.radiusLg, padding: 20 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12, marginBottom: 12 }}>
                  <h2 style={{ margin: 0, fontSize: 17, fontWeight: 600, color: T.text }}>{tr("Mon profil", "My profile")}</h2>
                  {!editing && <button onClick={() => { setEditing(true); setSaved(false); }} style={textBtn}>{tr("Modifier", "Edit")}</button>}
                </div>
                {saved && !editing && <p style={{ margin: "0 0 10px", fontSize: 13, color: T.green }}>{tr("Modifications enregistrées.", "Changes saved.")}</p>}
                {editing ? (
                  <ProfileForm me={me} onCancel={() => setEditing(false)}
                               onSave={async f => { await onSaveProfile(f); setEditing(false); setSaved(true); }} />
                ) : (() => {
                  const mt = me.tripType || "exchange", md = me.destination;
                  const row = { margin: "0 0 8px", fontSize: 14, color: T.text, lineHeight: 1.5, overflowWrap: "anywhere" };
                  return (
                    <div>
                      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 12 }}>
                        <Avatar name={`${me.firstName} ${me.lastName}`} photo={me.photo} size={52} />
                        <div style={{ minWidth: 0 }}>
                          <p style={{ margin: 0, fontSize: 15, fontWeight: 600, color: T.text }}>{me.firstName} {me.lastName}</p>
                          {me.linkedin
                            ? <a href={me.linkedin} target="_blank" rel="noopener noreferrer" style={{ fontSize: 13, color: "#0A66C2" }}>{tr("Mon LinkedIn", "My LinkedIn")}</a>
                            : <button onClick={() => { setEditing(true); setSaved(false); }} style={{ ...textBtn, fontSize: 13, color: "#0A66C2" }}>+ {tr("Ajouter mon LinkedIn", "Add my LinkedIn")}</button>}
                        </div>
                      </div>
                      {me.linkedinLogin && !me.photo && (
                        <a href="/api/map-visibility?linkedin=start" style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, margin: "0 0 12px", padding: "9px 12px", background: "#0A66C2", color: "#fff", borderRadius: T.radius, fontSize: 14, fontWeight: 500, textDecoration: "none" }}>
                          {tr("Connecter LinkedIn pour ma photo", "Connect LinkedIn for my photo")}
                        </a>
                      )}
                      <p style={row}><span style={{ color: T.muted }}>WhatsApp · </span>{me.whatsapp || "—"}</p>
                      <p style={row}><span style={{ color: T.muted }}>{TRIP[mt]} · </span>{md.school}, {cityName(md.city)}
                        <span style={{ color: T.muted }}> · {periodLabel(me.semester, mt)}</span></p>
                    </div>
                  );
                })()}

                {/* Second départ */}
                <div id="autre-depart" style={{ scrollMarginTop: 100, marginTop: 4 }}>
                  {tripForm ? (
                    <div style={{ marginTop: 12, paddingTop: 16, borderTop: `1px solid ${T.border}` }}>
                      <TripForm trip={tripForm === "edit" ? me.secondTrip : null} defaultType={(me.tripType || "exchange") === "internship" ? "exchange" : "internship"}
                                onCancel={() => setTripForm(false)}
                                onSave={async t => { await onSaveSecondTrip(t); setTripForm(false); setTripKey("second"); }}
                                onRemove={async () => { await onSaveSecondTrip(null); setTripForm(false); setTripKey("main"); }} />
                    </div>
                  ) : me.secondTrip ? (
                    <p style={{ margin: "0 0 8px", fontSize: 14, color: T.text, lineHeight: 1.5 }}>
                      <span style={{ color: T.muted }}>{TRIP[me.secondTrip.tripType]} · </span>{me.secondTrip.destination.school}, {cityName(me.secondTrip.destination.city)}{" "}
                      <button onClick={() => setTripForm("edit")} style={{ ...textBtn, fontSize: 13, color: T.muted }}>{tr("modifier", "edit")}</button>
                    </p>
                  ) : (
                    <button onClick={() => setTripForm("add")} style={{ ...textBtn, fontSize: 14, color: T.muted }}>+ {tr("Ajouter un autre départ", "Add another trip")}</button>
                  )}
                </div>

                {/* Carte : deux cases, sans pavé de texte */}
                <div style={{ marginTop: 16, paddingTop: 16, borderTop: `1px solid ${T.border}`, display: "flex", flexDirection: "column", gap: 10 }}>
                  <label style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 14, color: T.text, cursor: mapBusy ? "default" : "pointer" }}>
                    <input type="checkbox" checked={showOnMap} disabled={mapBusy} onChange={e => setVisibility(e.target.checked)} style={{ width: 17, height: 17, accentColor: T.navy, cursor: "pointer", flexShrink: 0 }} />
                    {tr("Visible sur la carte", "Visible on the map")}
                  </label>
                  <label style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 14, color: T.text, cursor: mapBusy || !showOnMap ? "default" : "pointer", opacity: showOnMap ? 1 : 0.5 }}>
                    <input type="checkbox" checked={showFullName} disabled={mapBusy || !showOnMap} onChange={e => saveMap({ fullName: e.target.checked })} style={{ width: 17, height: 17, accentColor: T.navy, cursor: "pointer", flexShrink: 0 }} />
                    <span>{tr("Nom complet", "Full name")} <span style={{ color: T.muted }}>({showFullName ? fullName : initialName})</span></span>
                  </label>
                                    <label style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 14, color: T.text, cursor: mapBusy ? "default" : "pointer" }}>
                    <input type="checkbox" checked={me.alumniOk === true} disabled={mapBusy} onChange={e => saveMap({ alumniOk: e.target.checked })} style={{ width: 17, height: 17, accentColor: T.navy, cursor: "pointer", flexShrink: 0 }} />
                    {tr("Rester ancien après mon séjour", "Stay as alumni after my stay")}
                  </label>
                  {mapError && <p style={{ margin: 0, fontSize: 13, color: T.red }}>{mapError}</p>}
                </div>

                <div style={{ display: "flex", flexWrap: "wrap", gap: 16, marginTop: 16, paddingTop: 16, borderTop: `1px solid ${T.border}` }}>
                  <button onClick={onLogout} style={{ ...textBtn, fontSize: 13 }}>{tr("Se déconnecter", "Log out")}</button>
                  {!confirmDelete && <button onClick={() => setConfirmDelete(true)} style={{ ...textBtn, fontSize: 13, color: T.muted }}>{tr("Supprimer mon compte", "Delete my account")}</button>}
                  <button onClick={() => go("privacy")} style={{ ...textBtn, fontSize: 13, color: T.muted }}>{tr("Confidentialité", "Privacy")}</button>
                </div>
                {confirmDelete && (
                  <div style={{ marginTop: 14 }}>
                    <p style={{ margin: "0 0 10px", fontSize: 14, color: T.text, lineHeight: 1.5 }}>{tr("Supprimer ton compte ? C'est définitif.", "Delete your account? This can't be undone.")}</p>
                    <div style={{ display: "flex", gap: 8 }}>
                      <button onClick={onDelete} style={{ padding: "8px 14px", background: T.red, color: "#fff", border: "none", borderRadius: T.radius, fontSize: 13, fontWeight: 500, cursor: "pointer" }}>{tr("Supprimer", "Delete")}</button>
                      <button onClick={() => setConfirmDelete(false)} style={{ padding: "8px 14px", background: T.bgCard, color: T.text, border: `1px solid ${T.borderStrong}`, borderRadius: T.radius, fontSize: 13, cursor: "pointer" }}>{tr("Annuler", "Cancel")}</button>
                    </div>
                  </div>
                )}
              </aside>

              {/* ── EN DIRECT DE LA PROMO ── */}
              <div style={{ marginTop: 20, border: "1px solid rgba(0,0,0,0.05)", boxShadow: "0 1px 2px rgba(0,0,0,0.04), 0 12px 32px rgba(0,0,0,0.06)", borderRadius: T.radiusLg, padding: 20 }}>
                <h2 style={{ margin: "0 0 2px", fontSize: 17, fontWeight: 600, color: T.text }}>{tr("En direct d'emlyon", "Live from emlyon")}</h2>
                <p style={{ margin: "0 0 10px", fontSize: 13, color: T.muted }}>{tr("Les derniers inscrits", "Latest sign-ups")}</p>
                {community === null ? (
                  <p style={{ margin: 0, fontSize: 14, color: T.faint }}>{tr("Chargement…", "Loading…")}</p>
                ) : community.recent.length === 0 ? (
                  <p style={{ margin: 0, fontSize: 14, color: T.muted }}>{tr("Rien de nouveau pour l'instant.", "Nothing new yet.")}</p>
                ) : community.recent.slice(0, 5).map((r, i) => (
                  <div key={i} style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10, padding: "9px 0", borderTop: `1px solid ${T.border}`, fontSize: 14 }}>
                    <span style={{ color: T.text, minWidth: 0 }}>
                      <strong style={{ fontWeight: 500 }}>{r.name}</strong>{" "}
                      {r.tripType === "internship" ? tr("part en stage à", "is interning in") : tr("a rejoint", "joined")} {cityName(r.city)}
                    </span>
                    <span style={{ color: T.faint, fontSize: 12, whiteSpace: "nowrap" }}>{timeAgo(r.at)}</span>
                  </div>
                ))}
              </div>

              {/* ── BIENTÔT SUR LE SITE ── */}
              <div style={{ marginTop: 20, border: "1px solid rgba(0,0,0,0.05)", boxShadow: "0 1px 2px rgba(0,0,0,0.04), 0 12px 32px rgba(0,0,0,0.06)", borderRadius: T.radiusLg, padding: 20 }}>
                <h2 style={{ margin: "0 0 2px", fontSize: 17, fontWeight: 600, color: T.text }}>{tr("Bientôt sur le site", "Coming soon")}</h2>
                <p style={{ margin: "0 0 12px", fontSize: 13, color: T.muted }}>{tr("Dis-nous ce qui t'intéresse, on le construit en priorité", "Tell us what you want, we'll build it first")}</p>
                {UPCOMING.map(u => {
                  const on = !!community?.interests?.mine?.includes(u.id);
                  const n = community?.interests?.counts?.[u.id] || 0;
                  return (
                    <div key={u.id} style={{ paddingTop: 12, borderTop: `1px solid ${T.border}` }}>
                      <p style={{ margin: "0 0 4px", fontSize: 15, fontWeight: 500, color: T.text }}>{tr(...u.title)}</p>
                      <p style={{ margin: "0 0 12px", fontSize: 14, color: T.muted, lineHeight: 1.5 }}>{tr(...u.sub)}</p>
                      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                        <button onClick={() => toggleInterest(u.id)} disabled={!community} aria-pressed={on}
                                style={{ padding: "8px 14px", borderRadius: 99, fontSize: 14, cursor: "pointer", background: on ? T.navy : T.bgCard, color: on ? "#fff" : T.text, border: `1px solid ${on ? T.navy : T.borderStrong}` }}>
                          {on ? tr("Ça m'intéresse ✓", "I'm interested ✓") : tr("Ça m'intéresse", "I'm interested")}
                        </button>
                        {n > 0 && <span style={{ fontSize: 13, color: T.faint }}>{n} {n > 1 ? tr("intéressés", "interested") : tr("intéressé", "interested")}</span>}
                      </div>
                    </div>
                  );
                })}
              </div>
              </div>
          </div>
        );
}
