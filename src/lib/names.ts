// Comparaison des prénoms, la même que name_key() en base (migration 012) :
// sans majuscules, sans accents, espaces simplifiés. « KOFFI » = « Kôffi » ; « Koffi M. » est différent.
export function nameKey(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

/** Exemples de précisions proposées quand un prénom est déjà pris dans un cercle. */
export function nameHint(name: string): string {
  const n = name.trim() || 'Koffi';
  return `${n} M., ${n} de Bè, Grand ${n}`;
}
