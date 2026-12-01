// Réseau d'anciens : un étudiant dont le séjour est terminé reste visible pour les futurs étudiants
// de sa destination, seulement s'il l'a accepté (alumni_ok). Sinon il n'apparaît plus nulle part,
// et ses données sont supprimées à la fin de l'année académique (voir supabase/alumni.sql).

// Année académique en cours : celle qui a commencé en septembre (2026 pour 2026–2027)
export function currentAcademicYear(now = new Date()) {
  return now.getMonth() >= 7 ? now.getFullYear() : now.getFullYear() - 1;
}

// Fin du séjour : Fall → fin décembre ; Spring, double diplôme ou année complète → fin juin
export function stayEnd(academicYear, semester) {
  const y = Number(academicYear) || currentAcademicYear();
  return semester === "fall" ? new Date(Date.UTC(y + 1, 0, 1)) : new Date(Date.UTC(y + 1, 6, 1));
}

export function isEnded(row, now = new Date()) {
  return now >= stayEnd(row.academic_year, row.semester);
}

// Fin de l'année académique du séjour (1er juillet) : c'est jusque-là que les données sont gardées sans accord
export function isYearOver(row, now = new Date()) {
  const y = Number(row.academic_year) || currentAcademicYear();
  return now >= new Date(Date.UTC(y + 1, 6, 1));
}

// Ancien visible = séjour terminé ET accord donné
export const isAlumni = row => isEnded(row) && row.alumni_ok === true;
// Sans accord : visible jusqu'à la fin de l'année académique, puis plus nulle part (et supprimé, voir alumni.sql)
export const isHidden = row => isYearOver(row) && row.alumni_ok !== true;

export const MIN_YEAR = 2010;
