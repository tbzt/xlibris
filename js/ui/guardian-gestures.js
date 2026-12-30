// Les gestes du gardien quand il passe (docs/brief-gardien.md § 4 et 5) : des poses, des accessoires et des regards, sans rien qui touche à
// la page. js/visits.js choisit lequel ; js/ui/guardian-visit.js le joue ; les accessoires sont dessinés dans js/ui/guardian-figure.js.
//
// Un geste : { duration: ms, shown: part du dessin à montrer, poses, looks: [[moment, 'is-greeted' | 'is-drowsy' | 'is-dozing' | '']], props }. Une
// pose { hit: true } est un choc ; entre les poses, l'allure vient de js/ui/guardian-motion.js. Un accessoire : { name, carried: il suit
// le corps, sinon il reste en place, devant ; origin: point d'attache, poses }. Moments de 0 à 1.

/** Part du dessin que montrent ses seuls yeux. */
export const EYES = 0.42;
const rise = (percent, turn = 0) => `translateY(${percent}%) rotate(${turn}deg)`;
const OUT = { transform: rise(104) };
const at = (offset, transform, opacity) => ({ offset, transform, ...(opacity == null ? {} : { opacity }) });
const still = (from, to, percent = 2) => [at(from, rise(percent)), at(to, rise(percent))];
/** Point du dessin (viewBox 0 22 240 232) en pourcentage. */
const pivot = (x, y) => `${((x / 240) * 100).toFixed(1)}% ${(((y - 22) / 232) * 100).toFixed(1)}%`;
/** Un objet posé devant lui : il monte avec lui et repart le dernier. */
const standing = (...middle) => [{ transform: 'translateY(45%)' }, at(0.16, 'none'), ...middle, at(0.92, 'none'), { transform: 'translateY(45%)' }];
const leaning = (from) => standing(at(from, 'rotate(-13deg)'), at(from + 0.07, 'rotate(3deg)'), at(from + 0.11, 'none')).map((pose, index) => (index < 2 ? { ...pose, transform: `${index ? '' : 'translateY(45%) '}rotate(-13deg)` } : pose));

export const GESTURES = {
  guetter: { duration: 2600, shown: EYES, poses: [OUT, at(0.16, rise(60)), at(0.3, rise(64)), at(0.5, rise(60, -2)), at(0.84, rise(60, 2)), OUT] },
  saluer: { duration: 3000, shown: 1, looks: [[0.2, 'is-greeted']], poses: [OUT, at(0.16, rise(0)), at(0.24, rise(4)), at(0.84, rise(3)), OUT] },
  // Selon son caractère.
  pencher: { duration: 2900, shown: 1, poses: [OUT, at(0.2, rise(2)), at(0.42, rise(2, -7)), at(0.62, rise(2, 6)), at(0.82, rise(2)), OUT] },
  grimper: {
    duration: 3200, shown: 1,
    poses: [OUT, at(0.09, rise(66, 6)), at(0.15, rise(70, 4)), at(0.24, rise(34, -6)), at(0.3, rise(38, -4)), at(0.39, rise(2)), at(0.48, rise(2, 5)), at(0.55, rise(4, 4)), at(0.62, rise(2)), at(0.84, rise(2)), OUT],
    props: [{ name: 'drapeau', origin: pivot(214, 254), poses: [{ transform: 'translateY(-14%)', opacity: 0 }, at(0.44, 'translateY(-14%)', 0), at(0.48, 'translateY(-14%)', 1), { ...at(0.55, 'none', 1), hit: true }, at(0.6, 'rotate(5deg)', 1), at(0.66, 'rotate(-3deg)', 1), at(0.72, 'none', 1), at(0.92, 'none', 1), { transform: 'translateY(45%)', opacity: 1 }] }],
  },
  flotter: { duration: 3000, shown: 1, poses: [OUT, at(0.28, rise(4)), at(0.52, rise(0, 180)), at(0.72, rise(3, 186)), OUT] },
  inspecter: {
    duration: 3200, shown: 1, poses: [OUT, at(0.16, rise(2)), at(0.4, rise(4, -6)), at(0.58, rise(4, -4)), at(0.74, rise(2, 5)), at(0.84, rise(2)), OUT],
    props: [
      { name: 'loupe', carried: true, poses: [{ transform: 'translate(17%, 58%)' }, at(0.2, 'translate(17%, 58%)'), at(0.34, 'none'), at(0.72, 'none'), at(0.84, 'translate(17%, 58%)'), { transform: 'translate(17%, 58%)' }] },
      { name: 'oeil', carried: true, poses: [{ opacity: 0 }, at(0.31, 'none', 0), at(0.35, 'none', 1), at(0.71, 'none', 1), at(0.74, 'none', 0), { opacity: 0 }] },
    ],
  },
  cacher: { duration: 2800, shown: EYES, looks: [[0, 'is-greeted']], poses: [OUT, at(0.12, rise(66)), at(0.3, rise(66)), at(0.36, rise(104)), at(0.52, rise(104)), at(0.64, rise(72)), at(0.86, rise(70, 2)), at(0.92, rise(104)), OUT] },
  renverser: {
    duration: 3200, shown: 1, looks: [[0.36, 'is-greeted'], [0.62, '']], poses: [OUT, at(0.16, rise(2)), at(0.26, rise(3, -8)), at(0.34, rise(2)), at(0.52, rise(2)), at(0.6, rise(6, -7)), at(0.74, rise(2)), at(0.84, rise(2)), OUT],
    props: [{ name: 'livre', origin: pivot(30, 254), poses: standing(at(0.26, 'none'), { ...at(0.36, 'rotate(90deg)'), hit: true }, at(0.39, 'rotate(84deg)'), { ...at(0.42, 'rotate(90deg)'), hit: true }, at(0.58, 'rotate(90deg)'), at(0.7, 'none')) }],
  },
  redresser: {
    duration: 3200, shown: 1, poses: [OUT, at(0.16, rise(2)), at(0.28, rise(3, -5)), at(0.62, rise(3, -3)), at(0.7, rise(2)), at(0.75, rise(-1)), at(0.8, rise(2)), at(0.85, rise(2)), OUT],
    props: [['tome1', 24, 0.3], ['tome2', 38, 0.41], ['tome3', 54, 0.52]].map(([name, x, from]) => ({ name, origin: pivot(x, 254), poses: leaning(from) })),
  },
  somnoler: {
    duration: 3200, shown: 1, looks: [[0.18, 'is-drowsy'], [0.36, 'is-dozing'], [0.76, 'is-greeted']], poses: [OUT, at(0.16, rise(2)), at(0.32, rise(6, 3)), at(0.5, rise(9, 8)), at(0.62, rise(7, 7)), at(0.75, rise(9, 8)), at(0.79, rise(0, -2)), at(0.86, rise(2)), OUT],
    props: [{ name: 'ouvert', poses: standing() }],
  },
  // Selon ce qui vient de se passer.
  attraper: {
    duration: 3000, shown: 1, looks: [[0.2, 'is-greeted'], [0.7, '']], poses: [OUT, at(0.15, rise(6)), at(0.32, rise(8)), at(0.42, rise(0, 4)), at(0.5, rise(5, 2)), at(0.58, rise(2)), at(0.84, rise(2)), OUT],
    props: [{ name: 'etoile', carried: true, origin: pivot(204, 134), poses: [{ transform: 'translate(3%, -60%) rotate(-140deg)', opacity: 0 }, at(0.17, 'translate(3%, -60%) rotate(-140deg)', 0), at(0.22, 'translate(3%, -52%) rotate(-110deg)', 1), at(0.42, 'none', 1), at(0.5, 'scale(1.25)', 1), at(0.58, 'none', 1), { transform: 'none', opacity: 1 }] }],
  },
  ecarter: {
    duration: 3200, shown: 1, looks: [[0.56, 'is-greeted']], poses: [OUT, at(0.14, rise(2)), at(0.24, rise(2, -4)), at(0.34, rise(64)), at(0.56, rise(64)), at(0.68, rise(2, 5)), ...still(0.78, 0.86), OUT],
    props: [{ name: 'partant', poses: [{ transform: 'translate(-72%, 6%) rotate(-5deg)' }, at(0.22, 'translate(-72%, 6%) rotate(-5deg)'), at(0.42, 'translate(0, 0)'), at(0.62, 'translate(72%, -8%) rotate(5deg)'), { transform: 'translate(72%, -8%) rotate(5deg)' }] }],
  },
};
