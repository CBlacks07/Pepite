// Numéros WhatsApp. Un numéro à 8 chiffres sans indicatif est considéré comme togolais (+228).
// Importable côté client (aperçu dans le profil) comme côté serveur (validation).

/** « 90 12 34 56 », « +228 90123456 », « 0022890123456 » -> « +22890123456 ». null si invalide. */
export function normalizeWhatsapp(input: string): string | null {
  let s = input.replace(/[\s.\-()]/g, '');
  if (s.startsWith('00')) s = '+' + s.slice(2);
  if (!s.startsWith('+')) {
    if (/^\d{8}$/.test(s)) s = '+228' + s;
    else return null;
  }
  return /^\+[1-9]\d{7,14}$/.test(s) ? s : null;
}

/** « +22890123456 » -> « +228 90 12 34 56 » (lecture plus facile). */
export function formatWhatsapp(n: string): string {
  if (n.startsWith('+228') && n.length === 12) {
    const d = n.slice(4);
    return `+228 ${d.slice(0, 2)} ${d.slice(2, 4)} ${d.slice(4, 6)} ${d.slice(6)}`;
  }
  return n;
}

/** Lien qui ouvre une conversation WhatsApp avec ce numéro (texte facultatif). */
export function whatsappChatLink(n: string, text?: string): string {
  return `https://wa.me/${n.replace('+', '')}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
}

/** Lien qui ouvre WhatsApp pour partager un texte (l'utilisateur choisit la conversation). */
export function whatsappShareLink(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}
