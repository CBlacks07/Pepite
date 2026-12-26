'use client';

/**
 * Réduit une photo sur le téléphone avant l'envoi : 1600 px au plus sur le grand côté,
 * en JPEG. Une pièce d'identité reste lisible, et l'envoi passe même en 3G.
 * Les métadonnées (position GPS, modèle du téléphone) disparaissent au passage.
 */
export async function shrinkPhoto(file: File, maxSide = 1600): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error("Ce fichier n'est pas une photo.");
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Photo illisible sur ce téléphone.');
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  // On baisse la qualité jusqu'à passer sous 1,2 Mo.
  for (const quality of [0.85, 0.75, 0.65, 0.55]) {
    const url = canvas.toDataURL('image/jpeg', quality);
    if (url.length * 0.75 < 1_200_000) return url;
  }
  throw new Error('Photo trop lourde : reprends-la avec moins de zoom.');
}
