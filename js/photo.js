// Vignette de couverture à partir d'une photo : réduite et compressée pour tenir dans un document Firestore.

const MAX_SIDE = 480; // px, côté le plus long : net sur le mur (≈ 160 px affichés, écrans denses)
const QUALITY = 0.8;
const MAX_BYTES = 200_000; // très en dessous de la limite de 1 Mio d'un document

/** Fichier image (photo, capture) → data URL JPEG. Lève une erreur lisible. */
export async function photoToDataUrl(file) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error('Image illisible : choisissez une photo JPEG ou PNG.');
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  for (const quality of [QUALITY, 0.65, 0.5]) {
    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    if (dataUrl.length <= MAX_BYTES) return dataUrl;
  }
  throw new Error('Photo trop lourde, même compressée.');
}
