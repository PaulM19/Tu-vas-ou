import { useState } from "react";
import { tr, cityEn } from "./i18n";

// Adresse publique du site (utilisée dans les messages partagés)
export const SITE_URL = "https://tu-pars-ou.vercel.app";

const SEM_LABEL = { fall: ["au Fall", "in the fall"], spring: ["au Spring", "in the spring"], double: ["en double diplôme", "for a double degree"] };

// Message partagé par un étudiant inscrit
export function destinationMessage(dest, semester, tripType = "exchange") {
  const when = tripType === "internship" ? ` ${tr("en stage", "for an internship")}` : tripType === "exchange" && SEM_LABEL[semester] ? ` ${tr(...SEM_LABEL[semester])}` : "";
  return tr(`Je pars à ${dest.city}${when}. Et toi, tu pars où ?\n` +
            `Échange ou stage, trouve les étudiants emlyon qui partent au même endroit que toi : ${SITE_URL}`,
            `I'm going to ${cityEn(dest.city)}${when}. Where are you going?\n` +
            `Exchange or internship, find the emlyon students going to the same place as you: ${SITE_URL}`);
}

// Message partagé depuis la carte (le lien mène à la page d'accueil)
export const mapMessage = () => tr(`Regarde où partent les étudiants emlyon, en échange ou en stage :\n${SITE_URL}`, `See where emlyon students are going, on exchange or internship:\n${SITE_URL}`);

// Vert WhatsApp, un peu foncé pour que le texte blanc reste lisible
export const WA_GREEN = "#1DA851";
export const waButton = { display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8, background: WA_GREEN, color: "#fff", border: `1px solid ${WA_GREEN}`, textDecoration: "none", fontWeight: 500, cursor: "pointer", whiteSpace: "nowrap" };

export function WhatsAppIcon({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
      <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2c-1.5 0-3-.4-4.3-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.4.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3Z" />
    </svg>
  );
}

// Boutons « Partager sur WhatsApp » + « Copier le lien »
export function ShareBar({ T, message, url, title, subtitle }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // vieux navigateurs : copie via un champ temporaire
      const ta = document.createElement("textarea");
      ta.value = url; document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); } catch { /* rien */ }
      ta.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const btn = { display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8, padding: "10px 16px", borderRadius: T.radius, fontSize: 14, fontWeight: 500, cursor: "pointer", textDecoration: "none", background: T.bgCard, color: T.text, border: `1px solid ${T.borderStrong}` };

  return (
    <div>
      {title && <p style={{ margin: "0 0 4px", fontSize: 15, fontWeight: 500, color: T.text }}>{title}</p>}
      {subtitle && <p style={{ margin: "0 0 14px", fontSize: 14, color: T.muted, lineHeight: 1.6 }}>{subtitle}</p>}
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <a href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer" style={{ ...btn, ...waButton }}>
          <WhatsAppIcon size={16} /> {tr("Partager sur WhatsApp", "Share on WhatsApp")}
        </a>
        <button onClick={copy} style={btn}>
          {copied ? tr("Lien copié", "Link copied") : tr("Copier le lien", "Copy link")}
        </button>
      </div>
    </div>
  );
}
