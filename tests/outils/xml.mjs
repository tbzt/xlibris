// DOMParser minimal pour les notices de la BnF (absent de Node) : éléments, attributs, texte ; rien d'autre.
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: '\'' };
const decode = (text) => text.replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16))).replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code))).replace(/&(\w+);/g, (all, name) => ENTITIES[name] ?? all);
class Node {
  constructor(name, attributes = {}) { Object.assign(this, { localName: name.split(':').pop(), attributes, children: [], own: '' }); }
  getAttribute(name) { return this.attributes[name] ?? null; }
  get textContent() { return this.own + this.children.map((child) => child.textContent).join(''); }
  getElementsByTagNameNS(_, name) { return this.children.flatMap((child) => [...(child.localName === name && !(name === 'record' && !child.children.some(({ localName }) => localName === 'datafield')) ? [child] : []), ...child.getElementsByTagNameNS(_, name)]); }
  querySelector() { return null; }
}
export function installXml() {
  globalThis.DOMParser = class {
    parseFromString(xml) {
      const root = new Node('document');
      const stack = [root];
      for (const [, close, name, attributes, self, text] of xml.replace(/<!--[\s\S]*?-->|<\?[\s\S]*?\?>/g, '').matchAll(/<(\/?)([\w:]+)([^>]*?)(\/?)>|([^<]+)/g)) {
        if (text !== undefined) stack.at(-1).own += decode(text);
        else if (close) stack.pop();
        else {
          const node = new Node(name, Object.fromEntries([...attributes.matchAll(/([\w:]+)="([^"]*)"/g)].map(([, key, value]) => [key, decode(value)])));
          stack.at(-1).children.push(node);
          if (!self) stack.push(node);
        }
      }
      return root;
    }
  };
}
