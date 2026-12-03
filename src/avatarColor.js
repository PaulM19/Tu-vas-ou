// Couleur d'avatar stable pour chaque étudiant (même nom → même couleur)
const AVATAR_COLORS = ["#1f4e79", "#7a3e65", "#2e6b57", "#a1502a", "#4b4f9c", "#8a6d1f", "#0e6377", "#9b2f3f"];
export function avatarColor(name = "") {
    let h = 0;
    for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return AVATAR_COLORS[h % AVATAR_COLORS.length];
}
