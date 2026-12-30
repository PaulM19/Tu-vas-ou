import { useState } from "react";
import { tr, cityName } from "./i18n";
import { CITY_PHOTOS } from "./cityPhotos";
import { cityPos } from "./WorldMap";

const FIRST = 8;
const CONTINENTS = [
  ["all", () => tr("Partout", "Everywhere")], ["Europe", () => "Europe"], ["Asie", () => tr("Asie", "Asia")],
  ["Amériques", () => tr("Amériques", "Americas")], ["Afrique", () => tr("Afrique", "Africa")], ["Océanie", () => tr("Océanie", "Oceania")],
];
const continent = c => { const n = cityPos(c)?.[2] || "Europe"; return n.startsWith("Amérique") ? "Amériques" : n; };

// Accueil : toutes les villes en photo, filtrées par continent. cities : données de /api/map
export default function Cities({ T, cities, onPick }) {
  const [where, setWhere] = useState("all");
  const [all, setAll] = useState(false);
  if (!cities) return <p style={{ color: T.muted, textAlign: "center" }}>{tr("Chargement des villes…", "Loading cities…")}</p>;
  if (!cities.length) return null;
  const list = cities.filter(c => where === "all" || continent(c) === where).sort((a, b) => b.count - a.count || cityName(a.city).localeCompare(cityName(b.city), "fr"));
  const shown = all ? list : list.slice(0, FIRST);
  const credits = shown.filter(c => CITY_PHOTOS[c.city]);
  return (
    <>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "14px 24px", margin: "0 0 20px" }}>
        <h2 style={{ fontSize: "clamp(22px, 3vw, 28px)", fontWeight: 700, letterSpacing: "-0.02em", color: T.text }}>{tr("Là où vous êtes le plus nombreux", "Where most of you are going")}</h2>
        <div className="tpo-chips" role="group" aria-label={tr("Continent", "Continent")}>
          {CONTINENTS.filter(([k]) => k === "all" || cities.some(c => continent(c) === k)).map(([k, label]) => (
            <button key={k} type="button" aria-pressed={where === k} onClick={() => { setWhere(k); setAll(false); }}>{label()}</button>
          ))}
        </div>
      </div>
      <div className="tpo-cities">
        {shown.map(c => (
          <button key={c.country + c.city} onClick={() => onPick(c)} className="tpo-city">
            {CITY_PHOTOS[c.city]
              ? <img src={CITY_PHOTOS[c.city].src} alt="" loading="lazy" />
              : <span className="tpo-city-empty" aria-hidden="true">{cityName(c.city)[0]}</span>}
            <span style={{ display: "block", fontSize: 17, fontWeight: 600, letterSpacing: "-0.01em" }}>{cityName(c.city)}</span>
            <span style={{ display: "block", fontSize: 15, color: T.muted }}>{c.count} {tr("étudiant", "student")}{c.count > 1 ? "s" : ""}</span>
          </button>
        ))}
      </div>
      {list.length > shown.length && (
        <div style={{ textAlign: "center", marginTop: 36 }}>
          <button onClick={() => setAll(true)} style={{ padding: "14px 26px", border: "none", borderRadius: 99, background: T.bgHover, color: T.text, fontSize: 16, fontWeight: 600, cursor: "pointer" }}>
            {tr(`Voir les ${list.length - shown.length} autres villes`, `See the other ${list.length - shown.length} cities`)}
          </button>
        </div>
      )}
      {/* Crédits : obligatoires pour les licences CC BY / CC BY-SA */}
      <details style={{ marginTop: 40, fontSize: 13, lineHeight: 1.7, color: T.faint }}>
        <summary style={{ cursor: "pointer" }}>{tr("Crédits photos", "Photo credits")}</summary>
        {credits.map((c, i) => { const p = CITY_PHOTOS[c.city]; return <span key={c.city}>{i ? ", " : ""}<a href={p.page} target="_blank" rel="noopener noreferrer" style={{ color: "inherit" }}>{cityName(c.city)}</a> {p.author} ({p.license})</span>; })}
      </details>
    </>
  );
}
