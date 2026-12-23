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
// Groupe WhatsApp de la ville : WhatsApp ne laisse pas un site créer un groupe, donc le premier étudiant
// le crée dans l'application et colle le lien d'invitation ; les autres le rejoignent en un clic.
function CityGroup({ T, token, dest, year }) {
    const [state, setState] = useState(null); // null = chargement ; { link, mine, unavailable }
    const [open, setOpen] = useState(false);
    const [link, setLink] = useState("");
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState("");
    const [copied, setCopied] = useState(false);
    useEffect(() => {
          setState(null); setOpen(false); setErr("");
          connectAction(token, { action: "group", city: dest.city, country: dest.country }).then(setState).catch(() => setState({ link: null, mine: false }));
    }, [token, dest.city, dest.country]);
    const city = cityName(dest.city);
    const groupName = `emlyon · ${city} ${yearLabel(year)}`;
    const save = async () => {
          setBusy(true); setErr("");
          try { const d = await connectAction(token, { action: "set-group", city: dest.city, country: dest.country, link }); setState(d); setOpen(false); setLink(""); }
          catch (e) { setErr(e.message || tr("Impossible d'enregistrer le lien. Réessaie.", "Couldn't save the link. Try again.")); }
          setBusy(false);
    };
    const copyName = () => { navigator.clipboard?.writeText(groupName).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1800); }).catch(() => {}); };
    const pill = dark => ({ display: "inline-flex", alignItems: "center", gap: 8, padding: "11px 20px", borderRadius: 99, border: "none", fontSize: 15, fontWeight: 600, cursor: "pointer", textDecoration: "none", background: dark ? T.accent : T.bgHover, color: dark ? T.accentFg : T.text });
    if (!state || state.unavailable) return null;
    return (
          <div className="tpo-group">
            <div className="tpo-group-row">
              <span className="tpo-group-icon" aria-hidden="true"><WhatsAppIcon size={24} /></span>
              <div style={{ flex: "1 1 240px", minWidth: 0 }}>
                <p style={{ margin: 0, fontSize: 17, fontWeight: 700, color: T.text }}>{tr(`Le groupe WhatsApp de ${dest.city}`, `The ${city} WhatsApp group`)}</p>
                <p style={{ margin: "2px 0 0", fontSize: 15, color: T.muted }}>
                  {state.link
                    ? tr(`Tous les étudiants emlyon à ${dest.city} en ${yearLabel(year)}.`, `All emlyon students in ${city} in ${yearLabel(year)}.`)
                    : tr("Il n'existe pas encore. Crée-le : tous ceux qui partent ici pourront le rejoindre.", "It doesn't exist yet. Create it: everyone going here will be able to join.")}
                </p>
              </div>
              {state.link
                ? <a href={state.link} target="_blank" rel="noopener noreferrer" style={{ ...waButton, padding: "11px 20px", borderRadius: 99, fontSize: 15 }}><WhatsAppIcon size={17} />{tr("Rejoindre le groupe", "Join the group")}</a>
                : !open && <button onClick={() => setOpen(true)} style={pill(true)}>{tr("Créer le groupe", "Create the group")}</button>}
            </div>
            {state.link && state.mine && !open && (
              <button onClick={() => { setOpen(true); setLink(state.link); }} style={{ background: "none", border: "none", padding: 0, marginTop: 10, fontSize: 14, color: T.muted, textDecoration: "underline", textUnderlineOffset: 3, cursor: "pointer" }}>
                {tr("Tu as créé ce groupe · changer le lien", "You created this group · change the link")}
              </button>
            )}
            {open && (
              <div style={{ marginTop: 18 }}>
                {!state.link && (
                  <ol className="tpo-steps">
                    <li>{tr("Dans WhatsApp, crée un groupe appelé", "In WhatsApp, create a group called")} <strong>{groupName}</strong> <button onClick={copyName} style={{ background: "none", border: "none", padding: 0, fontSize: 14, color: T.muted, textDecoration: "underline", textUnderlineOffset: 3, cursor: "pointer" }}>{copied ? tr("copié", "copied") : tr("copier le nom", "copy the name")}</button></li>
                    <li>{tr("Dans les infos du groupe, touche « Inviter via un lien », puis « Copier le lien ».", "In the group info, tap \u201cInvite via link\u201d, then \u201cCopy link\u201d.")}</li>
                    <li>{tr("Colle le lien ici : les autres étudiants pourront rejoindre le groupe.", "Paste the link here: other students will be able to join.")}</li>
                  </ol>
                )}
                <form onSubmit={e => { e.preventDefault(); save(); }} style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                  <input value={link} onChange={e => setLink(e.target.value)} placeholder="https://chat.whatsapp.com/…" inputMode="url" autoComplete="off"
                         aria-label={tr("Lien d'invitation du groupe", "Group invite link")}
                         style={{ flex: "1 1 260px", height: 48, padding: "0 18px", borderRadius: 99, border: `1px solid ${T.borderStrong}`, fontSize: 15, background: T.bgCard, color: T.text }} />
                  <button type="submit" disabled={busy || !link.trim()} style={{ ...pill(true), opacity: busy || !link.trim() ? 0.5 : 1 }}>{busy ? tr("Enregistrement…", "Saving…") : tr("Enregistrer", "Save")}</button>
                  <button type="button" onClick={() => { setOpen(false); setErr(""); }} style={{ ...pill(false), background: "transparent", color: T.muted }}>{tr("Annuler", "Cancel")}</button>
                </form>
                {err && <p style={{ margin: "10px 0 0", fontSize: 14, color: T.red }}>{err}</p>}
              </div>
            )}
          </div>
    );
}

export function DestinationBanner({ T, me, trip: tripData = null, stats = null, compact = false, badge = null }) {
    const t = tripData || me;
    const dest = t.destination;
    const trip = t.tripType || "exchange";
    const photo = CITY_PHOTOS[dest.city] || null;
    const kind = trip === "internship" ? tr("Ton stage", "Your internship") : trip === "freemover" ? tr("Ton départ en freemover", "Your freemover trip") : tr("Ton échange", "Your exchange");
    return (
          <div>
            {photo && (
              <div style={{ position: "relative" }}>
                <img src={photo.src} alt="" style={{ width: "100%", height: compact ? "clamp(210px, 30vw, 320px)" : 300, objectFit: "cover", borderRadius: T.radiusLg, display: "block" }} />
                <a href={photo.page} target="_blank" rel="noopener noreferrer" style={{ display: "block", marginTop: 4, fontSize: 12, color: T.faint, textDecoration: "none", textAlign: "right" }}>
                  {tr("Photo :", "Photo:")} {photo.author} ({photo.license})
                </a>
              </div>
            )}
            <p style={{ margin: "14px 0 4px", fontSize: 34, fontWeight: 800, letterSpacing: "-0.03em", lineHeight: 1.1, color: T.text }}>{cityName(dest.city)}</p>
            <p style={{ margin: 0, fontSize: 16, color: T.text }}>{dest.school}, {countryName(dest.country)}</p>
            <p style={{ margin: "4px 0 0", fontSize: 15, color: T.muted }}>{kind}. {departure(t.semester, trip, t.academicYear || me.academicYear || 2026)}.{badge ? ` ${badge}.` : ""}</p>
            {stats && stats.length > 0 && (
              <p style={{ margin: "10px 0 0", display: "flex", flexWrap: "wrap", gap: "4px 22px", fontSize: 15, color: T.text }}>
                {stats.map(([value, label, onClick]) => onClick
                  ? <button key={label} onClick={onClick} className="tpo-link" style={{ background: "none", border: "none", padding: 0, font: "inherit", color: T.text, cursor: "pointer" }}><strong>{value}</strong> {label}</button>
                  : <span key={label}><strong>{value}</strong> {label}</span>)}
              </p>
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

    const h2 = { fontSize: "clamp(22px, 3vw, 28px)", fontWeight: 700, letterSpacing: "-0.02em", color: T.text, margin: "0 0 6px" };
    const lead = { fontSize: 16, color: T.muted, margin: "0 0 22px", lineHeight: 1.55 };
    const textBtn = { background: "none", border: "none", padding: 0, fontSize: 15, color: T.text, cursor: "pointer" };
    const pillBtn = (dark) => ({ padding: "11px 20px", borderRadius: 99, border: "none", fontSize: 15, fontWeight: 600, cursor: "pointer", background: dark ? T.accent : T.bgHover, color: dark ? T.accentFg : T.text });
    const section = { scrollMarginTop: 100, marginTop: "clamp(44px, 6vw, 64px)" };
    const photo = CITY_PHOTOS[dest.city] || null;
    const ts = timeStat(cur.semester, cur.academicYear);
        const glance = [
          [String(curMatches.length), curMatches.length > 1 ? tr("matchs", "matches") : "match", () => scrollTo("matchs")],
          ...(ts ? [[ts.value, ts.label]] : []),
          ...(inCity ? [[String(inCity), tr(`étudiant${inCity > 1 ? "s" : ""} emlyon à ${dest.city}`, `emlyon student${inCity > 1 ? "s" : ""} in ${city}`)]] : []),
    ];
    const check = (checked, onChange, label, disabled = false) => (
          <label className="tpo-switch" style={{ opacity: disabled ? 0.45 : 1 }}>
            <input type="checkbox" checked={checked} disabled={mapBusy || disabled} onChange={e => onChange(e.target.checked)} />
            <span>{label}</span>
          </label>
    );

    return (
          <div className="tpo-me">
              {/* ── En haut : bonjour, et le départ en une phrase ── */}
              <section id="sec-apercu" style={{ textAlign: "center" }}>
                <h1 style={{ fontSize: "clamp(32px, 5vw, 48px)", fontWeight: 800, letterSpacing: "-0.04em", lineHeight: 1.04, color: T.text, margin: "0 0 8px" }}>
                  {tr("Bonjour", "Hi")} {me.firstName}
                </h1>
                <p style={{ fontSize: "clamp(16px, 2vw, 18px)", color: T.muted, margin: "0 auto", maxWidth: 620, textWrap: "balance" }}>
                  {dest.school}{departure(cur.semester, trip, cur.academicYear) ? ` · ${departure(cur.semester, trip, cur.academicYear)}` : ""}
                </p>
                {trips.length > 1 && (
                  <div className="tpo-seg" role="tablist" aria-label={tr("Mes départs", "My trips")} style={{ marginTop: 22, marginBottom: 0 }}>
                    {trips.map(t => (
                      <button key={t.key} role="tab" aria-selected={t.key === cur.key} aria-pressed={t.key === cur.key} onClick={() => setTripKey(t.key)}>
                        {TRIP[t.tripType] || TRIP.exchange} · {cityName(t.destination.city)}
                      </button>
                    ))}
                  </div>
                )}
              </section>

              {/* Messages qui demandent une réponse */}
              {showAlumniAsk && (
                <div className="tpo-note">
                  <p style={{ margin: 0, flex: "1 1 280px", fontSize: 15, color: T.text, lineHeight: 1.5 }}>
                    <strong style={{ fontWeight: 600 }}>{iAmAlumni ? tr(`Ton séjour à ${city} est terminé.`, `Your stay in ${city} is over.`) : tr(`Ton séjour à ${city} se termine bientôt.`, `Your stay in ${city} ends soon.`)}</strong>{" "}
                    {tr("Reste visible pour conseiller les prochains.", "Stay visible to advise the next students.")}
                  </p>
                  <div style={{ display: "flex", gap: 6 }}>
                    <button onClick={() => answerAlumni(true)} disabled={mapBusy} style={pillBtn(true)}>{tr("Je reste ancien", "Stay as alumni")}</button>
                    <button onClick={() => answerAlumni(false)} style={{ ...pillBtn(false), background: "transparent", color: T.muted }}>{tr("Non merci", "No thanks")}</button>
                  </div>
                </div>
              )}
              {requests.length > 0 && (
                <div className="tpo-note" style={{ display: "block" }}>
                  <p style={{ margin: "0 0 6px", fontSize: 15, fontWeight: 600, color: T.text }}>{tr("Demandes de connexion", "Connection requests")}</p>
                  {requests.map(r => (
                    <div key={r.uid} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 0", flexWrap: "wrap" }}>
                      <Avatar name={r.name} photo={r.photo} size={40} />
                      <div style={{ flex: "1 1 160px", minWidth: 0 }}>
                        <p style={{ margin: 0, fontSize: 15, fontWeight: 600, color: T.text }}>{r.name}</p>
                        <p style={{ margin: 0, fontSize: 14, color: T.muted }}>{cityName(r.city)}, {r.school}</p>
                      </div>
                      <LinkedinButton url={r.linkedin} size={34} />
                      <button onClick={() => answer(r, true)} style={pillBtn(true)}>{tr("Accepter", "Accept")}</button>
                      <button onClick={() => answer(r, false)} style={{ ...pillBtn(false), background: "transparent", color: T.muted }}>{tr("Refuser", "Decline")}</button>
                    </div>
                  ))}
                  <p style={{ margin: "4px 0 0", fontSize: 13, color: T.faint }}>{tr("Si tu acceptes, vous verrez le WhatsApp l'un de l'autre.", "If you accept, you'll see each other's WhatsApp.")}</p>
                </div>
              )}

              {/* ── Vue d'ensemble : la ville en photo, et les chiffres utiles à côté ── */}
              <div className="tpo-glance">
                <div>
                  {photo
                    ? <img src={photo.src} alt="" style={{ width: "100%", aspectRatio: "16 / 9", objectFit: "cover", borderRadius: T.radiusLg, display: "block" }} />
                    : <div style={{ aspectRatio: "16 / 9", borderRadius: T.radiusLg, background: T.bgHover }} />}
                  {photo && <a href={photo.page} target="_blank" rel="noopener noreferrer" style={{ display: "block", marginTop: 6, fontSize: 12, color: T.faint, textDecoration: "none" }}>{tr("Photo :", "Photo:")} {photo.author} ({photo.license})</a>}
                </div>
                <div>
                  <p style={{ margin: 0, fontSize: "clamp(40px, 5.5vw, 56px)", fontWeight: 800, letterSpacing: "-0.04em", lineHeight: 1, color: T.text }}>{city}</p>
                  <p style={{ margin: "8px 0 0", fontSize: 17, color: T.muted }}>{countryName(dest.country)}{memberBadge ? ` · ${memberBadge}` : ""}</p>
                  <div className="tpo-stats">
                    {glance.map(([value, label, onClick]) => (
                      <button key={label} type="button" onClick={onClick} disabled={!onClick} style={{ cursor: onClick ? "pointer" : "default" }}>
                        <strong>{value}</strong><span>{label}</span>
                      </button>
                    ))}
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
                    <button onClick={() => scrollTo("matchs")} style={pillBtn(true)}>{tr("Voir mes matchs", "See my matches")}</button>
                    <button onClick={() => go("map")} style={pillBtn(false)}>{tr("Voir la carte", "See the map")}</button>
                  </div>
                  {!me.secondTrip && !tripForm && (
                    <button onClick={() => { setTripForm("add"); setTimeout(() => document.getElementById("autre-depart")?.scrollIntoView({ behavior: "smooth", block: "start" }), 60); }}
                            style={{ ...textBtn, marginTop: 20, fontSize: 14, color: T.muted }}>
                      + {trip === "internship" ? tr("Tu pars aussi en échange ? Ajoute-le", "Also going on exchange? Add it") : tr("Tu fais aussi un stage ? Ajoute-le", "Also doing an internship? Add it")}
                    </button>
                  )}
                </div>
              </div>

              {/* ── Groupe WhatsApp de la ville ── */}
              {!iAmAlumni && <CityGroup T={T} token={token} dest={dest} year={cur.academicYear} />}

              {/* ── Matchs : en tuiles, comme les villes de l'accueil ── */}
              <section id="sec-matchs" style={section}>
                <h2 style={h2}>{iAmAlumni ? tr(`Ils partent à ${city}`, `Heading to ${city}`) : tr("Tes matchs", "Your matches")}</h2>
                <p style={lead}>
                  {curMatches.length === 0
                    ? (trip === "exchange"
                        ? tr("Personne d'autre n'est encore inscrit dans ton école. On te prévient dès que quelqu'un te rejoint.", "Nobody else from your school has signed up yet. We'll let you know as soon as someone joins.")
                        : tr(`Personne d'autre n'est encore inscrit à ${dest.city}. On te prévient dès que quelqu'un arrive.`, `Nobody else has signed up in ${city} yet. We'll let you know as soon as someone arrives.`))
                    : tr("Écris-leur sur WhatsApp avant de partir.", "Message them on WhatsApp before you leave.")}
                </p>
                {curMatches.length > 0 && (
                  <div className="tpo-people">
                    {[...curMatches].sort((a, b) => newIds.has(b.id) - newIds.has(a.id)).map(s => <StudentCard key={s.id} student={s} isNew={newIds.has(s.id)} tile />)}
                  </div>
                )}
                {curAlumni.length > 0 && (
                  <div id="sec-anciens" style={{ scrollMarginTop: 100, marginTop: 40 }}>
                    <h3 style={{ ...h2, fontSize: 20 }}>{tr(`Anciens à ${city}`, `Alumni in ${city}`)}</h3>
                    <p style={lead}>{tr("Ils y sont déjà allés : demande-leur conseil.", "They've already been there: ask them for advice.")}</p>
                    <div className="tpo-people">{curAlumni.map(s => <StudentCard key={s.id} student={s} tile />)}</div>
                  </div>
                )}
                <div style={{ marginTop: 32 }}><ShareBar T={T} {...shareProps} /></div>
              </section>

              {/* ── Profil et réglages : discrets, tout en bas ── */}
              <section id="sec-profil" style={{ ...section, paddingTop: "clamp(40px, 6vw, 56px)", borderTop: `1px solid ${T.border}` }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12 }}>
                  <h2 style={h2}>{tr("Mon profil", "My profile")}</h2>
                  {!editing && <button onClick={() => { setEditing(true); setSaved(false); }} style={{ ...textBtn, textDecoration: "underline", textUnderlineOffset: 3 }}>{tr("Modifier", "Edit")}</button>}
                </div>
                {saved && !editing && <p style={{ margin: "0 0 10px", fontSize: 14, color: T.green }}>{tr("Modifications enregistrées.", "Changes saved.")}</p>}
                {editing ? (
                  <div style={{ maxWidth: 560, marginTop: 16 }}>
                    <ProfileForm me={me} onCancel={() => setEditing(false)} onSave={async f => { await onSaveProfile(f); setEditing(false); setSaved(true); }} />
                  </div>
                ) : (
                  <div className="tpo-profile">
                    <div style={{ display: "flex", alignItems: "center", gap: 14, minWidth: 0 }}>
                      <Avatar name={fullName} photo={me.photo} size={56} />
                      <div style={{ minWidth: 0 }}>
                        <p style={{ margin: 0, fontSize: 17, fontWeight: 600, color: T.text }}>{fullName}</p>
                        <p style={{ margin: "2px 0 0", fontSize: 15, color: T.muted }}>
                          {me.whatsapp || "—"}{" · "}
                          {me.linkedin
                            ? <a href={me.linkedin} target="_blank" rel="noopener noreferrer" style={{ color: T.text }}>LinkedIn</a>
                            : <button onClick={() => { setEditing(true); setSaved(false); }} style={{ ...textBtn, color: T.muted, textDecoration: "underline", textUnderlineOffset: 3 }}>{tr("ajouter LinkedIn", "add LinkedIn")}</button>}
                        </p>
                      </div>
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                      {check(showOnMap, setVisibility, tr("Visible sur la carte", "Visible on the map"))}
                      {check(showFullName, v => saveMap({ fullName: v }), <>{tr("Nom complet", "Full name")} <span style={{ color: T.faint }}>({showFullName ? fullName : initialName})</span></>, !showOnMap)}
                      {check(me.alumniOk === true, v => saveMap({ alumniOk: v }), tr("Rester ancien après mon séjour", "Stay as alumni after my stay"))}
                      {mapError && <p style={{ margin: 0, fontSize: 13, color: T.red }}>{mapError}</p>}
                    </div>
                  </div>
                )}
                {me.linkedinLogin && !me.photo && !editing && (
                  <a href="/api/map-visibility?linkedin=start" style={{ display: "inline-block", marginTop: 16, fontSize: 15, color: T.text }}>{tr("Connecter LinkedIn pour ma photo", "Connect LinkedIn for my photo")}</a>
                )}

                {/* Second départ */}
                <div id="autre-depart" style={{ scrollMarginTop: 100, marginTop: 24 }}>
                  {tripForm ? (
                    <div style={{ maxWidth: 560 }}>
                      <TripForm trip={tripForm === "edit" ? me.secondTrip : null} defaultType={(me.tripType || "exchange") === "internship" ? "exchange" : "internship"}
                                onCancel={() => setTripForm(false)}
                                onSave={async t => { await onSaveSecondTrip(t); setTripForm(false); setTripKey("second"); }}
                                onRemove={async () => { await onSaveSecondTrip(null); setTripForm(false); setTripKey("main"); }} />
                    </div>
                  ) : me.secondTrip ? (
                    <p style={{ margin: 0, fontSize: 15, color: T.text }}>
                      <span style={{ color: T.muted }}>{tr("Autre départ :", "Other trip:")} </span>{TRIP[me.secondTrip.tripType]}, {me.secondTrip.destination.school}, {cityName(me.secondTrip.destination.city)}{" "}
                      <button onClick={() => setTripForm("edit")} style={{ ...textBtn, color: T.muted, textDecoration: "underline", textUnderlineOffset: 3 }}>{tr("modifier", "edit")}</button>
                    </p>
                  ) : null}
                </div>

                <div style={{ display: "flex", flexWrap: "wrap", gap: "10px 22px", marginTop: 32, fontSize: 14 }}>
                  <button onClick={onLogout} style={{ ...textBtn, fontSize: 14 }}>{tr("Se déconnecter", "Log out")}</button>
                  <button onClick={() => go("privacy")} style={{ ...textBtn, fontSize: 14, color: T.muted }}>{tr("Confidentialité", "Privacy")}</button>
                  {!confirmDelete && <button onClick={() => setConfirmDelete(true)} style={{ ...textBtn, fontSize: 14, color: T.muted }}>{tr("Supprimer mon compte", "Delete my account")}</button>}
                </div>
                {confirmDelete && (
                  <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10, marginTop: 14 }}>
                    <span style={{ fontSize: 15, color: T.text }}>{tr("Supprimer ton compte ? C'est définitif.", "Delete your account? This can't be undone.")}</span>
                    <button onClick={onDelete} style={{ ...pillBtn(true), background: T.red }}>{tr("Supprimer", "Delete")}</button>
                    <button onClick={() => setConfirmDelete(false)} style={pillBtn(false)}>{tr("Annuler", "Cancel")}</button>
                  </div>
                )}

                {/* Idées à venir : une ligne, sans bloc */}
                {UPCOMING.map(u => {
                  const on = !!community?.interests?.mine?.includes(u.id);
                  const n = community?.interests?.counts?.[u.id] || 0;
                  return (
                    <div key={u.id} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "10px 16px", marginTop: 40, padding: "18px 22px", borderRadius: T.radiusLg, background: T.bgSoft }}>
                      <p style={{ margin: 0, flex: "1 1 260px", fontSize: 15, color: T.text }}>
                        <strong style={{ fontWeight: 600 }}>{tr("Bientôt :", "Coming soon:")} {tr(...u.title).toLowerCase()}</strong>{n > 0 ? <span style={{ color: T.muted }}> · {n} {n > 1 ? tr("intéressés", "interested") : tr("intéressé", "interested")}</span> : null}
                      </p>
                      <button onClick={() => toggleInterest(u.id)} disabled={!community} aria-pressed={on} style={pillBtn(on)}>
                        {on ? tr("Ça m'intéresse ✓", "I'm interested ✓") : tr("Ça m'intéresse", "I'm interested")}
                      </button>
                    </div>
                  );
                })}
              </section>
          </div>
        );
}
