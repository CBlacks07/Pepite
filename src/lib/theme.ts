// Couleurs dont le navigateur a besoin hors CSS (manifeste PWA, barre d'adresse).
// Elles reprennent les jetons --screen et --brand de src/app/globals.css.
export const THEME = {
  light: { screen: '#f4f7f3', brand: '#0d5c4e' },
  dark: { screen: '#101b19', brand: '#45b79a' },
} as const;
