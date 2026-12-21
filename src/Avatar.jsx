import { useState } from "react";
import { avatarColor } from "./avatarColor";

// Photo de profil (LinkedIn) si disponible, sinon les initiales sur une couleur propre à la personne.
// Si la photo ne charge plus (lien LinkedIn expiré), on repasse aux initiales.
export function Avatar({ name = "", photo = null, size = 44 }) {
  const [broken, setBroken] = useState(false);
  const parts = name.trim().split(/\s+/);
  const initials = (((parts[0] || "")[0] || "") + ((parts[1] || "")[0] || "")).toUpperCase();
  const box = { width: size, height: size, borderRadius: "50%", flexShrink: 0 };
  if (photo && !broken) {
    return <img src={photo} alt="" referrerPolicy="no-referrer" onError={() => setBroken(true)} style={{ ...box, objectFit: "cover", background: "#eef1f4" }} />;
  }
  return (
    <div style={{ ...box, background: avatarColor(name.replace(/\s+/g, "")), color: "#0a1442", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 600, fontSize: Math.round(size * 0.32) }}>
      {initials}
    </div>
  );
}

// Petit bouton LinkedIn (icône) vers le profil de la personne
export function LinkedinButton({ url, size = 36 }) {
  if (!url) return null;
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" aria-label="LinkedIn" title="LinkedIn"
       style={{ width: size, height: size, flexShrink: 0, display: "inline-flex", alignItems: "center", justifyContent: "center", borderRadius: 8, background: "#0A66C2", color: "#fff" }}>
      <svg width={size * 0.5} height={size * 0.5} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5ZM3 9.5h4V21H3V9.5Zm6.5 0h3.8v1.6h.06c.53-1 1.83-2.06 3.77-2.06 4.03 0 4.77 2.65 4.77 6.1V21h-4v-5.2c0-1.24-.02-2.84-1.73-2.84-1.73 0-2 1.35-2 2.75V21h-4V9.5Z" />
      </svg>
    </a>
  );
}
