import { useEffect, useMemo, useState } from "react";
import { CITY_PHOTOS } from "./cityPhotos";
import { MapPreview } from "./WorldMap";
import { avatarColor } from "./avatar";
import { waButton, WhatsAppIcon } from "./share";
import { tr, getLang, cityName, countryName, cityEn, inCountry as inCountryLabel } from "./i18n";

// Espace personnel de l'étudiant connecté : un seul endroit, simple et lisible,
// pour retrouver sa destination, ses matchs, sa préparation et son profil.

// Début approximatif de chaque semestre (promo 2026–2027), au mois près
const SEM_START = { fall: new Date(2026, 8, 1), double: new Date(2026, 8, 1), spring: new Date(2027, 0, 1) };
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

function departure(semester, tripType = "exchange", now = new Date()) {
    const start = SEM_START[semester];
    if (!start) return null;
    const label = `${monthName(start.getMonth())} ${start.getFullYear()}`;
    const word = tripType === "internship" ? tr("En stage", "On internship") : tr("En échange", "On exchange");
    if (now >= start) return tr(`${word} depuis ${label}`, `${word} since ${label}`);
    const weeks = Math.max(1, Math.round((start - now) / (7 * 24 * 3600 * 1000)));
    return tr(`Départ en ${label}, dans environ ${weeks} semaine${weeks > 1 ? "s" : ""}`, `Leaving in ${label}, in about ${weeks} week${weeks > 1 ? "s" : ""}`);
}

// Chiffre « temps » affiché dans la bannière : jours sur place, ou compte à rebours
function timeStat(semester, now = new Date()) {
    const start = SEM_START[semester];
    if (!start) return null;
    const days = Math.round((now - start) / 864e5);
    if (days >= 0) return { value: tr(`J+${days + 1}`, `Day ${days + 1}`), label: tr("sur place", "abroad") };
    const w = Math.max(1, Math.round(-days / 7));
    return { value: -days <= 31 ? tr(`J-${-days}`, `${-days} days`) : tr(`${w} sem.`, `${w} wks`), label: tr("avant le départ", "before departure") };
}

const read = (key, fallback) => { try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch { return fallback; } };
const write = (key, v) => { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* stockage indisponible */ } };

// Bannière « Ta destination » avec la photo de la ville (Mon espace et accueil connecté)
export function DestinationBanner({ T, me, trip: tripData = null, stats = null, compact = false }) {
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
                 backgroundImage: photo ? `linear-gradient(90deg, rgba(0,25,49,0.90) 0%, rgba(0,25,49,0.62) 50%, rgba(0,25,49,0.22) 100%), linear-gradient(0deg, rgba(0,25,49,0.55) 0%, rgba(0,25,49,0) 45%), url("${photo.src}")` : "linear-gradient(135deg, #001931 0%, #12355b 100%)",
                 backgroundSize: "cover", backgroundPosition: "center",
               }}>
            <p style={{ margin: "0 0 10px", fontSize: 13, letterSpacing: "0.4px", textTransform: "uppercase", color: "rgba(255,255,255,0.7)" }}>{trip === "internship" ? tr("Ton stage", "Your internship") : trip === "freemover" ? tr("Ta destination · Freemover", "Your destination · Freemover") : tr("Ta destination", "Your destination")}</p>
            <p style={{ margin: "0 0 6px", fontFamily: T.serif, fontWeight: 600, fontSize: compact ? 28 : "clamp(34px, 6vw, 48px)", lineHeight: 1.1, textShadow: "0 1px 12px rgba(0,25,49,0.4)" }}>{cityName(dest.city)}</p>
            <p style={{ margin: "0 0 20px", fontSize: 15, color: "rgba(255,255,255,0.85)" }}>{dest.school}, {countryName(dest.country)}</p>
            <p style={{ margin: 0, fontSize: 14, color: T.gold }}>{departure(t.semester, trip)}</p>
            {stats && stats.length > 0 && (
              <div style={{ marginTop: "auto", paddingTop: 28, display: "flex", flexWrap: "wrap", gap: "clamp(20px, 5vw, 44px)" }}>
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

export default function Dashboard({ T, me, matches, secondMatches = [], StudentCard, ShareBar, ProfileForm, TripForm, shareProps, go, onLogout, onDelete, onSaveProfile, onSaveSecondTrip, onMapSettings, initialSection = null }) {
    // Départs de l'étudiant : le principal, et éventuellement un second (ex. un stage après l'échange)
    const trips = [
          { key: "main", tripType: me.tripType || "exchange", semester: me.semester, destination: me.destination, matches },
          ...(me.secondTrip ? [{ key: "second", ...me.secondTrip, matches: secondMatches }] : []),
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

    const h2 = { fontFamily: T.serif, fontSize: 24, fontWeight: 600, color: T.text, margin: "0 0 6px", letterSpacing: "-0.3px" };
    const lead = { fontSize: 15, color: T.muted, margin: "0 0 20px", lineHeight: 1.6 };
    const textBtn = { background: "none", border: "none", padding: 0, fontSize: 14, color: T.text, cursor: "pointer", textDecoration: "underline", textUnderlineOffset: 3 };
    const section = { scrollMarginTop: 120, paddingBottom: 56, marginBottom: 56, borderBottom: `1px solid ${T.border}` };

    return (
          <div className="tpo-dash">
            <nav className="tpo-dash-nav" aria-label={tr("Sections de mon espace", "Sections of my space")}>
              {sections().map(([id, label]) => (
                <button key={id} onClick={() => scrollTo(id)} aria-current={active === id ? "true" : undefined}
                        style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 12px", border: "none", borderRadius: T.radius, cursor: "pointer", fontSize: 14, fontWeight: active === id ? 500 : 400, background: active === id ? T.bgHover : "transparent", color: active === id ? T.text : T.muted, whiteSpace: "nowrap", textAlign: "left" }}>
                  {label}
                  {id === "matchs" && curMatches.length > 0 && <span style={{ color: T.faint }}>{curMatches.length}</span>}
                </button>
              ))}
            </nav>

            <div style={{ minWidth: 0, maxWidth: 640 }}>
              {/* ── APERÇU ── */}
              <section id="sec-apercu" style={section}>
                <h1 style={{ fontFamily: T.serif, fontSize: "clamp(30px, 4.5vw, 40px)", fontWeight: 600, color: T.text, margin: "0 0 8px", letterSpacing: "-0.6px", lineHeight: 1.15 }}>
                  {tr("Bonjour", "Hi")} {me.firstName}
                </h1>
                <p style={{ ...lead, margin: "0 0 28px" }}>
                  {newIds.size > 0
                    ? <>{tr("Tu as", "You have")} <button onClick={() => scrollTo("matchs")} style={{ ...textBtn, fontSize: 15, color: T.accent }}>{tr(`${newIds.size} nouveau${newIds.size > 1 ? "x" : ""} match${newIds.size > 1 ? "s" : ""}`, `${newIds.size} new match${newIds.size > 1 ? "es" : ""}`)}</button> {tr("depuis ta dernière visite.", "since your last visit.")}</>
                    : curMatches.length > 0
                      ? tr(`${curMatches.length} étudiant${curMatches.length > 1 ? "s" : ""} emlyon ${curMatches.length > 1 ? "partent" : "part"} au même endroit que toi. Dis-leur bonjour.`,
                           `${curMatches.length} emlyon student${curMatches.length > 1 ? "s are" : " is"} going to the same place as you. Say hi.`)
                      : tr("Voici où tu en es.", "Here's where you're at.")}
                </p>

                {showNotice && (
                  <div style={{ marginBottom: 24, padding: "18px 20px", border: `1px solid ${T.borderStrong}`, borderRadius: T.radiusLg }}>
                    <p style={{ margin: "0 0 6px", fontSize: 15, fontWeight: 500, color: T.text }}>{tr("Nouveau : vois qui part où sur la carte", "New: see who's going where on the map")}</p>
                    <p style={{ margin: "0 0 14px", fontSize: 14, color: T.muted, lineHeight: 1.6 }}>
                      {tr("Les étudiants emlyon connectés peuvent voir ton prénom, l'initiale de ton nom, ton école et ton semestre sur la carte. Ton numéro et ton email restent privés.", "Logged-in emlyon students can see your first name, the initial of your last name, your school and your semester on the map. Your number and email stay private.")}
                    </p>
                    <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                      <button onClick={closeNotice} style={{ padding: "9px 16px", background: T.navy, color: "#fff", border: "none", borderRadius: T.radius, fontSize: 14, cursor: "pointer" }}>{tr("J'ai compris", "Got it")}</button>
                      <button onClick={async () => { await saveMap({ fullName: true }); closeNotice(); }} disabled={mapBusy} style={{ padding: "9px 16px", background: T.bgCard, color: T.text, border: `1px solid ${T.borderStrong}`, borderRadius: T.radius, fontSize: 14, cursor: "pointer" }}>{tr("Afficher mon nom complet", "Show my full name")}</button>
                      <button onClick={async () => { await setVisibility(false); closeNotice(); }} disabled={mapBusy} style={{ padding: "9px 16px", background: T.bgCard, color: T.text, border: `1px solid ${T.borderStrong}`, borderRadius: T.radius, fontSize: 14, cursor: "pointer" }}>{tr("Ne pas apparaître", "Don't show me")}</button>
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
                                style={{ padding: "8px 16px", border: "none", borderRadius: 99, cursor: "pointer", fontSize: 14, fontWeight: on ? 500 : 400, background: on ? T.bgCard : "transparent", color: on ? T.text : T.muted, boxShadow: on ? "0 1px 3px rgba(0,25,49,0.12)" : "none", whiteSpace: "nowrap" }}>
                          {TRIP[t.tripType] || TRIP.exchange} · {cityName(t.destination.city)}
                        </button>
                      );
                    })}
                  </div>
                )}

                <DestinationBanner T={T} me={me} trip={cur} stats={[
                  [String(curMatches.length), curMatches.length > 1 ? tr("matchs", "matches") : "match", () => scrollTo("matchs")],
                  ...(inCountry != null ? [[String(cur.key === "main" ? inCountry : Math.max(inCountry, curMatches.length + 1)), `emlyon ${inCountryLabel(dest.country)}`, () => go("map")]] : []),
                  ...(timeStat(cur.semester) ? [[timeStat(cur.semester).value, timeStat(cur.semester).label]] : []),
                ]} />

                {/* Matchs : le geste le plus utile, dire bonjour */}
                <div style={{ marginTop: 16, padding: "20px clamp(16px, 3vw, 24px)", border: `1px solid ${T.border}`, borderRadius: T.radiusLg, display: "flex", flexWrap: "wrap", alignItems: "center", gap: 16 }}>
                  {curMatches.length > 0 ? (
                    <>
                      <div style={{ display: "flex", flexShrink: 0 }}>
                        {curMatches.slice(0, 4).map((m, i) => (
                          <span key={m.id} title={`${m.firstName} ${m.lastName}`}
                                style={{ width: 44, height: 44, borderRadius: "50%", marginLeft: i ? -12 : 0, border: "3px solid #fff", background: avatarColor(m.firstName + m.lastName), color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14, fontWeight: 600 }}>
                            {(m.firstName[0] + m.lastName[0]).toUpperCase()}
                          </span>
                        ))}
                        {curMatches.length > 4 && <span style={{ width: 44, height: 44, borderRadius: "50%", marginLeft: -12, border: "3px solid #fff", background: T.bgHover, color: T.muted, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, fontWeight: 600 }}>+{curMatches.length - 4}</span>}
                      </div>
                      <div style={{ flex: "1 1 200px", minWidth: 0 }}>
                        <p style={{ margin: 0, fontSize: 16, fontWeight: 500, color: T.text }}>
                          {curMatches.slice(0, 2).map(m => m.firstName).join(", ")}{curMatches.length > 2 ? tr(` et ${curMatches.length - 2} autre${curMatches.length > 3 ? "s" : ""}`, ` and ${curMatches.length - 2} other${curMatches.length > 3 ? "s" : ""}`) : ""}
                        </p>
                        <p style={{ margin: "2px 0 0", fontSize: 14, color: T.muted }}>{trip === "internship" ? tr(`En stage à ${city}, comme toi`, `Interning in ${city}, like you`) : tr(`À ${dest.school}, comme toi`, `At ${dest.school}, like you`)}</p>
                      </div>
                      {(() => {
                        const first = curMatches.find(m => m.whatsapp);
                        return first ? (
                          <a href={`https://wa.me/${first.whatsapp.replace(/\D/g, "")}?text=${encodeURIComponent(tr(`Salut ${first.firstName} ! Je t'ai trouvé sur Tu pars où ?, je suis aussi à ${dest.city}.`, `Hi ${first.firstName}! I found you on Tu pars où ?, I'm also in ${cityEn(dest.city)}.`))}`} target="_blank" rel="noopener noreferrer"
                             style={{ ...waButton, padding: "11px 18px", borderRadius: T.radius, fontSize: 14 }}>
                            <WhatsAppIcon size={16} /> {tr("Dire bonjour à", "Say hi to")} {first.firstName}
                          </a>
                        ) : (
                          <button onClick={() => scrollTo("matchs")} style={{ padding: "11px 18px", background: T.navy, color: "#fff", border: "none", borderRadius: T.radius, fontSize: 14, fontWeight: 500, cursor: "pointer" }}>{tr("Voir mes matchs", "See my matches")}</button>
                        );
                      })()}
                    </>
                  ) : (
                    <>
                      <div style={{ flex: "1 1 240px" }}>
                        <p style={{ margin: 0, fontSize: 16, fontWeight: 500, color: T.text }}>{tr(`Tu es le premier à ${city}`, `You're the first in ${city}`)}</p>
                        <p style={{ margin: "2px 0 0", fontSize: 14, color: T.muted }}>{tr("Envoie le lien à ta promo : on te prévient dès que quelqu'un te rejoint.", "Send the link to your class: we'll let you know as soon as someone joins.")}</p>
                      </div>
                      <button onClick={() => scrollTo("matchs")} style={{ padding: "11px 18px", background: T.accent, color: "#fff", border: "none", borderRadius: T.radius, fontSize: 14, fontWeight: 500, cursor: "pointer", whiteSpace: "nowrap" }}>{tr("Inviter des amis", "Invite friends")}</button>
                    </>
                  )}
                </div>

                {/* Deux cartes : prochaine étape + second départ */}
                <div style={{ marginTop: 16, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 16 }}>
                  {(() => {
                    const next = CHECKLIST.find(([k]) => !checks[k]);
                    return (
                      <div style={{ padding: "20px", border: `1px solid ${T.border}`, borderRadius: T.radiusLg, display: "flex", flexDirection: "column" }}>
                        <p style={{ margin: "0 0 4px", fontSize: 13, color: T.muted }}>{tr("Ma préparation", "My preparation")} · {doneCount}/{CHECKLIST.length}</p>
                        <div style={{ height: 6, background: T.bgHover, borderRadius: 3, margin: "8px 0 14px" }}>
                          <div style={{ height: 6, width: `${(doneCount / CHECKLIST.length) * 100}%`, background: T.green, borderRadius: 3, transition: "width 0.3s" }} />
                        </div>
                        {next ? <>
                          <p style={{ margin: "0 0 14px", fontSize: 16, fontWeight: 500, color: T.text }}>{tr("Prochaine étape :", "Next step:")} {(l => l.charAt(0).toLowerCase() + l.slice(1))(checkLabel(next[0]))}</p>
                          <div style={{ display: "flex", gap: 16, alignItems: "center", marginTop: "auto" }}>
                            <button onClick={() => toggle(next[0])} style={{ padding: "9px 14px", background: T.bgCard, color: T.text, border: `1px solid ${T.borderStrong}`, borderRadius: T.radius, fontSize: 14, cursor: "pointer" }}>{tr("C'est fait", "Done")}</button>
                            <button onClick={() => { setDepartOpen(true); scrollTo("depart"); }} style={{ ...textBtn, color: T.muted }}>{tr("Tout voir", "See all")}</button>
                          </div>
                        </> : <p style={{ margin: 0, fontSize: 16, fontWeight: 500, color: T.green }}>{tr("Tout est prêt. Bon voyage !", "All set. Have a great trip!")}</p>}
                      </div>
                    );
                  })()}
                  {me.secondTrip ? (
                    <button onClick={() => setTripKey(cur.key === "main" ? "second" : "main")}
                            style={{ padding: "20px", border: `1px solid ${T.border}`, borderRadius: T.radiusLg, background: T.bgCard, textAlign: "left", cursor: "pointer", display: "flex", flexDirection: "column" }}>
                      {(() => { const o = trips.find(t => t.key !== cur.key); return <>
                        <span style={{ fontSize: 13, color: T.muted }}>{tr("Ton autre départ", "Your other trip")} · {TRIP[o.tripType]}</span>
                        <span style={{ margin: "8px 0 4px", fontFamily: T.serif, fontSize: 22, fontWeight: 600, color: T.text }}>{cityName(o.destination.city)}</span>
                        <span style={{ fontSize: 14, color: T.muted }}>{o.matches.length} {o.matches.length > 1 ? tr("matchs", "matches") : "match"} · {o.destination.school}</span>
                        <span style={{ marginTop: "auto", paddingTop: 14, fontSize: 14, color: T.text, textDecoration: "underline", textUnderlineOffset: 3 }}>{tr("Voir ce départ", "See this trip")}</span>
                      </>; })()}
                    </button>
                  ) : (
                    <button onClick={() => { setTripForm("add"); setTimeout(() => document.getElementById("autre-depart")?.scrollIntoView({ behavior: "smooth", block: "start" }), 60); }}
                            style={{ padding: "20px", border: `1px dashed ${T.borderStrong}`, borderRadius: T.radiusLg, background: T.bgSoft || T.bgHover, textAlign: "left", cursor: "pointer", display: "flex", flexDirection: "column" }}>
                      <span style={{ fontSize: 13, color: T.muted }}>{tr("Un autre départ ?", "Another trip?")}</span>
                      <span style={{ margin: "8px 0 4px", fontSize: 16, fontWeight: 500, color: T.text }}>{trip === "internship" ? tr("Tu pars aussi en échange ?", "Also going on exchange?") : tr("Tu fais aussi un stage à l'étranger ?", "Also doing an internship abroad?")}</span>
                      <span style={{ fontSize: 14, color: T.muted, lineHeight: 1.5 }}>{tr("Ajoute-le pour trouver ceux qui seront dans la même ville que toi.", "Add it to find the people who'll be in the same city as you.")}</span>
                      <span style={{ marginTop: "auto", paddingTop: 14, fontSize: 14, fontWeight: 500, color: T.accent }}>+ {tr("Ajouter un départ", "Add a trip")}</span>
                    </button>
                  )}
                </div>

                <div style={{ marginTop: 16 }}>
                  <MapPreview T={T} onOpen={() => go("map")} />
                </div>
              </section>

              {/* ── MATCHS ── */}
              <section id="sec-matchs" style={section}>
                <h2 style={h2}>{tr("Mes matchs", "My matches")}{trips.length > 1 ? ` · ${city}` : ""}</h2>
                <p style={lead}>
                  {curMatches.length === 0
                    ? (trip === "exchange"
                        ? tr("Personne d'autre n'est encore inscrit dans ton école. On te prévient dès que quelqu'un te rejoint.", "Nobody else from your school has signed up yet. We'll let you know as soon as someone joins.")
                        : tr(`Personne d'autre n'est encore inscrit à ${dest.city}. On te prévient dès que quelqu'un arrive.`, `Nobody else has signed up in ${city} yet. We'll let you know as soon as someone arrives.`))
                    : trip === "exchange"
                      ? (() => {
                          const sameSchool = curMatches.filter(m => m.destination.school === dest.school).length, others = curMatches.length - sameSchool;
                          return tr(`${sameSchool ? `${sameSchool} étudiant${sameSchool > 1 ? "s" : ""} emlyon à ${dest.school}` : `Personne d'autre à ${dest.school} pour l'instant`}${others ? `, et ${others} en stage ou freemover à ${dest.city}` : ""}.`,
                                    `${sameSchool ? `${sameSchool} emlyon student${sameSchool > 1 ? "s" : ""} at ${dest.school}` : `Nobody else at ${dest.school} for now`}${others ? `, and ${others} on internship or freemover in ${city}` : ""}.`);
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
                {trips.length > 1 && (
                  <button onClick={() => { setTripKey(cur.key === "main" ? "second" : "main"); scrollTo("apercu"); }} style={{ ...textBtn, marginTop: 16 }}>
                    {tr("Voir mes matchs à", "See my matches in")} {cityName(trips.find(t => t.key !== cur.key).destination.city)}
                  </button>
                )}
                <div style={{ marginTop: 32 }}>
                  <ShareBar T={T} {...shareProps} />
                </div>
              </section>

              {/* ── DÉPART ── */}
              <section id="sec-depart" style={section}>
                <button onClick={() => setDepartOpen(o => !o)} aria-expanded={departOpen} aria-controls="depart-list"
                        style={{ width: "100%", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, background: "none", border: "none", padding: 0, cursor: "pointer", textAlign: "left" }}>
                  <h2 style={{ ...h2, margin: 0 }}>{tr("Mon départ", "My departure")}</h2>
                  <span style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 14, color: T.muted }}>
                    {doneCount} / {CHECKLIST.length}
                    <span aria-hidden="true" style={{ display: "inline-block", width: 9, height: 9, borderRight: `2px solid ${T.muted}`, borderBottom: `2px solid ${T.muted}`, transform: departOpen ? "rotate(225deg) translate(-2px,-2px)" : "rotate(45deg)", transition: "transform 0.2s" }} />
                  </span>
                </button>
                {departOpen && <>
                <p style={{ ...lead, marginTop: 6 }}>{tr("Les étapes à ne pas oublier. Coche-les au fur et à mesure.", "The steps not to forget. Tick them off as you go.")}</p>
                <div id="depart-list" style={{ borderTop: `1px solid ${T.border}` }}>
                  {CHECKLIST.map(([k, label]) => {
                    const on = !!checks[k];
                    return (
                      <label key={k} style={{ display: "flex", alignItems: "center", gap: 14, padding: "14px 0", cursor: "pointer", borderBottom: `1px solid ${T.border}` }}>
                        <input type="checkbox" checked={on} onChange={() => toggle(k)} style={{ width: 18, height: 18, accentColor: T.navy, cursor: "pointer", flexShrink: 0 }} />
                        <span style={{ fontSize: 15, color: on ? T.faint : T.text, textDecoration: on ? "line-through" : "none" }}>{checkLabel(k)}</span>
                      </label>
                    );
                  })}
                </div>
                <p style={{ fontSize: 13, color: T.faint, margin: "12px 0 0" }}>{tr("Enregistré sur cet appareil.", "Saved on this device.")}</p>
                </>}
              </section>

              {/* ── PROFIL ── */}
              <section id="sec-profil" style={{ ...section, borderBottom: "none", marginBottom: 0, paddingBottom: 0 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12 }}>
                  <h2 style={h2}>{tr("Mon profil", "My profile")}</h2>
                  {!editing && <button onClick={() => { setEditing(true); setSaved(false); }} style={textBtn}>{tr("Modifier", "Edit")}</button>}
                </div>
                <p style={lead}>
                  {editing ? tr("Modifie tes informations puis enregistre.", "Edit your details, then save.") : tr("Ce que tes matchs voient de toi. Ton email n'est jamais affiché.", "What your matches see about you. Your email is never shown.")}
                  {saved && !editing && <span style={{ color: T.green }}> {tr("Modifications enregistrées.", "Changes saved.")}</span>}
                </p>
                {editing ? (
                  <ProfileForm me={me} onCancel={() => setEditing(false)}
                               onSave={async f => { await onSaveProfile(f); setEditing(false); setSaved(true); }} />
                ) : (
                <dl style={{ margin: 0, borderTop: `1px solid ${T.border}` }}>
                  {(() => { const mt = me.tripType || "exchange", md = me.destination; return [
                    [tr("Nom", "Name"), `${me.firstName} ${me.lastName}`],
                    ["Type", TRIP[mt]],
                    [mt === "internship" ? tr("Entreprise", "Company") : "Destination", `${md.school}, ${cityName(md.city)} (${countryName(md.country)})`],
                    ["Email", me.email],
                    ["WhatsApp", me.whatsapp || "—"],
                    [mt === "internship" ? tr("Période", "Period") : tr("Semestre", "Semester"), mt !== "exchange" && me.semester === "double" ? tr("Année complète (2026–2027)", "Full year (2026–2027)") : SEM_FULL[me.semester] || me.semester],
                    [tr("Je cherche", "Looking for"), (me.lookingFor || []).map(lf => LOOKING[lf] || lf).join(", ") || "—"],
                  ]; })().map(([label, value]) => (
                    <div key={label} className="tpo-row" style={{ padding: "14px 0", borderBottom: `1px solid ${T.border}` }}>
                      <dt style={{ fontSize: 14, color: T.muted }}>{label}</dt>
                      <dd style={{ margin: 0, fontSize: 15, color: T.text, overflowWrap: "anywhere" }}>{value}</dd>
                    </div>
                  ))}
                </dl>
                )}

                {/* Second départ */}
                <div id="autre-depart" style={{ marginTop: 32, scrollMarginTop: 120 }}>
                  <h3 style={{ margin: "0 0 4px", fontSize: 16, fontWeight: 600, color: T.text }}>{tr("Autre départ", "Other trip")}</h3>
                  {tripForm ? (
                    <div style={{ marginTop: 16 }}>
                      <TripForm trip={tripForm === "edit" ? me.secondTrip : null} defaultType={(me.tripType || "exchange") === "internship" ? "exchange" : "internship"}
                                onCancel={() => setTripForm(false)}
                                onSave={async t => { await onSaveSecondTrip(t); setTripForm(false); setTripKey("second"); }}
                                onRemove={async () => { await onSaveSecondTrip(null); setTripForm(false); setTripKey("main"); }} />
                    </div>
                  ) : me.secondTrip ? (
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, padding: "14px 0", borderBottom: `1px solid ${T.border}` }}>
                      <span style={{ fontSize: 15, color: T.text }}>{TRIP[me.secondTrip.tripType]} · {me.secondTrip.destination.school}, {cityName(me.secondTrip.destination.city)}</span>
                      <button onClick={() => setTripForm("edit")} style={textBtn}>{tr("Modifier", "Edit")}</button>
                    </div>
                  ) : (
                    <>
                      <p style={{ margin: "0 0 12px", fontSize: 14, color: T.muted, lineHeight: 1.6 }}>{tr("Tu fais un échange et un stage ? Ajoute ton second départ pour avoir aussi des matchs là-bas.", "Doing both an exchange and an internship? Add your second trip to get matches there too.")}</p>
                      <button onClick={() => setTripForm("add")} style={{ padding: "10px 16px", background: T.bgCard, color: T.text, border: `1px solid ${T.borderStrong}`, borderRadius: T.radius, fontSize: 14, cursor: "pointer" }}>+ {tr("Ajouter un départ", "Add a trip")}</button>
                    </>
                  )}
                </div>

                <div style={{ marginTop: 32, padding: "18px 20px", border: `1px solid ${T.border}`, borderRadius: T.radiusLg }}>
                  <label style={{ display: "flex", alignItems: "flex-start", gap: 12, cursor: mapBusy ? "default" : "pointer" }}>
                    <input type="checkbox" checked={showOnMap} disabled={mapBusy} onChange={e => setVisibility(e.target.checked)} style={{ width: 18, height: 18, marginTop: 2, accentColor: T.navy, cursor: "pointer", flexShrink: 0 }} />
                    <span>
                      <span style={{ display: "block", fontSize: 15, fontWeight: 500, color: T.text }}>{tr("Apparaître sur la carte", "Appear on the map")}</span>
                      <span style={{ display: "block", fontSize: 14, color: T.muted, lineHeight: 1.6, marginTop: 2 }}>
                        {tr("Les étudiants emlyon connectés voient ton prénom, l'initiale de ton nom, ton université ou entreprise et ton semestre.", "Logged-in emlyon students see your first name, the initial of your last name, your university or company and your semester.")}
                      </span>
                    </span>
                  </label>
                  <label style={{ display: "flex", alignItems: "flex-start", gap: 12, marginTop: 16, paddingTop: 16, borderTop: `1px solid ${T.border}`, cursor: mapBusy || !showOnMap ? "default" : "pointer", opacity: showOnMap ? 1 : 0.5 }}>
                    <input type="checkbox" checked={showFullName} disabled={mapBusy || !showOnMap} onChange={e => saveMap({ fullName: e.target.checked })} style={{ width: 18, height: 18, marginTop: 2, accentColor: T.navy, cursor: "pointer", flexShrink: 0 }} />
                    <span>
                      <span style={{ display: "block", fontSize: 15, fontWeight: 500, color: T.text }}>{tr("Afficher mon nom de famille en entier", "Show my full last name")}</span>
                      <span style={{ display: "block", fontSize: 14, color: T.muted, lineHeight: 1.6, marginTop: 2 }}>
                        {tr("Pour qu'on te retrouve plus facilement. Tu apparais comme", "So people can find you more easily. You appear as")} {tr("«", "\u201c")} {showFullName ? fullName : initialName} {tr("».", "\u201d.")}
                      </span>
                    </span>
                  </label>
                  {mapError && <p style={{ margin: "10px 0 0", fontSize: 14, color: T.red }}>{mapError}</p>}
                </div>

                <div style={{ display: "flex", flexWrap: "wrap", gap: 24, marginTop: 32 }}>
                  <button onClick={onLogout} style={textBtn}>{tr("Se déconnecter", "Log out")}</button>
                  {!confirmDelete && <button onClick={() => setConfirmDelete(true)} style={{ ...textBtn, color: T.muted }}>{tr("Supprimer mon inscription", "Delete my registration")}</button>}
                  <button onClick={() => go("privacy")} style={{ ...textBtn, color: T.muted }}>{tr("Confidentialité", "Privacy")}</button>
                </div>
                {confirmDelete && (
                  <div style={{ marginTop: 20, padding: "18px 20px", border: `1px solid ${T.borderStrong}`, borderRadius: T.radiusLg }}>
                    <p style={{ margin: "0 0 14px", fontSize: 15, color: T.text, lineHeight: 1.6 }}>{tr("Supprimer ton inscription ? Tes matchs ne te verront plus. C'est définitif.", "Delete your registration? Your matches won't see you anymore. This can't be undone.")}</p>
                    <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                      <button onClick={onDelete} style={{ padding: "10px 16px", background: T.red, color: "#fff", border: "none", borderRadius: T.radius, fontSize: 14, fontWeight: 500, cursor: "pointer" }}>{tr("Supprimer", "Delete")}</button>
                      <button onClick={() => setConfirmDelete(false)} style={{ padding: "10px 16px", background: T.bgCard, color: T.text, border: `1px solid ${T.borderStrong}`, borderRadius: T.radius, fontSize: 14, cursor: "pointer" }}>{tr("Annuler", "Cancel")}</button>
                    </div>
                  </div>
                )}
              </section>
            </div>
          </div>
        );
}
