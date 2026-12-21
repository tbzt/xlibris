// Fiche copiée depuis une page (S36) : un favori « Copier la fiche » (bookmarklet), cliqué sur la page d'un ouvrage
// dans le navigateur de l'utilisateur, copie l'adresse et le HTML de la page dans le presse-papiers ; collé dans le
// Scanner ou dans « Modifier », ce texte est lu par les mêmes analyses que les pages lues par le relais.
//
// Pourquoi : certains sites (le GRoG) ne répondent pas au relais, et les ouvrages épuisés n'ont souvent ni page
// Black Book ni page Philibert. Ici la page est déjà affichée chez l'utilisateur : aucune requête de plus vers le
// site, aucun envoi ailleurs (le presse-papiers reste sur l'appareil). Le HTML collé est traité comme du texte
// (expressions régulières), jamais inséré dans la page.

export const CLIP_PREFIX = 'XLIBRIS-PAGE ';
const MAX_CHARS = 6 * 1024 * 1024;

/**
 * Code du favori. Retire les scripts (sauf JSON-LD), styles, SVG, iframes, menus, pied de page et commentaires (les formulaires restent : prix ou options d'une boutique), et
 * resserre les espaces : la copie reste petite (le presse-papiers d'Android refuse les textes trop longs).
 *
 * Copie : essayée tout de suite (ordinateur) ; si le navigateur la refuse — Chrome Android, favori lancé depuis la
 * barre d'adresse, donc sans geste sur la page (constaté par l'utilisateur le 2026-12-21) —, un panneau en bas de la
 * page propose « Copier » : le toucher est le geste qui autorise la copie. Éléments créés un à un (pas d'innerHTML,
 * refusé par certains sites) ; couleurs fixes, le panneau s'affiche sur un site tiers, hors des thèmes de l'application.
 */
export const BOOKMARKLET_SOURCE = `(()=>{
const h=document.documentElement.outerHTML
.replace(/<script\\b(?![^>]*ld\\+json)[\\s\\S]*?<\\/script>/gi,'')
.replace(/<(style|svg|noscript|iframe|nav|footer|template)\\b[\\s\\S]*?<\\/\\1>/gi,'')
.replace(/<!--[\\s\\S]*?-->/g,'').replace(/\\s{2,}/g,' ');
const t='${CLIP_PREFIX}'+JSON.stringify({v:1,url:location.href,n:h.length,html:h});
const kb=Math.round(t.length/1024);
const old=()=>{const a=document.createElement('textarea');a.value=t;a.setAttribute('readonly','');
a.style.cssText='position:fixed;top:0;left:0;opacity:0';document.body.append(a);a.focus();a.select();
a.setSelectionRange(0,t.length);let d=false;try{d=document.execCommand('copy');}catch(e){}a.remove();return d;};
const copy=()=>navigator.clipboard&&window.isSecureContext
?navigator.clipboard.writeText(t).then(()=>true,()=>old()):Promise.resolve(old());
document.getElementById('xlibris-clip')?.remove();
const p=document.createElement('div');p.id='xlibris-clip';p.setAttribute('role','dialog');
p.style.cssText='position:fixed;left:8px;right:8px;bottom:8px;z-index:2147483647;padding:12px 16px;'
+'background:#1d1d1d;color:#fff;font:16px/1.4 sans-serif;border-radius:8px;box-shadow:0 2px 12px rgba(0,0,0,.5)';
const m=document.createElement('p');m.style.cssText='margin:0 0 8px;color:#fff';
const b=(l,f)=>{const x=document.createElement('button');x.type='button';x.textContent=l;x.onclick=f;
x.style.cssText='min-height:44px;margin-right:8px;padding:0 16px;font:inherit;color:#1d1d1d;background:#f2e6c9;border:0;border-radius:4px';return x;};
const done=()=>{m.textContent='Fiche copiée ('+kb+' Ko). Collez-la dans le Scanner (Ajouter) ou dans « Modifier » de la Bibliothèque.';c.remove();};
const c=b('Copier la fiche',()=>copy().then(o=>o?done():m.textContent='Copie refusée par ce navigateur.'));
p.append(m,c,b('Fermer',()=>p.remove()));
m.textContent='Fiche de cette page prête ('+kb+' Ko) : touchez « Copier la fiche ».';
document.body.append(p);
copy().then(o=>{if(o)done();});
})()`;

/** Adresse du favori : une ligne, encodée (« % », « # », espaces). */
export const bookmarkletHref = () => `javascript:${encodeURIComponent(BOOKMARKLET_SOURCE.replace(/\n/g, ''))}`;

const kilo = (chars) => `${Math.max(1, Math.round(chars / 1024))} Ko`;

/** Fiche coupée : taille annoncée par le favori (n, depuis 1.20.2) et taille reçue de la page ; null si illisible. */
export function truncatedClip(body) {
  const expected = Number(body.match(/^\{"v":\d+,"url":"(?:[^"\\]|\\.)*","n":(\d+),/)?.[1]) || null;
  const start = body.indexOf(',"html":"');
  return start < 0 ? null : { expected, received: body.length - start - 9 };
}

/** Le texte collé est-il une fiche copiée ? */
export const isClip = (text) => typeof text === 'string' && text.trimStart().startsWith(CLIP_PREFIX);

/** Texte collé → { url, html } ; lève une erreur lisible s'il est abîmé. */
export function parseClip(text) {
  if (!isClip(text)) throw new Error('Ce texte n\'est pas une fiche copiée par le favori « Copier la fiche ».');
  if (text.length > MAX_CHARS) throw new Error('Fiche copiée trop volumineuse.');
  const body = text.trim().slice(CLIP_PREFIX.length);
  let data;
  try {
    data = JSON.parse(body);
  } catch {
    // S36 (1.20.2) : sur Android, la fiche collée dans un champ par le clavier arrive parfois coupée (constaté par
    // l'utilisateur : « Fiche copiée incomplète », alors que la même copie est entière ailleurs).
    const cut = truncatedClip(body);
    const sizes = cut?.expected ? ` (${kilo(cut.received)} reçus sur ${kilo(cut.expected)})` : '';
    throw new Error(`Fiche copiée coupée au collage${sizes} : touchez plutôt « Coller la fiche », qui lit le presse-papiers directement.`);
  }
  let url;
  try {
    url = new URL(data?.url);
  } catch {
    throw new Error('Fiche copiée sans adresse lisible.');
  }
  if (!/^https?:$/.test(url.protocol) || typeof data.html !== 'string') throw new Error('Fiche copiée illisible.');
  url.hash = '';
  return { url: url.toString(), html: data.html };
}

/** Le navigateur sait-il lire le presse-papiers sur demande (bouton « Coller la fiche ») ? */
export const canReadClipboard = () => Boolean(globalThis.navigator?.clipboard?.readText);

/**
 * Fiche lue dans le presse-papiers (S36, 1.20.2), sans passer par le clavier qui peut la couper. Chrome demande
 * l'autorisation la première fois (ou affiche « Coller » à toucher). Lève une erreur lisible.
 */
export async function clipFromClipboard() {
  let text;
  try {
    text = await navigator.clipboard.readText();
  } catch {
    throw new Error('Lecture du presse-papiers refusée : autorisez-la quand Chrome la demande, ou collez la fiche dans le champ.');
  }
  if (!isClip(text)) throw new Error('Le presse-papiers ne contient pas de fiche : sur la page de l\'ouvrage, touchez d\'abord « Copier la fiche ».');
  return text;
}
