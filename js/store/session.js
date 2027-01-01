// Une session perdue de vue (S202) : Firebase annonce « déconnecté » quand le stockage de l'appareil tarde à répondre, alors que la
// connexion y est toujours. Un appareil connecté la dernière fois recharge donc la page, une fois, avant de redemander Google.

const KNOWN = 'bibliotheque.connecte';
const TRIED = 'bibliotheque.connecte.essai';
const safely = (act) => { try { return act(); } catch { return null; } };

/** Connexion faite (true) ou quittée par un geste (false). */
export function rememberSession(on, { local = globalThis.localStorage, session = globalThis.sessionStorage } = {}) {
  safely(() => (on ? local.setItem(KNOWN, '1') : local.removeItem(KNOWN)));
  safely(() => session.removeItem(TRIED));
}

/** Faut-il recharger avant de redemander la connexion ? Une seule fois par onglet, et seulement si l'on était connecté. */
export function shouldRetrySession({ local = globalThis.localStorage, session = globalThis.sessionStorage } = {}) {
  return safely(() => {
    if (!local.getItem(KNOWN) || session.getItem(TRIED)) return false;
    session.setItem(TRIED, '1');
    return session.getItem(TRIED) === '1'; // sans mémoire d'onglet, pas de rechargement : il se répéterait
  }) ?? false;
}
