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
 * Code du favori. Retire les scripts (sauf JSON-LD), styles, SVG, iframes et commentaires pour alléger la copie ;
 * presse-papiers moderne, sinon ancienne commande de copie ; message à la fin.
 */
export const BOOKMARKLET_SOURCE = `(()=>{
const h=document.documentElement.outerHTML
.replace(/<script\\b(?![^>]*ld\\+json)[\\s\\S]*?<\\/script>/gi,'')
.replace(/<(style|svg|noscript|iframe)\\b[\\s\\S]*?<\\/\\1>/gi,'')
.replace(/<!--[\\s\\S]*?-->/g,'');
const t='${CLIP_PREFIX}'+JSON.stringify({v:1,url:location.href,html:h});
const ok=()=>alert('Fiche copiée ('+Math.round(t.length/1024)+' Ko). Collez-la dans le Scanner (Ajouter) ou dans Modifier de la Bibliothèque.');
const old=()=>{const a=document.createElement('textarea');a.value=t;document.body.append(a);a.select();
const done=document.execCommand('copy');a.remove();done?ok():alert('Ce site refuse la copie.');};
navigator.clipboard&&window.isSecureContext?navigator.clipboard.writeText(t).then(ok,old):old();
})()`;

/** Adresse du favori : une ligne, encodée (« % », « # », espaces). */
export const bookmarkletHref = () => `javascript:${encodeURIComponent(BOOKMARKLET_SOURCE.replace(/\n/g, ''))}`;

/** Le texte collé est-il une fiche copiée ? */
export const isClip = (text) => typeof text === 'string' && text.trimStart().startsWith(CLIP_PREFIX);

/** Texte collé → { url, html } ; lève une erreur lisible s'il est abîmé. */
export function parseClip(text) {
  if (!isClip(text)) throw new Error('Ce texte n\'est pas une fiche copiée par le favori « Copier la fiche ».');
  if (text.length > MAX_CHARS) throw new Error('Fiche copiée trop volumineuse.');
  let data;
  try {
    data = JSON.parse(text.trimStart().slice(CLIP_PREFIX.length));
  } catch {
    throw new Error('Fiche copiée incomplète : recopiez-la depuis la page.');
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
