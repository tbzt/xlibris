// La copie hors ligne (S195) : sans demande de notre part, un navigateur à court de place peut l'effacer, avec ce qui n'est pas encore envoyé.

/** La copie est-elle à l'abri ? true, false, ou null si le navigateur ne sait pas le dire. */
export const isCopyKept = async (storage = globalThis.navigator?.storage) => {
  try { return (await storage?.persisted?.()) ?? null; } catch { return null; }
};

/** Demande au navigateur de la garder. Chrome décide seul, sans rien afficher ; Firefox pose la question une fois. */
export async function keepCopy(storage = globalThis.navigator?.storage) {
  try { return (await isCopyKept(storage)) || ((await storage?.persist?.()) ?? null); } catch { return null; }
}
