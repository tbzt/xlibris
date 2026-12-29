// Passer d'un volume à l'autre (S158) : la fiche suit le doigt et la suivante est déjà là, dessinée d'avance. Une valeur, 0 la fiche ouverte,
// 1 sa voisine (gesture.js) ; le doigt la tient, les flèches et le clavier l'envoient. Chaque style a son passage : au Classique la page se
// tourne, au Cabinet on longe le mur, au Rayonnage un livre rentre au rayon pendant que l'autre en sort.

import { calm, clamp, spring } from './gesture.js';
import { lift, volume } from './take.js';
import { el } from './dom.js';

const KEEP = .33; // part de l'écran au-delà de laquelle on passe, sans élan
const LEAST = .08; // en deçà, même vif : un doigt qui revient à son départ le dépasse toujours un peu
const FLICK = .25; // px/ms : un geste vif suffit, dans son sens ; dans l'autre, il ramène
const px = (x, y = 0) => `translate3d(${x}px, ${y}px, 0)`;

/** Fin du geste. at : part parcourue (0 à 1) ; speed : px/ms, positive vers la voisine. */
export const passes = (at, speed) => (at > LEAST && speed > FLICK) || (at > KEEP && speed > -FLICK);
/** Au bout de la rangée : la fiche cède un peu, de moins en moins. */
export const yields = (dx, width) => Math.sign(dx) * width * .16 * (1 - Math.exp(-Math.abs(dx) / (width * .45)));

/** Au mur : les deux fiches se touchent ; les voisins accrochés arrivent un peu après leur volume. */
function along(record, beside, direction) {
  const width = record.clientWidth;
  const hung = beside.querySelectorAll('.scene');
  return {
    pose(p) {
      record.style.transform = px(-direction * width * p);
      beside.style.transform = px(direction * width * (1 - p));
      for (const group of hung) group.style.transform = px(direction * 56 * (1 - clamp(p)));
    },
    end() { for (const group of hung) group.style.transform = ''; },
  };
}

/** La page de droite se soulève et tourne autour du dos, à gauche de l'écran ; vers l'arrière, elle en revient. Son bord suit le doigt. */
function turn(record, beside, direction) {
  const leaf = direction > 0 ? record : beside;
  const under = direction > 0 ? beside : record;
  const shade = el('div', { className: 'leaf-shade' });
  shade.style.visibility = 'visible'; // sous la fiche, la vue est cachée, et l'ombre avec elle
  leaf.classList.add('is-leaf');
  record.parentElement.append(shade);
  under.style.zIndex = '19';
  shade.style.zIndex = '20';
  leaf.style.zIndex = '21';
  return {
    pose(p) {
      const lifted = direction > 0 ? p : 1 - p;
      leaf.style.transform = `perspective(2400px) rotateY(${-Math.acos(clamp(1 - lifted)) * 180 / Math.PI}deg)`;
      shade.style.opacity = String(1 - clamp(lifted));
    },
    end() {
      shade.remove();
      leaf.classList.remove('is-leaf');
    },
  };
}

/** Double page (grand écran) : le feuillet du milieu tourne, une page de chaque volume au recto et au verso. */
function turnSpread(record, beside, direction) {
  const face = (source, half) => {
    const node = source.cloneNode(true);
    node.removeAttribute('id');
    node.classList.add('is-half');
    node.style.clipPath = half === 'right' ? 'inset(0 0 0 50%)' : 'inset(0 50% 0 0)';
    return node;
  };
  const [near, far] = direction > 0 ? ['right', 'left'] : ['left', 'right'];
  const front = face(record, near);
  const back = face(beside, far);
  for (const node of [front, back]) node.inert = true;
  record.parentElement.append(front, back);
  front.scrollTop = record.scrollTop;
  beside.style.zIndex = '19';
  // Dessous : la page ouverte, moins la moitié soulevée ; la fiche voisine y paraît
  record.style.clipPath = near === 'right' ? 'inset(0 50% 0 0)' : 'inset(0 0 0 50%)';
  front.style.zIndex = back.style.zIndex = '21';
  return {
    pose(p) {
      const angle = 180 * clamp(p);
      front.style.transform = `perspective(2800px) rotateY(${-direction * angle}deg)`;
      back.style.transform = `perspective(2800px) rotateY(${direction * (180 - angle)}deg)`;
      front.style.visibility = angle < 90 ? '' : 'hidden';
      back.style.visibility = angle < 90 ? 'hidden' : '';
    },
    end() {
      front.remove();
      back.remove();
      record.style.clipPath = '';
    },
  };
}

/** Au rayon : la bande glisse d'une place, le livre y rentre, son voisin en sort, et le papier posé sur la table suit le doigt. null si le rayon n'est pas en vue. */
function shelve(record, beside, direction) {
  const [here, there] = [record, beside].map((root) => root.querySelector('.record-shelf'));
  if (!here || !there || record.scrollTop > 40) return null;
  const spineIn = (shelf, id) => shelf.querySelector(`[data-id="${CSS.escape(id)}"]:not(.spine-ghost)`);
  const [leaves, comes] = [spineIn(there, record.dataset.volume), spineIn(here, beside.dataset.volume)];
  const covers = [record, beside].map((root) => root.querySelector('.record-cover'));
  if (!leaves || !comes || covers.some((cover) => !cover)) return null;
  // Même rayon dans les deux fiches : un dos présent dans l'une et l'autre dit de combien la bande glisse
  const common = [...here.querySelectorAll('[data-id]')].find((node) => there.querySelector(`[data-id="${CSS.escape(node.dataset.id)}"]`));
  const slip = common ? there.querySelector(`[data-id="${CSS.escape(common.dataset.id)}"]`).getBoundingClientRect().left - common.getBoundingClientRect().left : 0;
  const width = record.clientWidth;
  const table = (root) => [...root.children].filter((node) => !node.matches('.record-top, .record-shelf, .record-bar'));
  const [mine, theirs] = [table(record), table(beside)];
  const strips = [here, there].map((shelf) => shelf.querySelector('ul'));
  const out = volume(lift(leaves), covers[0]);
  const into = volume(lift(comes), covers[1]);
  beside.classList.add('is-over');
  for (const cover of covers) cover.style.visibility = 'hidden';
  for (const node of [leaves, comes]) node.style.visibility = 'hidden';
  return {
    pose(p) {
      const arc = 4 * clamp(p) * (1 - clamp(p));
      out.pose(1 - p);
      into.pose(p);
      out.shift(-direction * width * .3 * arc);
      into.shift(direction * width * .3 * arc);
      strips[0].style.transform = px(slip * p);
      strips[1].style.transform = px(-slip * (1 - p));
      beside.style.setProperty('--seen', String(clamp(p * 1.6 - .3)));
      beside.classList.toggle('is-half-way', p >= .5); // les statuts du bas changent d'un coup, à mi-chemin
      for (const node of mine) node.style.transform = px(-direction * width * p);
      for (const node of theirs) node.style.transform = px(direction * width * (1 - p));
    },
    end() {
      out.end();
      into.end();
      beside.classList.remove('is-over', 'is-half-way');
      beside.style.removeProperty('--seen');
      for (const cover of covers) cover.style.visibility = '';
      for (const node of [leaves, comes]) node.style.visibility = '';
      for (const node of [...strips, ...mine, ...theirs]) node.style.transform = '';
    },
  };
}

/**
 * record : la fiche ouverte. besideOf(direction) → la fiche voisine, dessinée, mise en page et invisible (« is-waiting »), à côté d'elle, ou null ; commit(direction) l'ouvre
 * vraiment, sans rien changer à l'écran. style() ; spread() : la fiche est-elle une double page.
 */
export function createPassage(record, { besideOf, commit, style, spread }) {
  let scene = null; // { direction, beside, pose, end }
  let landing = false;
  const hand = spring(0, (p) => scene?.pose(p));

  function clear() {
    hand.stop();
    const { beside, end } = scene;
    end();
    scene = null;
    landing = false;
    for (const node of [record, beside]) Object.assign(node.style, { transform: '', zIndex: '', willChange: '' });
    beside.classList.add('is-waiting');
    // Remise en place prise en compte avant de rendre à la fiche sa transition de tiroir : sinon elle revient du bord de l'écran (1.128.1)
    void getComputedStyle(record).transform;
    record.classList.remove('is-passing');
  }
  const land = () => {
    const { direction } = scene;
    clear();
    commit(direction);
  };
  function begin(direction) {
    const beside = besideOf(direction);
    if (!beside) return false;
    record.style.translate = '';
    beside.classList.remove('is-waiting');
    beside.scrollTop = 0;
    record.classList.add('is-passing');
    const make = { cabinet: along, classique: spread() ? turnSpread : turn, rayonnage: shelve }[style()] ?? along;
    scene = { direction, beside, ...(make(record, beside, direction) ?? along(record, beside, direction)) };
    for (const node of [record, beside]) node.style.willChange = 'transform';
    hand.set(0);
    return true;
  }
  /** Va tout de suite au bout de ce qui est commencé : un autre geste l'attend. */
  function finish() {
    if (!scene) return;
    if (landing) land();
    else clear();
  }
  return {
    finish,
    isBusy: () => Boolean(scene),
    /** Sous le doigt : dx, sa course depuis le départ (négative vers la gauche : le volume suivant). */
    drag(dx) {
      const direction = dx < 0 ? 1 : -1;
      if (scene && scene.direction !== direction) clear(); // le doigt est repassé par son départ
      if (dx && !scene && !begin(direction)) {
        record.style.translate = `${yields(dx, record.clientWidth)}px 0`;
        return;
      }
      if (scene) hand.set(clamp(Math.abs(dx) / record.clientWidth));
    },
    /** Le doigt se lève ; speed : px/ms, dans le sens de dx. Le ressort repart de l'élan du doigt. */
    release(speed = 0, cancelled = false) {
      if (!scene) {
        const { translate } = record.style;
        record.style.translate = '';
        if (translate && !calm()) record.animate([{ translate }, { translate: '0 0' }], { duration: 260, easing: 'cubic-bezier(.2, .8, .2, 1)' });
        return;
      }
      const toward = -scene.direction * speed;
      landing = !cancelled && passes(hand.state.x, toward);
      hand.state.speed = clamp(toward * 1000 / record.clientWidth, -6, 6);
      if (landing) hand.go(1, land);
      else hand.go(0, clear);
    },
    /** Flèches, boutons : le même passage, sans doigt. false s'il n'y a pas de fiche voisine à montrer. */
    go(direction) {
      finish();
      if (calm() || !begin(direction)) return false;
      landing = true;
      hand.go(1, land);
      return true;
    },
  };
}
