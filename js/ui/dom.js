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
