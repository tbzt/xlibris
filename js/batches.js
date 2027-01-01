// Lots d'écritures Firestore (S59). Fonction pure.
// Un lot est une seule requête : 500 écritures et 10 Mio au plus (documentation des quotas). Des vignettes de couverture, jusqu'à
// 200 Ko chacune, dépassent la seconde limite bien avant la première.

export const MAX_WRITES = 450;
export const MAX_BYTES = 4 * 1024 * 1024; // marge : la taille est estimée d'après le JSON

/** Taille approchée d'un document à écrire. */
export const sizeOf = (data) => JSON.stringify(data)?.length ?? 0;

/** Découpe les opérations (fonctions, avec leur taille dans .size) en lots, dans l'ordre ; alone(operation) : elle a son lot à elle. */
export function packOperations(operations, { writes = MAX_WRITES, bytes = MAX_BYTES, alone = () => false } = {}) {
  const lots = [];
  let total = 0;
  let closed = false; // le dernier lot ne reçoit plus rien
  for (const operation of operations) {
    const size = operation.size ?? 0;
    const current = lots.at(-1);
    const single = alone(operation);
    if (!current || closed || single || current.length >= writes || total + size > bytes) {
      lots.push([operation]);
      total = size;
    } else {
      current.push(operation);
      total += size;
    }
    closed = single;
  }
  return lots;
}
