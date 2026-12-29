/**
 * Crée un élément. Les clés contenant « - », role et list (propriété en lecture seule : lien vers un datalist)
 * deviennent des attributs, les autres des propriétés.
 */
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (name.includes('-') || name === 'role' || name === 'list') node.setAttribute(name, value);
    else node[name] = value;
  }
  node.append(...children.filter((child) => child != null && child !== false && child !== ''));
  return node;
}

/** Guillemets et ponctuation double liés à leur mot : jamais seuls au bout d'une ligne (S160). */
export const bound = (text) => text.replace(/« /g, '«\u00a0').replace(/ ([»?!:;])/g, '\u00a0$1');

/** Icône au trait (S46), décorative : le nom accessible est porté par le bouton. Dessins : css/base.css, --i-*. */
export const icon = (name) => el('span', { className: `icon icon-${name}`, 'aria-hidden': 'true' });
