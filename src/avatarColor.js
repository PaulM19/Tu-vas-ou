// Couleur d'avatar stable pour chaque étudiant (même nom → même couleur)
const AVATAR_COLORS = ["#8fd3ff", "#ffc7a3", "#b8e6c8", "#ffe08a", "#d3c2ff", "#ffb3c4", "#9fe5e0", "#c9d6ff"];
export function avatarColor(name = "") {
    let h = 0;
    for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return AVATAR_COLORS[h % AVATAR_COLORS.length];
}
