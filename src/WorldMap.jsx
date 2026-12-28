import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MAP_W, MAP_H, CITY_POS } from "./mapData";
import { ShareBar, SITE_URL, mapMessage, waButton, WhatsAppIcon } from "./share";
import { Avatar, LinkedinButton } from "./Avatar";
import { tr, cityName, countryName, periodLabel } from "./i18n";
import { CITY_PHOTOS } from "./cityPhotos";

// Une ville n'apparaît que si au moins MIN_SHOW étudiants y partent (avec le filtre de semestre choisi).
// À 1, toutes les villes sont visibles. Passer à 2 masque les villes où un étudiant est seul
// (28 villes sur 58 au 14/10/2026). L'étudiant connecté voit toujours sa propre destination.
const MIN_SHOW = 1;

// Projection « Natural Earth », la même que celle du fond de carte (mapData.js) :
// permet de placer une ville hors liste des partenaires (stage, freemover) à partir de sa latitude / longitude.
function project(lat, lng) {
  const p = (lat * Math.PI) / 180, l = (lng * Math.PI) / 180, p2 = p * p, p4 = p2 * p2;
  const x = l * (0.8707 - 0.131979 * p2 + p4 * (-0.013791 + p4 * (0.003971 * p2 - 0.001529 * p4)));
  const y = p * (1.007226 + p2 * (0.015085 + p4 * (-0.044475 + 0.028874 * p2 - 0.005916 * p4)));
  return [500 + 185 * x, 255.07 - 185 * y];
}
const CONT_EN = { "Amérique du Nord": "North America", "Amérique du Sud": "South America", "Océanie": "Oceania", "Europe": "Europe", "Asie": "Asia", "Afrique": "Africa" };
const contName = n => tr(n, CONT_EN[n] || n);
// Continent approximatif à partir des coordonnées (pour la répartition « Par continent »)
function continentOf(lat, lng) {
  if (lng < -30) return lat > 13 ? "Amérique du Nord" : "Amérique du Sud";
  if (lat < -10 && lng > 110) return "Océanie";
  if (lat >= 35 && lng < 60) return "Europe";
  if (lng < 52 && lat < 35) return lng > 34 && lat > 12 ? "Asie" : "Afrique";
  return "Asie";
}
// Inverse de project() : position sur la carte -> latitude / longitude (pour le globe)
function unproject(x, y) {
  const X = (x - 500) / 185, Y = (255.07 - y) / 185;
  let p = Y;
  for (let i = 0; i < 25; i++) {
    const p2 = p * p, p4 = p2 * p2;
    const f = p * (1.007226 + p2 * (0.015085 + p4 * (-0.044475 + 0.028874 * p2 - 0.005916 * p4))) - Y;
    const d = 1.007226 + p2 * (0.045255 + p4 * (-0.311325 + 0.259866 * p2 - 0.065076 * p4));
    p -= f / d;
    if (Math.abs(f) < 1e-9) break;
  }
  const p2 = p * p, p4 = p2 * p2;
  const l = X / (0.8707 - 0.131979 * p2 + p4 * (-0.013791 + p4 * (0.003971 * p2 - 0.001529 * p4)));
  return [(l * 180) / Math.PI, (p * 180) / Math.PI];
}
function cityLngLat(c) {
  if (c.lat != null && c.lng != null) return [c.lng, c.lat];
  const pos = CITY_POS[c.city];
  return pos ? unproject(pos[0], pos[1]) : null;
}

// Le globe n'est chargé qu'à l'ouverture du plein écran
const Globe = lazy(() => import("./Globe"));

// Position d'une ville : liste des partenaires, sinon coordonnées enregistrées
export function cityPos(c) {
  if (CITY_POS[c.city]) return CITY_POS[c.city];
  if (c.lat != null && c.lng != null) return [...project(c.lat, c.lng), continentOf(c.lat, c.lng)];
  return null;
}

const RED = "#0071e3"; // bleu des actions (style Apple)
const MINE = "#1d1d1f"; // bleu marine emlyon : couleur de "ta destination"
const OCEAN = "#0a0a0a"; // fond autour de l'image satellite
// Image satellite NASA (domaine public) reprojetée dans la même projection que la carte (repère 1000 x 438)
const EARTH_FLAT = "/earth-flat.jpg";

// Cadrages de la carte : x, y, largeur, hauteur (dans le repère de mapData)
const VIEWS = {
  monde: { get label() { return tr("Monde", "World"); }, box: [0, 0, MAP_W, MAP_H] },
  europe: { label: "Europe", box: [398, 38, 256, 112] },
};

const MIN_W = MAP_W / 14; // zoom maximum (≈ x14)
const RATIO = MAP_H / MAP_W;

// Garde le cadrage dans les limites de la carte
function clampBox([x, y, w]) {
  w = Math.min(MAP_W, Math.max(MIN_W, w));
  const h = w * RATIO;
  x = Math.min(MAP_W - w, Math.max(0, x));
  y = Math.min(MAP_H - h, Math.max(0, y));
  return [x, y, w, h];
}

// Cadre une zone [x, y, w, h] en respectant les proportions de la carte
function fitBox([x, y, w, h]) {
  const W = Math.max(w, h / RATIO);
  return clampBox([x + w / 2 - W / 2, y + h / 2 - (W * RATIO) / 2, W]);
}

const semesters = () => [
  ["all", tr("Tous", "All")],
  ["fall", "Fall"],
  ["spring", "Spring"],
  ["double", tr("Double diplôme", "Double degree")],
];

// myDest : { city, country } de l'étudiant connecté (ou null)
export default function WorldMap({ T, onBack, myDest = null, backLabel = "← Retour", token = null, onLogin = null, me = null, onMapSettings = null }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(null);
  const [box, setBox] = useState(VIEWS.monde.box);
  const svgRef = useRef(null);
  const boxRef = useRef(box);
  boxRef.current = box;
  const anim = useRef(0);
  const pointers = useRef(new Map());
  const gesture = useRef(null);
  const dragged = useRef(false);

  // Transition douce vers un cadrage
  const animateTo = target => {
    cancelAnimationFrame(anim.current);
    const from = boxRef.current, to = fitBox(target), t0 = performance.now();
    const step = now => {
      const t = Math.min(1, (now - t0) / 350), e = 1 - Math.pow(1 - t, 3);
      setBox(from.map((v, i) => v + (to[i] - v) * e));
      if (t < 1) anim.current = requestAnimationFrame(step);
    };
    anim.current = requestAnimationFrame(step);
  };

  // Position du curseur/doigt dans le repère de la carte
  const toMap = (clientX, clientY, b = boxRef.current) => {
    const r = svgRef.current.getBoundingClientRect();
    return [b[0] + ((clientX - r.left) / r.width) * b[2], b[1] + ((clientY - r.top) / r.height) * b[3]];
  };

  // Zoom de facteur f centré sur le point (mx, my) de la carte
  const zoomAt = (f, mx, my) => {
    cancelAnimationFrame(anim.current);
    const [x, y, w, h] = boxRef.current;
    const nw = Math.min(MAP_W, Math.max(MIN_W, w * f)), s = nw / w;
    setBox(clampBox([mx - (mx - x) * s, my - (my - y) * s, nw]));
  };
  const zoomCenter = f => { const [x, y, w, h] = boxRef.current; zoomAt(f, x + w / 2, y + h / 2); };

  // Molette / pavé tactile (écouteur natif pour pouvoir bloquer le défilement de la page)
  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const onWheel = e => {
      e.preventDefault();
      const [mx, my] = toMap(e.clientX, e.clientY);
      zoomAt(Math.exp(e.deltaY * (e.ctrlKey ? 0.01 : 0.0025)), mx, my);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  });

  // Glisser (1 doigt / souris) et pincer (2 doigts)
  const startGesture = () => {
    const pts = [...pointers.current.values()];
    const b = boxRef.current;
    if (pts.length === 1) gesture.current = { type: "pan", start: pts[0], box: b };
    else if (pts.length >= 2) {
      const [a, c] = pts;
      gesture.current = {
        type: "pinch", box: b,
        dist: Math.hypot(a.x - c.x, a.y - c.y),
        center: toMap((a.x + c.x) / 2, (a.y + c.y) / 2, b),
      };
    }
  };
  const onPointerDown = e => {
    cancelAnimationFrame(anim.current);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 1) dragged.current = false;
    startGesture();
  };
  const onPointerMove = e => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesture.current;
    if (!g) return;
    const r = svgRef.current.getBoundingClientRect();
    const pts = [...pointers.current.values()];
    if (g.type === "pan") {
      const dx = pts[0].x - g.start.x, dy = pts[0].y - g.start.y;
      if (!dragged.current && Math.hypot(dx, dy) < 5) return;
      if (!dragged.current) { dragged.current = true; svgRef.current.setPointerCapture?.(e.pointerId); }
      const [x, y, w, h] = g.box;
      setBox(clampBox([x - (dx / r.width) * w, y - (dy / r.height) * h, w]));
    } else if (g.type === "pinch" && pts.length >= 2) {
      dragged.current = true;
      const [a, c] = pts;
      const d = Math.hypot(a.x - c.x, a.y - c.y) || 1;
      const w = g.box[2];
      const nw = Math.min(MAP_W, Math.max(MIN_W, w * (g.dist / d)));
      const [mx, my] = g.center;
      // le point de la carte pris entre les deux doigts reste sous les doigts
      const cx = ((a.x + c.x) / 2 - r.left) / r.width, cy = ((a.y + c.y) / 2 - r.top) / r.height;
      setBox(clampBox([mx - cx * nw, my - cy * nw * RATIO, nw]));
    }
  };
  const onPointerUp = e => {
    pointers.current.delete(e.pointerId);
    startGesture();
  };
  const [sem, setSem] = useState("all");
  const [full, setFull] = useState(false);
  // Plein écran : Échap pour fermer, page bloquée derrière
  useEffect(() => {
    if (!full) return;
    const onKey = e => { if (e.key === "Escape") setFull(false); };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [full]);
  // Noms par ville : seulement pour les étudiants connectés
  const [people, setPeople] = useState(null);
  const [reload, setReload] = useState(0);
  const [nameBusy, setNameBusy] = useState(false);
  const [nameError, setNameError] = useState("");
  // Case « nom complet » : on enregistre puis on recharge la liste pour voir le changement
  const toggleFullName = async v => {
    setNameBusy(true); setNameError("");
    try { await onMapSettings({ fullName: v }); setReload(x => x + 1); }
    catch (e) { setNameError(e.message || tr("Impossible d'enregistrer ton choix. Réessaie.", "Couldn't save your choice. Try again.")); }
    setNameBusy(false);
  };
  useEffect(() => {
    if (!token) { setPeople(null); return; }
    fetch("/api/map-people", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: "{}" })
      .then(r => (r.ok ? r.json() : Promise.reject()))
      .then(d => setPeople(d.cities || []))
      .catch(() => setPeople([]));
  }, [token, reload]);

  useEffect(() => {
    fetch("/api/map")
      .then(r => (r.ok ? r.json() : Promise.reject()))
      .then(setData)
      .catch(() => setError(tr("Impossible de charger la carte. Réessaie plus tard.", "Couldn't load the map. Try again later.")));
  }, []);

  const isMine = c => !!myDest && c.city === myDest.city && c.country === myDest.country;

  const cities = useMemo(
    () =>
      (data?.cities || [])
        .map(c => ({ ...c, n: sem === "all" ? c.count : c.bySem?.[sem] || 0 }))
        .filter(c => cityPos(c) && (c.n >= MIN_SHOW || (isMine(c) && c.n > 0)))
        .sort((a, b) => b.n - a.n),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data, sem, myDest?.city, myDest?.country]
  );

  const [bx, by, bw, bh] = box;
  const k = bw / MAP_W; // < 1 quand on zoome : on réduit la taille des points en conséquence
  const max = Math.max(1, ...cities.map(c => c.n));
  const z = Math.pow(k, 0.8); // les points grossissent un peu en zoomant, mais moins que la carte : les villes proches se séparent
  const radius = n => (4 + 14 * Math.sqrt(n / max)) * z;

  const continents = useMemo(() => {
    const acc = {};
    for (const c of cities) {
      const cont = cityPos(c)[2];
      acc[cont] = (acc[cont] || 0) + c.n;
    }
    return Object.entries(acc).sort((a, b) => b[1] - a[1]);
  }, [cities]);
  const shown = cities.reduce((s, c) => s + c.n, 0);
  const mine = cities.find(isMine);

  const card = { background: T.bgCard, border: "1px solid rgba(0,0,0,0.05)", boxShadow: "0 1px 2px rgba(0,0,0,0.04), 0 12px 32px rgba(0,0,0,0.06)", borderRadius: T.radiusLg, boxShadow: T.shadow };
  const pill = active => ({
    padding: "6px 12px", fontSize: 13, borderRadius: 999, cursor: "pointer",
    border: "none",
    background: active ? T.text : T.bgSoft || "#f5f5f7", color: active ? "#fff" : T.text,
    fontWeight: active ? 600 : 400,
  });

  // Panneau « qui part dans cette ville » (sous la carte, et en bas du globe en plein écran)
  const renderPanel = (extra = {}) => {
              const entry = (people || []).find(c => c.city === selected.city && c.country === selected.country);
              const list = (entry?.people || []).filter(p => sem === "all" || p.semester === sem);
              const hidden = Math.max(0, selected.n - list.length);
              return (
                <div style={{ ...card, padding: "18px 20px", marginTop: 10, ...extra }}>
                  <p style={{ margin: "0 0 4px", fontSize: 16, fontWeight: 500, color: T.text }}>{cityName(selected.city)} <span style={{ color: T.muted, fontWeight: 400 }}>· {countryName(selected.country)}</span></p>
                  <p style={{ margin: "0 0 12px", fontSize: 14, color: T.muted }}>{selected.n} {tr("étudiant", "student")}{selected.n > 1 ? "s" : ""}{sem !== "all" ? tr(" ce semestre", " this semester") : ""}</p>
                  {!token ? (
                    <p style={{ margin: 0, fontSize: 14, color: T.muted }}>
                      {onLogin
                        ? <><button onClick={onLogin} style={{ background: "none", border: "none", padding: 0, fontSize: 14, color: T.accent, cursor: "pointer" }}>{tr("Connecte-toi", "Log in")}</button> {tr("pour voir qui part dans cette ville.", "to see who's going to this city.")}</>
                        : tr("Connecte-toi pour voir qui part dans cette ville.", "Log in to see who's going to this city.")}
                    </p>
                  ) : people === null ? (
                    <p style={{ margin: 0, fontSize: 14, color: T.faint }}>{tr("Chargement…", "Loading…")}</p>
                  ) : (
                    <>
                      {list.map((p, i) => (
                        <div key={i} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "10px 0", borderTop: `1px solid ${T.border}`, fontSize: 14 }}>
                          <span style={{ color: T.text }}>{p.name}{p.me && <span style={{ color: T.muted }}> {tr("(toi)", "(you)")}</span>}</span>
                          <span style={{ color: T.muted, textAlign: "right", minWidth: 0 }}>{p.tripType === "internship" ? `${tr("Stage", "Internship")} · ${p.school}` : p.tripType === "freemover" ? `Freemover · ${p.school}` : p.school}{periodLabel(p.semester, p.tripType) ? ` · ${periodLabel(p.semester, p.tripType)}` : ""}{p.year ? ` · ${p.year}–${String(p.year + 1).slice(2)}` : ""}</span>
                        </div>
                      ))}
                      {hidden > 0 && <p style={{ margin: "10px 0 0", fontSize: 13, color: T.faint }}>{hidden === selected.n ? tr("Personne ne s'affiche ici.", "Nobody is shown here.") : tr(`+ ${hidden} qui ne s'affiche${hidden > 1 ? "nt" : ""} pas sur la carte.`, `+ ${hidden} not shown on the map.`)}</p>}
                    </>
                  )}
                </div>
              );
  };

  // Villes du globe (avec latitude / longitude)
  const globeCities = useMemo(() => cities.map(c => { const ll = cityLngLat(c); return ll ? { ...c, lng: ll[0], lat: ll[1] } : null; }).filter(Boolean), [cities]);
  const globeSelected = selected ? globeCities.find(c => c.city === selected.city && c.country === selected.country) || null : null;

  return (
    <div>
      <div>
        <button onClick={onBack} style={{ background: "none", border: "none", padding: "4px 0", fontSize: 14, color: T.muted, cursor: "pointer", marginBottom: 40 }}>
          ← {backLabel.replace(/^←\s*/, "")}
        </button>

        <h1 style={{ fontFamily: T.serif || "inherit", fontSize: "clamp(32px, 4.6vw, 44px)", fontWeight: 700, color: T.text, margin: "0 0 10px", letterSpacing: "-0.035em", lineHeight: 1.06 }}>{tr("Où partent les étudiants emlyon ?", "Where are emlyon students going?")}</h1>
        <p style={{ fontSize: 14, color: T.muted, margin: "0 0 20px", lineHeight: 1.6 }}>
          {token ? tr("Clique sur une ville pour voir qui y part.", "Click a city to see who's going there.") : tr("Chaque point bleu est une ville où part au moins un étudiant, en échange ou en stage. Plus il est gros, plus il y a d'étudiants.", "Each blue dot is a destination city. The bigger it is, the more students there are.")}
        </p>

        {token && me && onMapSettings && (
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12, padding: "14px 18px", margin: "0 0 20px", border: "1px solid rgba(0,0,0,0.05)", boxShadow: "0 1px 2px rgba(0,0,0,0.04), 0 12px 32px rgba(0,0,0,0.06)", borderRadius: T.radiusLg }}>
            {me.showOnMap === false ? (
              <span style={{ fontSize: 14, color: T.muted }}>{tr("Tu n'apparais pas sur la carte. Tu peux changer ça dans ton espace.", "You don't appear on the map. You can change this in your space.")}</span>
            ) : (
              <label style={{ display: "flex", alignItems: "flex-start", gap: 12, cursor: nameBusy ? "default" : "pointer" }}>
                <input type="checkbox" checked={me.showFullName === true} disabled={nameBusy} onChange={e => toggleFullName(e.target.checked)}
                       style={{ width: 18, height: 18, marginTop: 2, accentColor: T.navy, cursor: "pointer", flexShrink: 0 }} />
                <span>
                  <span style={{ display: "block", fontSize: 15, fontWeight: 500, color: T.text }}>{tr("Afficher mon nom de famille en entier", "Show my full last name")}</span>
                  <span style={{ display: "block", fontSize: 14, color: T.muted, marginTop: 2 }}>
                    {tr("Tu apparais comme", "You appear as")} {tr("«", "\u201c")} {me.firstName} {me.showFullName ? me.lastName : `${(me.lastName || "").trim().charAt(0).toUpperCase()}.`} {tr("».", "\u201d.")}
                  </span>
                </span>
              </label>
            )}
            {nameError && <span style={{ fontSize: 14, color: T.red }}>{nameError}</span>}
          </div>
        )}

        {error && <p style={{ color: T.red, fontSize: 14 }}>{error}</p>}
        {!data && !error && <p style={{ color: T.muted, fontSize: 14 }}>{tr("Chargement de la carte…", "Loading the map…")}</p>}

        {data && full && createPortal(
          <div role="dialog" aria-modal="true" aria-label={tr("Globe des destinations", "Destinations globe")}
               style={{ position: "fixed", inset: 0, zIndex: 1000, background: "#ffffff", display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "10px 14px", padding: "12px 20px", paddingTop: "calc(12px + env(safe-area-inset-top, 0px))", borderBottom: `1px solid ${T.border}` }}>
              <span style={{ fontFamily: T.serif || "inherit", fontSize: 20, fontWeight: 600, color: T.text, flex: "1 1 auto" }}>{tr("Où partent les étudiants emlyon ?", "Where are emlyon students going?")}</span>
              <button onClick={() => setFull(false)} style={{ ...pill(false), padding: "8px 14px", fontSize: 14, order: 2 }}>{tr("Fermer", "Close")} ✕</button>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, order: 3, flexBasis: "100%" }}>
                {semesters().map(([v, label]) => (
                  <button key={v} style={pill(sem === v)} onClick={() => { setSem(v); setSelected(null); }}>{label}</button>
                ))}
              </div>
            </div>
            <div style={{ position: "relative", flex: 1, minHeight: 0, background: "radial-gradient(ellipse at 50% 45%, #0b2a4a 0%, #1d1d1f 55%, #000a14 100%)" }}>
              <Suspense fallback={<p style={{ textAlign: "center", marginTop: 80, color: "rgba(255,255,255,0.6)", fontSize: 14 }}>{tr("Chargement du globe…", "Loading the globe…")}</p>}>
                <Globe cities={globeCities} isMine={isMine} selected={globeSelected} onSelect={setSelected} />
              </Suspense>
              <p style={{ position: "absolute", left: 0, right: 0, top: 12, margin: 0, textAlign: "center", fontSize: 12, color: "rgba(255,255,255,0.55)", pointerEvents: "none" }}>
                {tr("Glisse pour faire tourner · molette ou pincement pour zoomer · touche une ville", "Drag to rotate · scroll or pinch to zoom · tap a city")}
              </p>
              {selected && (
                <div style={{ position: "absolute", left: 16, right: 16, bottom: 16, display: "flex", justifyContent: "flex-start", pointerEvents: "none" }}>
                  <div style={{ width: "100%", maxWidth: 420, maxHeight: "45vh", overflowY: "auto", pointerEvents: "auto" }}>
                    {renderPanel({ marginTop: 0, boxShadow: T.shadowMd })}
                  </div>
                </div>
              )}
            </div>
          </div>,
          document.body
        )}

        {data && (
          <>
            <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 10, marginBottom: 10 }}>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {semesters().map(([v, label]) => (
                  <button key={v} style={pill(sem === v)} onClick={() => { setSem(v); setSelected(null); }}>{label}</button>
                ))}
              </div>
              <div style={{ display: "flex", gap: 6 }}>
                {Object.entries(VIEWS).map(([v, { label, box: target }]) => (
                  <button key={v} style={pill(false)} onClick={() => animateTo(target)}>{label}</button>
                ))}
                <button style={{ ...pill(true), display: "inline-flex", alignItems: "center", gap: 6 }} onClick={() => setFull(true)}>
                  <svg width="13" height="13" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M1 5V1h4M9 1h4v4M13 9v4H9M5 13H1V9" /></svg>
                  {tr("Plein écran", "Full screen")}
                </button>
              </div>
            </div>

            <div style={{ ...card, padding: 0, position: "relative", overflow: "hidden", background: OCEAN, border: "none" }}>
              <svg ref={svgRef} viewBox={`${bx} ${by} ${bw} ${bh}`}
                   style={{ width: "100%", height: "auto", display: "block", aspectRatio: `${MAP_W} / ${MAP_H}`, touchAction: "none", cursor: gesture.current?.type === "pan" && dragged.current ? "grabbing" : "grab", userSelect: "none" }}
                   preserveAspectRatio="xMidYMid meet"
                   onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}
                   onDoubleClick={e => { const [mx, my] = toMap(e.clientX, e.clientY); zoomAt(e.shiftKey ? 2 : 0.5, mx, my); }}
                   onClick={() => { if (!dragged.current) setSelected(null); }}>
                <image href={EARTH_FLAT} x={0} y={0} width={MAP_W} height={MAP_H} preserveAspectRatio="none" />
                {[...cities].reverse().sort((a, b) => isMine(a) - isMine(b)).map(c => {
                  const [x, y] = cityPos(c);
                  const r = radius(c.n);
                  const me = isMine(c);
                  const active = selected?.city === c.city && selected?.country === c.country;
                  return (
                    <g key={c.country + c.city} style={{ cursor: "pointer" }}
                       onClick={e => { e.stopPropagation(); if (!dragged.current) setSelected(c); }}
                       onDoubleClick={e => e.stopPropagation()}>
                      <circle cx={x} cy={y} r={Math.max(r, 10 * k)} fill="transparent" />
                      {me && <circle cx={x} cy={y} r={r + 4 * z} fill="none" stroke={MINE} strokeWidth={1.5 * z} />}
                      <circle cx={x} cy={y} r={r} fill={me ? MINE : RED} fillOpacity={active || me ? 0.95 : 0.7}
                              stroke="#ffffff" strokeWidth={(active ? 2.2 : 1.3) * z} />
                      {r >= 11 * z && (
                        <text x={x} y={y + 4 * z} textAnchor="middle" fontSize={11 * z} fontWeight={700} fill="#ffffff" pointerEvents="none">{c.n}</text>
                      )}
                      <title>{`${cityName(c.city)} · ${c.n} ${tr("étudiant", "student")}${c.n > 1 ? "s" : ""}`}</title>
                    </g>
                  );
                })}
              </svg>
              <div style={{ position: "absolute", right: 16, top: 16, display: "flex", flexDirection: "column", ...card, overflow: "hidden" }}>
                {[["+", 0.6, tr("Zoomer", "Zoom in")], ["−", 1 / 0.6, tr("Dézoomer", "Zoom out")]].map(([t, f, label], i) => (
                  <button key={t} aria-label={label} onClick={() => zoomCenter(f)}
                          style={{ width: 34, height: 34, border: "none", borderTop: i ? `1px solid ${T.border}` : "none", background: T.bgCard, color: T.text, fontSize: 18, cursor: "pointer", lineHeight: 1 }}>{t}</button>
                ))}
              </div>
              {selected && (
                <div style={{ position: "absolute", left: 16, bottom: 16, ...card, padding: "8px 12px", fontSize: 13, color: T.text }}>
                  <strong>{cityName(selected.city)}</strong> <span style={{ color: T.muted }}>({countryName(selected.country)})</span> · {selected.n} {tr("étudiant", "student")}{selected.n > 1 ? "s" : ""}
                  {isMine(selected) && <span style={{ color: MINE, fontWeight: 600 }}> · {tr("ta destination", "your destination")}</span>}
                </div>
              )}
            </div>

            {selected && renderPanel()}


            {myDest && (
              <p style={{ margin: "10px 0 0", fontSize: 13, color: T.muted, lineHeight: 1.6 }}>
                <span style={{ width: 10, height: 10, borderRadius: "50%", background: MINE, display: "inline-block", marginRight: 6, verticalAlign: "-1px" }} />
                {mine
                  ? <>{tr("Ta destination :", "Your destination:")} <strong style={{ color: T.text }}>{cityName(mine.city)}</strong> · {mine.n} {tr("étudiant", "student")}{mine.n > 1 ? "s" : ""}{sem !== "all" ? tr(" ce semestre", " this semester") : ""} {tr("(toi compris)", "(including you)")}
                      <button onClick={() => { const [x, y] = cityPos(mine); animateTo([x - 60, y - 26, 120, 52]); setSelected(mine); }}
                              style={{ marginLeft: 4, background: "none", border: "none", padding: 0, color: T.accent, fontSize: 13, cursor: "pointer" }}>{tr("Voir sur la carte", "Show on the map")}</button></>
                  : <>{tr(`Ta destination (${myDest.city}) n'apparaît pas avec ce filtre.`, `Your destination (${cityName(myDest.city)}) isn't shown with this filter.`)}</>}
              </p>
            )}

            <Directory T={T} people={people} token={token} onLogin={onLogin} sem={sem} />

            <div style={{ marginTop: 28 }}>
              <ShareBar T={T} url={SITE_URL} message={mapMessage()}
                        title={tr("Partage la carte", "Share the map")}
                        subtitle={tr("Le lien ouvre la page d'accueil du site.", "The link opens the site's home page.")} />
            </div>

          </>
        )}
      </div>
    </div>
  );
}

// Aperçu cliquable de la carte, pour la page d'accueil
export function MapPreview({ T, onOpen }) {
  const [cities, setCities] = useState(null);
  useEffect(() => {
    fetch("/api/map")
      .then(r => (r.ok ? r.json() : Promise.reject()))
      .then(d => setCities((d.cities || []).filter(c => c.count >= MIN_SHOW && cityPos(c))))
      .catch(() => setCities([]));
  }, []);
  const max = Math.max(1, ...(cities || []).map(c => c.count));
  const VB_Y = 20, VB_H = MAP_H - 60;
  return (
    <button onClick={onOpen} aria-label={tr("Voir la carte des départs", "See the departures map")}
            style={{ width: "100%", padding: 0, textAlign: "left", cursor: "pointer", background: T.bgCard, border: "1px solid rgba(0,0,0,0.05)", boxShadow: "0 1px 2px rgba(0,0,0,0.04), 0 12px 32px rgba(0,0,0,0.06)", borderRadius: T.radiusLg, overflow: "hidden", display: "block" }}>
      <span style={{ position: "relative", display: "block" }}>
      <svg viewBox={`0 ${VB_Y} ${MAP_W} ${VB_H}`} style={{ width: "100%", height: "auto", display: "block", background: OCEAN }} aria-hidden="true">
        <image href={EARTH_FLAT} x={0} y={0} width={MAP_W} height={MAP_H} preserveAspectRatio="none" />
        {(cities || []).map(c => {
          const [x, y] = cityPos(c);
          return <circle key={c.country + c.city} cx={x} cy={y} r={4 + 9 * Math.sqrt(c.count / max)} fill={RED} fillOpacity={0.85} stroke="#fff" strokeWidth={1.2} />;
        })}
      </svg>
      </span>
      <span style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, padding: "16px 18px", borderTop: `1px solid ${T.border}` }}>
        <span>
          <span style={{ display: "block", fontSize: 15, fontWeight: 500, color: T.text }}>{tr("Où partent les étudiants emlyon ?", "Where are emlyon students going?")}</span>
          <span style={{ display: "block", fontSize: 13, color: T.muted, marginTop: 2 }}>
            {cities ? tr(`${cities.length} villes sur la carte`, `${cities.length} cities on the map`) : tr("Chargement…", "Loading…")}
          </span>
        </span>
        <span style={{ fontSize: 14, color: T.text, whiteSpace: "nowrap" }}>{tr("Voir la carte", "See the map")}</span>
      </span>
    </button>
  );
}

// Globe de l'accueil : tourne tout seul, se fait tourner à la souris / au doigt (sans bloquer le défilement).
// cities : données de /api/map · focus : ville à centrer · onPick : clic sur une ville
export function HomeGlobe({ T, cities, myDest = null, focus = null, onPick, onOpenMap }) {
  const list = useMemo(() => (cities || []).map(c => { const ll = cityLngLat(c); return ll ? { ...c, n: c.count, lng: ll[0], lat: ll[1] } : null; }).filter(Boolean), [cities]);
  const isMine = c => !!myDest && c.city === myDest.city && c.country === myDest.country;
  const target = focus || myDest;
  const selected = target ? list.find(c => c.city === target.city && c.country === target.country) || null : null;
  return (
    <div>
      <div style={{ position: "relative", width: "100%", maxWidth: 520, aspectRatio: "1 / 1", margin: "0 auto" }}>
        <Suspense fallback={<div style={{ position: "absolute", inset: "8%", borderRadius: "50%", background: "radial-gradient(circle at 35% 30%, #2a5d8f, #0a0a0a)" }} />}>
          <Globe cities={list} isMine={isMine} selected={selected} onSelect={c => c && onPick?.(c)} zoomable={false} touchAction="pan-y" />
        </Suspense>
      </div>
      <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 16, marginTop: 8, fontSize: 14, color: T.muted }}>
        <span>{cities ? tr(`${list.length} villes dans le monde`, `${list.length} cities worldwide`) : tr("Chargement…", "Loading…")}</span>
        <button onClick={onOpenMap} style={{ background: "none", border: "none", padding: 0, fontSize: 14, color: T.accent, cursor: "pointer" }}>{tr("Voir la carte", "See the map")}</button>
      </div>
    </div>
  );
}

// ── Annuaire : tous les étudiants qui partent, sous la carte ──
// Réservé aux étudiants connectés. Le bouton WhatsApp n'apparaît que si la personne l'a accepté
// (ou si c'est un de tes matchs) : c'est le serveur qui décide (api/map-people.js).
// Appel aux actions de connexion (même route que la liste)
export async function connectAction(token, body) {
  const r = await fetch("/api/map-people", { method: "POST", headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || tr("Une erreur est survenue.", "Something went wrong."));
  return d;
}

// Annuaire : rangé par ville (ta ville d'abord), filtre par continent, recherche
const DIR_ZONES = [
  ["all", ["Tous", "All"]], ["Europe", ["Europe", "Europe"]], ["Asie", ["Asie", "Asia"]],
  ["Amériques", ["Amériques", "Americas"]], ["Afrique", ["Afrique", "Africa"]], ["Océanie", ["Océanie", "Oceania"]],
];
const zoneOf = p => {
  const c = (cityPos({ city: p.city }) || [])[2];
  return c && c.startsWith("Amérique") ? "Amériques" : c || null;
};

export function Directory({ T, people, token, onLogin, sem = "all", title = true }) {
  const [q, setQ] = useState("");
  const [zone, setZone] = useState("all");
  // Statut des demandes modifié pendant la visite (sans recharger la liste)
  const [links, setLinks] = useState({});
  const [busy, setBusy] = useState(null);
  const [err, setErr] = useState("");
  const act = async (p, body) => {
    setBusy(p.uid); setErr("");
    try { const d = await connectAction(token, body); setLinks(l => ({ ...l, [p.uid]: d.status })); }
    catch (e) { setErr(e.message); }
    setBusy(null);
  };
  const mine = useMemo(() => {
    for (const c of people || []) if (c.people.some(p => p.me)) return `${c.country}|${c.city}`;
    return null;
  }, [people]);
  const all = useMemo(() => (people || []).flatMap(c => c.people.map(p => ({ ...p, city: c.city, country: c.country })))
    .filter(p => !p.me && (sem === "all" || p.semester === sem))
    .sort((a, b) => a.name.localeCompare(b.name, "fr")), [people, sem]);
  const norm = x => (x || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const n = norm(q.trim());
  const filtered = all.filter(p => (zone === "all" || zoneOf(p) === zone)
    && (!n || [p.name, p.school, p.city, cityName(p.city), p.country, countryName(p.country)].some(v => norm(v).includes(n))));
  // Groupes par ville : la sienne d'abord, puis les plus nombreuses
  const groups = useMemo(() => {
    const m = new Map();
    for (const p of filtered) { const k = `${p.country}|${p.city}`; if (!m.has(k)) m.set(k, { key: k, city: p.city, country: p.country, people: [] }); m.get(k).people.push(p); }
    return [...m.values()].sort((a, b) => (b.key === mine) - (a.key === mine) || b.people.length - a.people.length || cityName(a.city).localeCompare(cityName(b.city), "fr"));
  }, [filtered, mine]);
  const zonesPresent = new Set(all.map(zoneOf).filter(Boolean));
  const h2 = { fontFamily: T.serif || "inherit", fontSize: 28, fontWeight: 700, color: T.text, margin: "0 0 6px", letterSpacing: "-0.03em" };
  const pillBtn = { flexShrink: 0, padding: "8px 14px", borderRadius: 980, fontSize: 14, fontWeight: 500, cursor: "pointer", whiteSpace: "nowrap" };

  if (!token) return (
    <div style={{ marginTop: 32, padding: "22px 24px", border: "1px solid rgba(0,0,0,0.05)", boxShadow: "0 1px 2px rgba(0,0,0,0.04), 0 12px 32px rgba(0,0,0,0.06)", borderRadius: T.radiusLg }}>
      <h2 style={h2}>{tr("Annuaire des étudiants", "Student directory")}</h2>
      <p style={{ margin: "0 0 16px", fontSize: 16, color: T.muted, lineHeight: 1.5 }}>{tr("Inscris-toi pour voir qui part où et contacter les autres étudiants sur WhatsApp.", "Sign up to see who's going where and message other students on WhatsApp.")}</p>
      {onLogin && <button onClick={onLogin} style={{ padding: "12px 22px", background: T.accent, color: "#fff", border: "none", borderRadius: 980, fontSize: 16, cursor: "pointer", boxShadow: "0 6px 18px rgba(0,113,227,0.28)" }}>{tr("Voir l'annuaire", "See the directory")}</button>}
    </div>
  );

  return (
    <div style={{ marginTop: 32 }}>
      {title && <h2 style={h2}>{tr("Annuaire des étudiants", "Student directory")}</h2>}

      {/* Recherche */}
      <div style={{ position: "relative", marginBottom: 12 }}>
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={T.faint} strokeWidth="2" strokeLinecap="round" style={{ position: "absolute", left: 16, top: "50%", transform: "translateY(-50%)" }}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
        <input value={q} onChange={e => setQ(e.target.value)} placeholder={tr("Chercher un nom, une ville, une école…", "Search a name, a city, a school…")}
               style={{ width: "100%", height: 52, padding: "0 16px 0 44px", border: "1px solid transparent", borderRadius: 14, background: T.bgSoft || "#f5f5f7", fontSize: 17, fontFamily: "inherit", boxSizing: "border-box", color: T.text }} />
      </div>

      {/* Continents */}
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 6 }}>
        {DIR_ZONES.filter(([z]) => z === "all" || zonesPresent.has(z)).map(([z, label]) => {
          const on = zone === z;
          return <button key={z} onClick={() => setZone(z)} aria-pressed={on}
                         style={{ padding: "7px 14px", borderRadius: 980, fontSize: 14, fontWeight: on ? 600 : 400, border: "none", cursor: "pointer", background: on ? T.text : T.bgSoft || "#f5f5f7", color: on ? "#fff" : T.text }}>{tr(...label)}</button>;
        })}
      </div>
      <p style={{ margin: "6px 0 8px", fontSize: 14, color: T.muted }}>
        {people === null ? tr("Chargement…", "Loading…")
          : tr(`${filtered.length} étudiant${filtered.length > 1 ? "s" : ""} · ${groups.length} ville${groups.length > 1 ? "s" : ""}`, `${filtered.length} student${filtered.length > 1 ? "s" : ""} · ${groups.length} cit${groups.length > 1 ? "ies" : "y"}`)}
      </p>

      {groups.map(g => {
        const photo = CITY_PHOTOS[g.city];
        const isMine = g.key === mine;
        return (
          <section key={g.key} style={{ marginTop: 22 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 4 }}>
              <span aria-hidden="true" style={{ width: 44, height: 44, borderRadius: 12, flexShrink: 0, background: photo ? `center / cover url("${photo.src}")` : T.bgSoft || "#f5f5f7" }} />
              <div style={{ minWidth: 0 }}>
                <p style={{ margin: 0, fontSize: 19, fontWeight: 700, letterSpacing: "-0.02em", color: T.text }}>
                  {cityName(g.city)}{isMine && <span style={{ marginLeft: 8, fontSize: 13, fontWeight: 600, color: T.accent }}>{tr("Ta ville", "Your city")}</span>}
                </p>
                <p style={{ margin: 0, fontSize: 13, color: T.muted }}>{countryName(g.country)} · {g.people.length} {g.people.length > 1 ? tr("étudiants", "students") : tr("étudiant", "student")}</p>
              </div>
            </div>
            {g.people.map((p, i) => (
              <div key={i} style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 0", borderBottom: `1px solid ${T.border}` }}>
                <Avatar name={p.name} photo={p.photo} size={40} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p style={{ margin: 0, fontSize: 16, fontWeight: 500, color: T.text }}>{p.name}</p>
                  <p style={{ margin: "2px 0 0", fontSize: 13, color: T.muted, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {p.tripType === "internship" ? `${tr("Stage", "Internship")} · ` : p.tripType === "freemover" ? "Freemover · " : ""}{p.school}{periodLabel(p.semester, p.tripType) ? ` · ${periodLabel(p.semester, p.tripType)}` : ""}{p.year ? ` · ${p.year}–${String(p.year + 1).slice(2)}` : ""}
                  </p>
                </div>
                <LinkedinButton url={p.linkedin} size={34} />
                {!p.whatsapp && p.uid && (() => {
                  const link = links[p.uid] || p.link;
                  if (link === "connected") return <span style={{ ...pillBtn, cursor: "default", color: T.green }}>{tr("Connectés · rafraîchis", "Connected · refresh")}</span>;
                  if (link === "pending_out") return <span style={{ ...pillBtn, cursor: "default", color: T.muted, background: T.bgSoft || "#f5f5f7" }}>{tr("Demande envoyée", "Request sent")}</span>;
                  if (link === "pending_in") return <button disabled={busy === p.uid} onClick={() => act(p, { action: "answer", from: p.uid, accept: true })} style={{ ...pillBtn, background: T.accent, color: "#fff", border: "none" }}>{tr("Accepter", "Accept")}</button>;
                  return <button disabled={busy === p.uid} onClick={() => act(p, { action: "request", to: p.uid })} style={{ ...pillBtn, background: "transparent", color: T.accent, border: `1px solid ${T.accent}` }}>{busy === p.uid ? "…" : tr("Se connecter", "Connect")}</button>;
                })()}
                {p.whatsapp && (
                  <a href={`https://wa.me/${p.whatsapp.replace(/\D/g, "")}?text=${encodeURIComponent(tr(`Salut ${p.name.split(" ")[0]} ! Je t'ai trouvé sur l'annuaire de Tu pars où ?.`, `Hi ${p.name.split(" ")[0]}! I found you in the Tu pars où ? directory.`))}`}
                     target="_blank" rel="noopener noreferrer" style={{ ...waButton, flexShrink: 0, padding: "8px 14px", borderRadius: 980, fontSize: 14 }}>
                    <WhatsAppIcon size={15} /> WhatsApp
                  </a>
                )}
              </div>
            ))}
          </section>
        );
      })}
      {people !== null && !groups.length && <p style={{ margin: "18px 0", fontSize: 15, color: T.muted }}>{tr("Personne ne correspond à ta recherche.", "Nobody matches your search.")}</p>}
      {err && <p style={{ margin: "10px 0 0", fontSize: 14, color: T.red }}>{err}</p>}
      <p style={{ margin: "18px 0 0", fontSize: 13, color: T.faint, lineHeight: 1.5 }}>{tr("« Se connecter » envoie une demande : son WhatsApp s'affiche quand il accepte. Celui de tes matchs est visible directement.", "“Connect” sends a request: their WhatsApp shows once they accept. Your matches' is visible right away.")}</p>
    </div>
  );
}

// Page « Annuaire » (menu) : la même liste, en plein écran, pour chercher un profil
export function DirectoryPage({ T, token, onLogin }) {
  const [people, setPeople] = useState(null);
  useEffect(() => {
    if (!token) return;
    fetch("/api/map-people", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: "{}" })
      .then(r => (r.ok ? r.json() : Promise.reject()))
      .then(d => setPeople(d.cities || []))
      .catch(() => setPeople([]));
  }, [token]);
  return (
    <div>
      <h1 style={{ fontFamily: T.serif || "inherit", fontSize: "clamp(32px, 4.6vw, 44px)", fontWeight: 700, color: T.text, margin: "0 0 10px", letterSpacing: "-0.035em", lineHeight: 1.06 }}>{tr("Annuaire", "Directory")}</h1>
      <p style={{ fontSize: 17, color: T.muted, margin: "0 0 4px", lineHeight: 1.5 }}>{tr("Trouve les étudiants emlyon de ta ville, ou cherche quelqu'un par nom, ville ou école.", "Find the emlyon students in your city, or search someone by name, city or school.")}</p>
      <div style={{ marginTop: -8 }}><Directory T={T} people={people} token={token} onLogin={onLogin} title={false} /></div>
    </div>
  );
}
