import { tr, cityName } from "./i18n";
import { CITY_PHOTOS } from "./cityPhotos";
import { cityPos } from "./WorldMap";

const PER_GRID = 8;
const CONTINENTS = [
  ["Europe", () => "Europe"], ["Asie", () => tr("Asie", "Asia")],
  ["Amériques", () => tr("Amériques", "Americas")], ["Afrique", () => tr("Afrique", "Africa")], ["Océanie", () => tr("Océanie", "Oceania")],
];
const continent = c => { const n = cityPos(c)?.[2] || "Europe"; return n.startsWith("Amérique") ? "Amériques" : n; };

// Accueil : les villes les plus choisies en photo, puis toutes les autres en liste. cities : données de /api/map
export default function Cities({ T, cities, onPick }) {
  if (!cities) return <p style={{ color: T.muted }}>{tr("Chargement des villes…", "Loading cities…")}</p>;
  if (!cities.length) return null;
  const sorted = [...cities].sort((a, b) => b.count - a.count);
  const top = sorted.filter(c => CITY_PHOTOS[c.city]).slice(0, PER_GRID);
  const rest = sorted.filter(c => !top.includes(c)).sort((a, b) => b.count - a.count || cityName(a.city).localeCompare(cityName(b.city), "fr"));
  const h2 = { fontSize: 21, fontWeight: 700, margin: "0 0 14px", color: T.text };
  const plain = { background: "none", border: "none", padding: 0, textAlign: "left", cursor: "pointer", color: T.text, font: "inherit" };
  return (
    <>
      <h2 style={h2}>{tr("Là où vous êtes le plus nombreux", "Where most of you are going")}</h2>
      <div className="tpo-cities">
        {top.map(c => (
          <button key={c.country + c.city} onClick={() => onPick(c)} style={plain}>
            <img src={CITY_PHOTOS[c.city].src} alt="" loading="lazy" style={{ width: "100%", aspectRatio: "3 / 2", objectFit: "cover", borderRadius: 4, display: "block", marginBottom: 8, background: T.bgHover }} />
            <span style={{ display: "block", fontSize: 17, fontWeight: 600 }}>{cityName(c.city)}</span>
            <span style={{ display: "block", fontSize: 15, color: T.muted }}>{c.count} {tr("étudiant", "student")}{c.count > 1 ? "s" : ""}</span>
          </button>
        ))}
      </div>
      {rest.length > 0 && (
        <div style={{ marginTop: 44, paddingTop: 28, borderTop: `1px solid ${T.border}` }}>
          <h2 style={h2}>{tr("Toutes les autres villes", "All the other cities")}</h2>
          <div className="tpo-citylist">
            {CONTINENTS.map(([key, label]) => {
              const list = rest.filter(c => continent(c) === key);
              return list.length > 0 && (
                <div key={key} className={list.length > 16 ? "tpo-citylist-wide" : undefined}>
                  <h3 style={{ fontSize: 16, fontWeight: 700, margin: "0 0 6px" }}>{label()}</h3>
                  <ul style={{ listStyle: "none" }}>
                    {list.map(c => (
                      <li key={c.country + c.city} style={{ fontSize: 15, lineHeight: 1.85, breakInside: "avoid" }}>
                        <button onClick={() => onPick(c)} className="tpo-link" style={plain}>{cityName(c.city)}</button> <span style={{ color: T.faint }}>{c.count}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </div>
      )}
      {/* Crédits : obligatoires pour les licences CC BY / CC BY-SA */}
      <p style={{ marginTop: 32, fontSize: 12, lineHeight: 1.6, color: T.faint }}>
        {tr("Photos : ", "Photos: ")}
        {top.map((c, i) => { const p = CITY_PHOTOS[c.city]; return <span key={c.city}>{i ? ", " : ""}<a href={p.page} target="_blank" rel="noopener noreferrer" style={{ color: "inherit" }}>{cityName(c.city)}</a> {p.author} ({p.license})</span>; })}.
      </p>
    </>
  );
}
