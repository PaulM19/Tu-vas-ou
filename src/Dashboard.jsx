import { useEffect, useMemo, useState } from "react";
import { CITY_PHOTOS } from "./cityPhotos";
import { MapPreview } from "./WorldMap";
import { avatarColor } from "./avatar";

// Espace personnel de l'étudiant connecté : un seul endroit, simple et lisible,
// pour retrouver sa destination, ses matchs, sa préparation et son profil.

// Début approximatif de chaque semestre (promo 2026–2027), au mois près
const SEM_START = { fall: new Date(2026, 8, 1), double: new Date(2026, 8, 1), spring: new Date(2027, 0, 1) };
const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const SEM_FULL = { fall: "Fall (sept. – déc. 2026)", spring: "Spring (janv. – juin 2027)", double: "Double diplôme (2026–2027)" };
const LOOKING = { coloc: "Une coloc", amis: "Des amis", conseils: "Des conseils", activites: "Des activités" };

// Checklist de préparation, gardée sur l'appareil
const CHECKLIST = [
    ["learning", "Learning agreement validé"],
    ["logement", "Logement trouvé"],
    ["visa", "Visa ou titre de séjour, si besoin"],
    ["assurance", "Assurance santé à l'étranger"],
    ["billet", "Billet aller réservé"],
    ["banque", "Carte bancaire sans frais à l'étranger"],
    ["matchs", "Prendre contact avec mes matchs"],
];

const SECTIONS = [["apercu", "Aperçu"], ["matchs", "Mes matchs"], ["depart", "Mon départ"], ["profil", "Mon profil"]];

const TRIP_WORD = { exchange: "En échange", freemover: "En échange", internship: "En stage" };
function departure(semester, tripType = "exchange", now = new Date()) {
    const start = SEM_START[semester];
    if (!start) return null;
    const label = `${MONTHS[start.getMonth()]} ${start.getFullYear()}`;
    if (now >= start) return `${TRIP_WORD[tripType] || "En échange"} depuis ${label}`;
    const weeks = Math.max(1, Math.round((start - now) / (7 * 24 * 3600 * 1000)));
    return `Départ en ${label}, dans environ ${weeks} semaine${weeks > 1 ? "s" : ""}`;
}

// Chiffre « temps » affiché dans la bannière : jours sur place, ou compte à rebours
function timeStat(semester, now = new Date()) {
    const start = SEM_START[semester];
    if (!start) return null;
    const days = Math.round((now - start) / 864e5);
    if (days >= 0) return { value: `J+${days + 1}`, label: "sur place" };
    const w = Math.max(1, Math.round(-days / 7));
    return { value: -days <= 31 ? `J-${-days}` : `${w} sem.`, label: "avant le départ" };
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
            <p style={{ margin: "0 0 10px", fontSize: 13, letterSpacing: "0.4px", textTransform: "uppercase", color: "rgba(255,255,255,0.7)" }}>{trip === "internship" ? "Ton stage" : trip === "freemover" ? "Ta destination · Freemover" : "Ta destination"}</p>
            <p style={{ margin: "0 0 6px", fontFamily: T.serif, fontWeight: 600, fontSize: compact ? 28 : "clamp(34px, 6vw, 48px)", lineHeight: 1.1, textShadow: "0 1px 12px rgba(0,25,49,0.4)" }}>{dest.city}</p>
            <p style={{ margin: "0 0 20px", fontSize: 15, color: "rgba(255,255,255,0.85)" }}>{dest.school}, {dest.country}</p>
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
                Photo : {photo.author} · {photo.license}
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
          try { await onMapSettings(patch); } catch (e) { setMapError(e.message || "Impossible d'enregistrer ton choix. Réessaie."); }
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
          const els = SECTIONS.map(([id]) => document.getElementById(`sec-${id}`)).filter(Boolean);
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
    const TRIP = { exchange: "Échange", freemover: "Freemover", internship: "Stage" };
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
            <nav className="tpo-dash-nav" aria-label="Sections de mon espace">
              {SECTIONS.map(([id, label]) => (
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
                  Bonjour {me.firstName}
                </h1>
                <p style={{ ...lead, margin: "0 0 28px" }}>
                  {newIds.size > 0
                    ? <>Tu as <button onClick={() => scrollTo("matchs")} style={{ ...textBtn, fontSize: 15, color: T.accent }}>{newIds.size} nouveau{newIds.size > 1 ? "x" : ""} match{newIds.size > 1 ? "s" : ""}</button> depuis ta dernière visite.</>
                    : curMatches.length > 0
                      ? <>{curMatches.length} étudiant{curMatches.length > 1 ? "s" : ""} emlyon {curMatches.length > 1 ? "partent" : "part"} au même endroit que toi. Dis-leur bonjour.</>
                      : "Voici où tu en es."}
                </p>

                {showNotice && (
                  <div style={{ marginBottom: 24, padding: "18px 20px", border: `1px solid ${T.borderStrong}`, borderRadius: T.radiusLg }}>
                    <p style={{ margin: "0 0 6px", fontSize: 15, fontWeight: 500, color: T.text }}>Nouveau : vois qui part où sur la carte</p>
                    <p style={{ margin: "0 0 14px", fontSize: 14, color: T.muted, lineHeight: 1.6 }}>
                      Les étudiants emlyon connectés peuvent voir ton prénom, l'initiale de ton nom, ton école et ton semestre sur la carte. Ton numéro et ton email restent privés.
                    </p>
                    <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                      <button onClick={closeNotice} style={{ padding: "9px 16px", background: T.navy, color: "#fff", border: "none", borderRadius: T.radius, fontSize: 14, cursor: "pointer" }}>J'ai compris</button>
                      <button onClick={async () => { await saveMap({ fullName: true }); closeNotice(); }} disabled={mapBusy} style={{ padding: "9px 16px", background: T.bgCard, color: T.text, border: `1px solid ${T.borderStrong}`, borderRadius: T.radius, fontSize: 14, cursor: "pointer" }}>Afficher mon nom complet</button>
                      <button onClick={async () => { await setVisibility(false); closeNotice(); }} disabled={mapBusy} style={{ padding: "9px 16px", background: T.bgCard, color: T.text, border: `1px solid ${T.borderStrong}`, borderRadius: T.radius, fontSize: 14, cursor: "pointer" }}>Ne pas apparaître</button>
                    </div>
                  </div>
                )}

                {/* Choix du départ quand il y en a deux */}
                {trips.length > 1 && (
                  <div role="tablist" aria-label="Mes départs" style={{ display: "inline-flex", gap: 4, padding: 4, marginBottom: 16, background: T.bgHover, borderRadius: 99 }}>
                    {trips.map(t => {
                      const on = t.key === cur.key;
                      return (
                        <button key={t.key} role="tab" aria-selected={on} onClick={() => setTripKey(t.key)}
                                style={{ padding: "8px 16px", border: "none", borderRadius: 99, cursor: "pointer", fontSize: 14, fontWeight: on ? 500 : 400, background: on ? T.bgCard : "transparent", color: on ? T.text : T.muted, boxShadow: on ? "0 1px 3px rgba(0,25,49,0.12)" : "none", whiteSpace: "nowrap" }}>
                          {TRIP[t.tripType] || "Échange"} · {t.destination.city}
                        </button>
                      );
                    })}
                  </div>
                )}

                <DestinationBanner T={T} me={me} trip={cur} stats={[
                  [String(curMatches.length), `match${curMatches.length > 1 ? "s" : ""}`, () => scrollTo("matchs")],
                  ...(inCountry != null ? [[String(cur.key === "main" ? inCountry : Math.max(inCountry, curMatches.length + 1)), `emlyon en ${dest.country}`, () => go("map")]] : []),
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
                          {curMatches.slice(0, 2).map(m => m.firstName).join(", ")}{curMatches.length > 2 ? ` et ${curMatches.length - 2} autre${curMatches.length > 3 ? "s" : ""}` : ""}
                        </p>
                        <p style={{ margin: "2px 0 0", fontSize: 14, color: T.muted }}>{trip === "internship" ? `En stage à ${dest.city}, comme toi` : `À ${dest.school}, comme toi`}</p>
                      </div>
                      {(() => {
                        const first = curMatches.find(m => m.whatsapp);
                        return first ? (
                          <a href={`https://wa.me/${first.whatsapp.replace(/\D/g, "")}?text=${encodeURIComponent(`Salut ${first.firstName} ! Je t'ai trouvé sur Tu pars où ?, je suis aussi à ${dest.city}.`)}`} target="_blank" rel="noopener noreferrer"
                             style={{ padding: "11px 18px", background: T.accent, color: "#fff", borderRadius: T.radius, fontSize: 14, fontWeight: 500, textDecoration: "none", whiteSpace: "nowrap" }}>
                            Dire bonjour à {first.firstName}
                          </a>
                        ) : (
                          <button onClick={() => scrollTo("matchs")} style={{ padding: "11px 18px", background: T.navy, color: "#fff", border: "none", borderRadius: T.radius, fontSize: 14, fontWeight: 500, cursor: "pointer" }}>Voir mes matchs</button>
                        );
                      })()}
                    </>
                  ) : (
                    <>
                      <div style={{ flex: "1 1 240px" }}>
                        <p style={{ margin: 0, fontSize: 16, fontWeight: 500, color: T.text }}>Tu es le premier à {dest.city}</p>
                        <p style={{ margin: "2px 0 0", fontSize: 14, color: T.muted }}>Envoie le lien à ta promo : on te prévient dès que quelqu'un te rejoint.</p>
                      </div>
                      <button onClick={() => scrollTo("matchs")} style={{ padding: "11px 18px", background: T.accent, color: "#fff", border: "none", borderRadius: T.radius, fontSize: 14, fontWeight: 500, cursor: "pointer", whiteSpace: "nowrap" }}>Inviter des amis</button>
                    </>
                  )}
                </div>

                {/* Deux cartes : prochaine étape + second départ */}
                <div style={{ marginTop: 16, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 16 }}>
                  {(() => {
                    const next = CHECKLIST.find(([k]) => !checks[k]);
                    return (
                      <div style={{ padding: "20px", border: `1px solid ${T.border}`, borderRadius: T.radiusLg, display: "flex", flexDirection: "column" }}>
                        <p style={{ margin: "0 0 4px", fontSize: 13, color: T.muted }}>Ma préparation · {doneCount}/{CHECKLIST.length}</p>
                        <div style={{ height: 6, background: T.bgHover, borderRadius: 3, margin: "8px 0 14px" }}>
                          <div style={{ height: 6, width: `${(doneCount / CHECKLIST.length) * 100}%`, background: T.green, borderRadius: 3, transition: "width 0.3s" }} />
                        </div>
                        {next ? <>
                          <p style={{ margin: "0 0 14px", fontSize: 16, fontWeight: 500, color: T.text }}>Prochaine étape : {next[1].charAt(0).toLowerCase() + next[1].slice(1)}</p>
                          <div style={{ display: "flex", gap: 16, alignItems: "center", marginTop: "auto" }}>
                            <button onClick={() => toggle(next[0])} style={{ padding: "9px 14px", background: T.bgCard, color: T.text, border: `1px solid ${T.borderStrong}`, borderRadius: T.radius, fontSize: 14, cursor: "pointer" }}>C'est fait</button>
                            <button onClick={() => { setDepartOpen(true); scrollTo("depart"); }} style={{ ...textBtn, color: T.muted }}>Tout voir</button>
                          </div>
                        </> : <p style={{ margin: 0, fontSize: 16, fontWeight: 500, color: T.green }}>Tout est prêt. Bon voyage !</p>}
                      </div>
                    );
                  })()}
                  {me.secondTrip ? (
                    <button onClick={() => setTripKey(cur.key === "main" ? "second" : "main")}
                            style={{ padding: "20px", border: `1px solid ${T.border}`, borderRadius: T.radiusLg, background: T.bgCard, textAlign: "left", cursor: "pointer", display: "flex", flexDirection: "column" }}>
                      {(() => { const o = trips.find(t => t.key !== cur.key); return <>
                        <span style={{ fontSize: 13, color: T.muted }}>Ton autre départ · {TRIP[o.tripType]}</span>
                        <span style={{ margin: "8px 0 4px", fontFamily: T.serif, fontSize: 22, fontWeight: 600, color: T.text }}>{o.destination.city}</span>
                        <span style={{ fontSize: 14, color: T.muted }}>{o.matches.length} match{o.matches.length > 1 ? "s" : ""} · {o.destination.school}</span>
                        <span style={{ marginTop: "auto", paddingTop: 14, fontSize: 14, color: T.text, textDecoration: "underline", textUnderlineOffset: 3 }}>Voir ce départ</span>
                      </>; })()}
                    </button>
                  ) : (
                    <button onClick={() => { setTripForm("add"); setTimeout(() => document.getElementById("autre-depart")?.scrollIntoView({ behavior: "smooth", block: "start" }), 60); }}
                            style={{ padding: "20px", border: `1px dashed ${T.borderStrong}`, borderRadius: T.radiusLg, background: T.bgSoft || T.bgHover, textAlign: "left", cursor: "pointer", display: "flex", flexDirection: "column" }}>
                      <span style={{ fontSize: 13, color: T.muted }}>Un autre départ ?</span>
                      <span style={{ margin: "8px 0 4px", fontSize: 16, fontWeight: 500, color: T.text }}>{trip === "internship" ? "Tu pars aussi en échange ?" : "Tu fais aussi un stage à l'étranger ?"}</span>
                      <span style={{ fontSize: 14, color: T.muted, lineHeight: 1.5 }}>Ajoute-le pour trouver ceux qui seront dans la même ville que toi.</span>
                      <span style={{ marginTop: "auto", paddingTop: 14, fontSize: 14, fontWeight: 500, color: T.accent }}>+ Ajouter un départ</span>
                    </button>
                  )}
                </div>

                <div style={{ marginTop: 16 }}>
                  <MapPreview T={T} onOpen={() => go("map")} />
                </div>
              </section>

              {/* ── MATCHS ── */}
              <section id="sec-matchs" style={section}>
                <h2 style={h2}>Mes matchs{trips.length > 1 ? ` · ${dest.city}` : ""}</h2>
                <p style={lead}>
                  {curMatches.length === 0
                    ? (trip === "exchange"
                        ? "Personne d'autre n'est encore inscrit dans ton école. On te prévient dès que quelqu'un te rejoint."
                        : `Personne d'autre n'est encore inscrit à ${dest.city}. On te prévient dès que quelqu'un arrive.`)
                    : trip === "exchange"
                      ? (() => {
                          const sameSchool = curMatches.filter(m => m.destination.school === dest.school).length, others = curMatches.length - sameSchool;
                          return `${sameSchool ? `${sameSchool} étudiant${sameSchool > 1 ? "s" : ""} emlyon à ${dest.school}` : `Personne d'autre à ${dest.school} pour l'instant`}${others ? `, et ${others} en stage ou freemover à ${dest.city}` : ""}.`;
                        })()
                      : `${curMatches.length} étudiant${curMatches.length > 1 ? "s" : ""} emlyon à ${dest.city}${trip === "freemover" ? " ou dans ton université" : ""}.`}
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
                    Voir mes matchs à {trips.find(t => t.key !== cur.key).destination.city}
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
                  <h2 style={{ ...h2, margin: 0 }}>Mon départ</h2>
                  <span style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 14, color: T.muted }}>
                    {doneCount} / {CHECKLIST.length}
                    <span aria-hidden="true" style={{ display: "inline-block", width: 9, height: 9, borderRight: `2px solid ${T.muted}`, borderBottom: `2px solid ${T.muted}`, transform: departOpen ? "rotate(225deg) translate(-2px,-2px)" : "rotate(45deg)", transition: "transform 0.2s" }} />
                  </span>
                </button>
                {departOpen && <>
                <p style={{ ...lead, marginTop: 6 }}>Les étapes à ne pas oublier. Coche-les au fur et à mesure.</p>
                <div id="depart-list" style={{ borderTop: `1px solid ${T.border}` }}>
                  {CHECKLIST.map(([k, label]) => {
                    const on = !!checks[k];
                    return (
                      <label key={k} style={{ display: "flex", alignItems: "center", gap: 14, padding: "14px 0", cursor: "pointer", borderBottom: `1px solid ${T.border}` }}>
                        <input type="checkbox" checked={on} onChange={() => toggle(k)} style={{ width: 18, height: 18, accentColor: T.navy, cursor: "pointer", flexShrink: 0 }} />
                        <span style={{ fontSize: 15, color: on ? T.faint : T.text, textDecoration: on ? "line-through" : "none" }}>{label}</span>
                      </label>
                    );
                  })}
                </div>
                <p style={{ fontSize: 13, color: T.faint, margin: "12px 0 0" }}>Enregistré sur cet appareil.</p>
                </>}
              </section>

              {/* ── PROFIL ── */}
              <section id="sec-profil" style={{ ...section, borderBottom: "none", marginBottom: 0, paddingBottom: 0 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12 }}>
                  <h2 style={h2}>Mon profil</h2>
                  {!editing && <button onClick={() => { setEditing(true); setSaved(false); }} style={textBtn}>Modifier</button>}
                </div>
                <p style={lead}>
                  {editing ? "Modifie tes informations puis enregistre." : "Ce que tes matchs voient de toi. Ton email n'est jamais affiché."}
                  {saved && !editing && <span style={{ color: T.green }}> Modifications enregistrées.</span>}
                </p>
                {editing ? (
                  <ProfileForm me={me} onCancel={() => setEditing(false)}
                               onSave={async f => { await onSaveProfile(f); setEditing(false); setSaved(true); }} />
                ) : (
                <dl style={{ margin: 0, borderTop: `1px solid ${T.border}` }}>
                  {(() => { const mt = me.tripType || "exchange", md = me.destination; return [
                    ["Nom", `${me.firstName} ${me.lastName}`],
                    ["Type", TRIP[mt]],
                    [mt === "internship" ? "Entreprise" : "Destination", `${md.school}, ${md.city} (${md.country})`],
                    ["Email", me.email],
                    ["WhatsApp", me.whatsapp || "—"],
                    [mt === "internship" ? "Période" : "Semestre", mt !== "exchange" && me.semester === "double" ? "Année complète (2026–2027)" : SEM_FULL[me.semester] || me.semester],
                    ["Je cherche", (me.lookingFor || []).map(lf => LOOKING[lf] || lf).join(", ") || "—"],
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
                  <h3 style={{ margin: "0 0 4px", fontSize: 16, fontWeight: 600, color: T.text }}>Autre départ</h3>
                  {tripForm ? (
                    <div style={{ marginTop: 16 }}>
                      <TripForm trip={tripForm === "edit" ? me.secondTrip : null} defaultType={(me.tripType || "exchange") === "internship" ? "exchange" : "internship"}
                                onCancel={() => setTripForm(false)}
                                onSave={async t => { await onSaveSecondTrip(t); setTripForm(false); setTripKey("second"); }}
                                onRemove={async () => { await onSaveSecondTrip(null); setTripForm(false); setTripKey("main"); }} />
                    </div>
                  ) : me.secondTrip ? (
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, padding: "14px 0", borderBottom: `1px solid ${T.border}` }}>
                      <span style={{ fontSize: 15, color: T.text }}>{TRIP[me.secondTrip.tripType]} · {me.secondTrip.destination.school}, {me.secondTrip.destination.city}</span>
                      <button onClick={() => setTripForm("edit")} style={textBtn}>Modifier</button>
                    </div>
                  ) : (
                    <>
                      <p style={{ margin: "0 0 12px", fontSize: 14, color: T.muted, lineHeight: 1.6 }}>Tu fais un échange et un stage ? Ajoute ton second départ pour avoir aussi des matchs là-bas.</p>
                      <button onClick={() => setTripForm("add")} style={{ padding: "10px 16px", background: T.bgCard, color: T.text, border: `1px solid ${T.borderStrong}`, borderRadius: T.radius, fontSize: 14, cursor: "pointer" }}>+ Ajouter un départ</button>
                    </>
                  )}
                </div>

                <div style={{ marginTop: 32, padding: "18px 20px", border: `1px solid ${T.border}`, borderRadius: T.radiusLg }}>
                  <label style={{ display: "flex", alignItems: "flex-start", gap: 12, cursor: mapBusy ? "default" : "pointer" }}>
                    <input type="checkbox" checked={showOnMap} disabled={mapBusy} onChange={e => setVisibility(e.target.checked)} style={{ width: 18, height: 18, marginTop: 2, accentColor: T.navy, cursor: "pointer", flexShrink: 0 }} />
                    <span>
                      <span style={{ display: "block", fontSize: 15, fontWeight: 500, color: T.text }}>Apparaître sur la carte</span>
                      <span style={{ display: "block", fontSize: 14, color: T.muted, lineHeight: 1.6, marginTop: 2 }}>
                        Les étudiants emlyon connectés voient ton prénom, l'initiale de ton nom, ton université ou entreprise et ton semestre.
                      </span>
                    </span>
                  </label>
                  <label style={{ display: "flex", alignItems: "flex-start", gap: 12, marginTop: 16, paddingTop: 16, borderTop: `1px solid ${T.border}`, cursor: mapBusy || !showOnMap ? "default" : "pointer", opacity: showOnMap ? 1 : 0.5 }}>
                    <input type="checkbox" checked={showFullName} disabled={mapBusy || !showOnMap} onChange={e => saveMap({ fullName: e.target.checked })} style={{ width: 18, height: 18, marginTop: 2, accentColor: T.navy, cursor: "pointer", flexShrink: 0 }} />
                    <span>
                      <span style={{ display: "block", fontSize: 15, fontWeight: 500, color: T.text }}>Afficher mon nom de famille en entier</span>
                      <span style={{ display: "block", fontSize: 14, color: T.muted, lineHeight: 1.6, marginTop: 2 }}>
                        Pour qu'on te retrouve plus facilement. Tu apparais comme « {showFullName ? fullName : initialName} ».
                      </span>
                    </span>
                  </label>
                  {mapError && <p style={{ margin: "10px 0 0", fontSize: 14, color: T.red }}>{mapError}</p>}
                </div>

                <div style={{ display: "flex", flexWrap: "wrap", gap: 24, marginTop: 32 }}>
                  <button onClick={onLogout} style={textBtn}>Se déconnecter</button>
                  {!confirmDelete && <button onClick={() => setConfirmDelete(true)} style={{ ...textBtn, color: T.muted }}>Supprimer mon inscription</button>}
                  <button onClick={() => go("privacy")} style={{ ...textBtn, color: T.muted }}>Confidentialité</button>
                </div>
                {confirmDelete && (
                  <div style={{ marginTop: 20, padding: "18px 20px", border: `1px solid ${T.borderStrong}`, borderRadius: T.radiusLg }}>
                    <p style={{ margin: "0 0 14px", fontSize: 15, color: T.text, lineHeight: 1.6 }}>Supprimer ton inscription ? Tes matchs ne te verront plus. C'est définitif.</p>
                    <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                      <button onClick={onDelete} style={{ padding: "10px 16px", background: T.red, color: "#fff", border: "none", borderRadius: T.radius, fontSize: 14, fontWeight: 500, cursor: "pointer" }}>Supprimer</button>
                      <button onClick={() => setConfirmDelete(false)} style={{ padding: "10px 16px", background: T.bgCard, color: T.text, border: `1px solid ${T.borderStrong}`, borderRadius: T.radius, fontSize: 14, cursor: "pointer" }}>Annuler</button>
                    </div>
                  </div>
                )}
              </section>
            </div>
          </div>
        );
}
