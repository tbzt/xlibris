// Ajouter un magazine (S170) : quel titre, quel numéro, et le suivant sans rien retaper. Rien d'autre n'est obligatoire. La saisie libre
// n'attend aucune réponse du réseau ; la BnF n'est interrogée que sur demande, et ne connaît que les titres.

import { fitsEra, knownPeriodicals, matchPeriodicals, nameAsWritten, periodicalFacts, periodicalRecord, plainName, periodicalId, resolveTitle, suggestedIssue, buildIssue } from '../periodicals.js';
import { readIssue, readPrice } from '../press-code.js';
import { cleanIssue, issueText, issueTitle, parsePeriod, periodText, sameIssue } from '../issues.js';
import { POSSESSION_LABELS } from '../schema.js';
import { countOf } from '../words.js';
import { photoToDataUrl } from '../photo.js';
import { withText } from '../texts.js';
import { el } from './dom.js';

const SHOWN = 6;

/** Prix lu en euros, null si vide ; lève une erreur si illisible. */
function priceIn(text) {
  const value = text.trim().replace(',', '.').replace(/\s*€$/, '');
  if (!value) return null;
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0) throw new Error('Prix illisible : indiquez un nombre, par exemple 6,90.');
  return amount;
}

/**
 * Le formulaire. seed : { nom, numero, fiche, ean, details } ; items : la bibliothèque ; records : fiches de titre ; today : jour.
 * searchTitles(text) → propositions de la BnF ; onPhoto(dataUrl | null) ; onNext(item, fiche) : ajouter, puis le suivant ;
 * otherButtons(makeItem) : les autres façons d'ajouter (souhait, emprunt, commande) ; onAdd(item, fiche) : prévenu avant chaque ajout ;
 * onCancel() ; onSearch(text) ou null : chercher ce texte dans les catalogues ; exits : les sorties, à la place de « Fermer ».
 * S178 — onRead() : photographier le sommaire, l'ours ou la ligne près du code. form.fill({ nom, fiche, numero, parution }) verse ce qui a été lu,
 * form.reading() dit où en est la saisie, form.showTexts([{ id, texte }]) montre les textes joints, gardés avec le numéro ; onDropText(id).
 * S171 — seed.press : ce que dit le code-barres (js/press-code.js) ; seed.among : les titres connus qu'il peut désigner.
 */
export function magazineForm(seed, { items, records, today, note = '', photo = null, searchTitles, onPhoto, onNext, onAdd, otherButtons, onCancel, onSearch = null, exits = null, onRead = null, onDropText = () => {} }) {
  const known = knownPeriodicals(items, records);
  let chosen = seed.nom ? { nom: seed.nom, fiche: seed.fiche ?? records.get(known.find(({ nom }) => plainName(nom) === plainName(seed.nom))?.id) ?? null } : null;
  let asked = 0;
  const { press = null, among = null } = seed;
  const seen = { tome: seed.vus?.numero ?? null, parution: seed.vus?.parution ?? null }; // S178 : lu en photo, tant que personne ne le change
  let texts = [];
  const typed = { issue: Boolean(seed.vus?.numero), price: false }; // ce que vous avez écrit vous-même n'est plus touché par le code

  const title = el('input', { id: 'magazine-title', autocomplete: 'off', value: seed.nom ?? seed.typed ?? '', placeholder: 'Casus Belli, Spirou… ou « casus 58 »' });
  const issue = el('input', { id: 'magazine-issue', autocomplete: 'off', value: seed.numero ?? '', placeholder: '58, 4001-4002 ou HS 3' });
  const choices = el('ul', { className: 'magazine-choices' });
  const facts = el('p', { className: 'note', role: 'status' });
  const owned = el('p', { className: 'same-work', role: 'status', hidden: true });
  const problem = el('p', { className: 'add-problem', role: 'alert', hidden: true });
  const say = (text) => { problem.textContent = text; problem.hidden = !text; };

  const volumesOf = (nom) => known.find((entry) => plainName(entry.nom) === plainName(nom))?.volumes ?? [];
  /** Le titre et le numéro tels qu'on les comprend à cet instant. */
  const reading = () => (chosen ? { ...chosen, numero: cleanIssue(issue.value) } : resolveTitle(title.value, issue.value, known));

  // S171 : ce que dit le code-barres. Le numéro et le prix se remplissent quand on peut les croire ; sinon ils se demandent.
  const pressNote = el('p', { className: 'magazine-press', role: 'status', hidden: !press });
  const euro = (amount) => `${amount.toLocaleString('fr', { minimumFractionDigits: 2 })} €`;
  const about = () => ({ volumes: chosen ? volumesOf(chosen.nom) : [], fiche: chosen ? records.get(periodicalId(chosen.nom)) ?? chosen.fiche : null });
  function showPress() {
    if (!press) return;
    const { volumes, fiche } = about();
    const lu = readIssue(press, { volumes, fiche });
    if (!typed.issue) issue.value = lu.numero ?? '';
    const cost = readPrice(press, { volumes, numero: issue.value, parution: parsePeriod(period.value) || '' });
    if (cost && !typed.price) price.value = cost.sur ? euro(cost.prix).replace(' €', '') : '';
    const words = lu.loin ? `Le code dit ${press.numero}, loin des numéros connus de ce titre (${[...new Set(lu.loin)].join(' à ')}) : écrivez celui de la couverture.`
      : lu.muet ? 'Pour ce titre, le code ne donne pas le numéro : écrivez celui de la couverture.'
        : lu.numero == null ? 'Le numéro n\'a pas pu être lu dans le code : écrivez celui de la couverture.'
          : lu.sur ? `Numéro lu dans le code : ${issueText(lu.numero)}.` : `Le code semble dire ${issueText(lu.numero)} : vérifiez sur la couverture.`;
    const filled = cost && readable(price.value) === cost.prix;
    pressNote.replaceChildren(words, ...(!cost ? [] : filled ? [` Prix : ${euro(cost.prix)}.`]
      : [' ', el('button', { type: 'button', className: 'link', onclick: () => { price.value = euro(cost.prix).replace(' €', ''); typed.price = true; showPress(); } }, `Reprendre le prix du code : ${euro(cost.prix)}`)]));
  }
  const readable = (text) => { try { return priceIn(text); } catch { return null; } };

  function showFacts() {
    const { nom, numero, fiche, choix } = reading();
    const here = !choix && nom && numero ? items.filter((item) => sameIssue(item, { type: 'magazine', meta: { serie: nom, tome: numero } })) : [];
    owned.hidden = !here.length;
    owned.textContent = here.length ? `${issueTitle(nom, numero)} : déjà ${POSSESSION_LABELS[here[0].possession].toLowerCase()}.` : '';
    const count = nom && !choix ? volumesOf(nom).length : 0;
    facts.textContent = [
      chosen && fiche ? periodicalFacts(fiche) : '', count ? `${countOf(count, 'numéro')} dans la bibliothèque` : '',
      fiche && numero && !fitsEra(fiche, numero) ? `la BnF ne donne pas de ${issueText(numero)} pour cette numérotation` : '',
    ].filter(Boolean).join(' · ');
  }

  /** Un titre choisi : le numéro devient le seul champ à remplir ; celui qui suit le dernier ajouté est proposé, à remplacer d'une frappe. */
  function choose({ nom, fiche = null, numero = '' }) {
    chosen = { nom, fiche };
    title.value = nom;
    choices.replaceChildren();
    search.hidden = true;
    if (numero) typed.issue ||= numero !== String(press?.numero ?? ''); // écrit avec le titre : « casus 58 »
    if (press) { if (typed.issue && numero) issue.value = numero; showPress(); }
    else if (numero || !issue.value.trim()) issue.value = numero || suggestedIssue(volumesOf(nom));
    say('');
    showFacts();
    form.start();
  }

  const option = (label, detail, onclick) => el('li', {}, el('button', { type: 'button', onclick }, el('strong', {}, label), detail ? el('span', { className: 'note' }, detail) : ''));
  const typedIssue = () => resolveTitle(title.value, issue.value, known).numero;

  function showKnown() {
    const { nom } = resolveTitle(title.value, issue.value, known);
    const found = among && !title.value.trim() ? known.filter(({ nom }) => among.includes(nom)) : matchPeriodicals(known, chosen ? '' : resolveTitle(title.value, issue.value, []).nom).slice(0, SHOWN);
    choices.replaceChildren(...(chosen ? [] : found.map((entry) => option(entry.nom, [entry.volumes.length && countOf(entry.volumes.length, 'numéro'), entry.fiche && periodicalFacts(entry.fiche)].filter(Boolean).join(' · '),
      () => choose({ nom: entry.nom, fiche: entry.fiche, numero: typedIssue() })))));
    search.hidden = !nom;
  }

  async function askTitles() {
    const { nom } = resolveTitle(title.value, issue.value, []);
    if (!nom) { title.focus(); return; }
    const token = ++asked;
    facts.textContent = `Recherche de « ${nom} » à la BnF…`;
    try {
      const found = await searchTitles(nom);
      if (token !== asked || !title.isConnected) return;
      const numero = typedIssue();
      facts.textContent = found.length ? `${countOf(found.length, 'titre')} à la BnF. Un magazine qui a recommencé à 1 y figure une fois par numérotation : choisissez la vôtre.`
        : 'La BnF ne connaît pas ce titre : gardez-le tel que vous l\'écrivez.';
      choices.replaceChildren(...found.map((entry) => {
        const written = nameAsWritten(entry.nom, nom, known);
        return option(written, periodicalFacts(entry), () => choose({ nom: written, fiche: periodicalRecord(entry, written, today), numero }));
      }));
    } catch {
      if (token === asked) facts.textContent = navigator.onLine ? 'La BnF ne répond pas. Le titre peut s\'écrire librement.' : 'Hors ligne : écrivez le titre librement.';
    }
  }
  const search = el('button', { type: 'button', onclick: askTitles }, 'Chercher à la BnF');

  title.addEventListener('input', () => { chosen = null; asked += 1; say(''); showPress(); showFacts(); showKnown(); });
  title.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || !title.value.trim() || issue.value.trim()) return; // les deux champs remplis : la touche ajoute
    event.preventDefault();
    const found = resolveTitle(title.value, '', known);
    if (found.choix) say('Plusieurs magazines répondent : choisissez le vôtre.');
    else choose(found);
  });
  issue.addEventListener('input', () => { typed.issue = true; say(''); showPress(); showFacts(); });

  const hook = el('input', { id: 'magazine-hook', autocomplete: 'off', value: '' });
  const period = el('input', { id: 'magazine-period', autocomplete: 'off', placeholder: 'juin 2019', value: periodText(seed.vus?.parution ?? '') });
  const price = el('input', { id: 'magazine-price', autocomplete: 'off', inputMode: 'decimal', placeholder: 'ex. 6,90', value: seed.prix ?? '' });
  price.addEventListener('input', () => { typed.price = true; showPress(); });
  period.addEventListener('input', () => showPress()); // une parution d'après 2001 : le prix du code est bien en euros
  const field = (label, input) => el('div', { className: 'order-field' }, el('label', { htmlFor: input.id }, label), input);
  const details = el('details', { className: 'why', open: Boolean(seed.details || seed.vus?.parution) }, el('summary', {}, 'Accroche, date de parution, prix'),
    el('div', { className: 'order-fields' }, field('Accroche de couverture', hook), field('Parution', period), field('Prix imprimé (€)', price)));

  const preview = el('img', { className: 'manual-photo', alt: 'Photo de la couverture', hidden: !photo });
  if (photo) preview.src = photo;
  const file = el('input', { type: 'file', id: 'magazine-photo', accept: 'image/*', className: 'visually-hidden' });
  file.addEventListener('change', async () => {
    const [picked] = file.files;
    file.value = '';
    if (!picked) return;
    try {
      const data = await photoToDataUrl(picked);
      preview.src = data;
      preview.hidden = false;
      onPhoto(data);
      say('');
    } catch (error) { say(error.message); }
  });

  /** Le volume saisi ; lève une erreur lisible. La fiche de titre l'accompagne quand la BnF l'a donnée. */
  function make() {
    const { nom, numero, fiche, choix } = reading();
    if (choix) throw new Error(`Plusieurs magazines répondent à « ${nom} » : choisissez le vôtre dans la liste.`);
    const parution = parsePeriod(period.value);
    if (parution === null) throw new Error('Parution illisible : « juin 2019 » ou « janvier-février 2025 ».');
    const prix = priceIn(price.value);
    const lus = press ? [press.numero != null && numero === String(press.numero) && 'tome', prix != null && prix === press.prix && 'prixInitial'].filter(Boolean) : [];
    const vus = [seen.tome && numero === seen.tome && !lus.includes('tome') && 'tome', seen.parution && parution === seen.parution && 'parution'].filter(Boolean);
    const issueItem = buildIssue({ nom, numero, accroche: hook.value, parution, prix, ean: seed.ean, issn: press?.issn ?? fiche?.issn, lus, vus, fiche }, today);
    return { item: texts.reduce((item, { texte }) => withText(item, { texte, origine: 'ocr' }, today), issueItem), fiche };
  }
  function fill({ nom = null, fiche = null, numero = '', parution = '' }) {
    if (numero) seen.tome = cleanIssue(numero);
    if (parution) { seen.parution = parution; period.value = periodText(parution); details.open = true; }
    if (nom) choose({ nom, fiche, numero: numero || issue.value.trim() });
    else if (numero) { issue.value = numero; typed.issue = true; showFacts(); }
  }
  const joined = el('ul', { className: 'joined-texts' });
  const showTexts = (next) => {
    texts = next;
    joined.replaceChildren(...texts.map(({ id, texte }) => el('li', {}, el('span', {}, `Texte joint : ${texte.trim().split('\n').slice(0, 3).join(' · ').slice(0, 90)}…`),
      el('button', { type: 'button', className: 'link', onclick: () => { showTexts(texts.filter((text) => text.id !== id)); onDropText(id); } }, 'Retirer'))));
  };
  const makeItem = (possession) => { const { item } = make(); return { ...item, possession }; };

  const form = el('form', { className: 'proposal magazine-form', onsubmit: (event) => {
    event.preventDefault();
    try {
      const { item, fiche } = make();
      onNext(item, fiche, { details: details.open });
    } catch (error) {
      say(error.message);
      (title.value.trim() && !reading().choix ? issue : title).focus();
    }
  } },
  el('h2', {}, 'Ajouter un magazine'),
  note ? el('p', { className: 'magazine-note' }, ...[note].flat()) : '',
  el('div', { className: 'field' }, el('label', { htmlFor: 'magazine-title' }, 'Quel magazine\u00a0?'), el('div', { className: 'field-row' }, title, search)),
  choices, facts, pressNote,
  el('div', { className: 'field' }, el('label', { htmlFor: 'magazine-issue' }, 'Numéro'),
    el('div', { className: 'field-row' }, issue, el('label', { htmlFor: 'magazine-photo', className: 'button' }, 'Photo de la couverture'), file)),
  preview, owned, details,
  onRead ? el('div', { className: 'read-page' }, joined, el('button', { type: 'button', onclick: onRead }, 'Photographier le sommaire'),
    el('p', { className: 'note' }, 'Son texte sera gardé avec le numéro. L\'ours ou la ligne imprimée près du code donnent aussi le numéro et la date.')) : '',
  problem,
  el('div', { className: 'scan-actions' }, el('button', { className: 'primary' }, press ? 'Ajouter' : 'Ajouter et continuer')),
  otherButtons(makeItem, () => { const { item, fiche } = make(); onAdd(fiche, item); }),
  el('div', { className: 'card-exits' },
    onSearch ? el('button', { type: 'button', className: 'link', onclick: onSearch }, 'Ce n\'est pas un magazine : chercher dans les catalogues') : '',
    exits ? '' : el('button', { type: 'button', className: 'link', onclick: onCancel }, 'Fermer')),
  exits ?? '');

  Object.assign(form, { fill, showTexts, reading: () => ({ ...reading(), parution: parsePeriod(period.value) || '' }) });
  showPress();
  showFacts();
  if (!chosen) showKnown();
  search.hidden = Boolean(chosen) || !title.value.trim(); // titre choisi : plus rien à chercher
  /** Le champ à remplir : le numéro, sélectionné, dès que le titre est connu. */
  form.start = () => {
    const ready = press && chosen && issue.value; // titre et numéro lus : rien à taper, le clavier du téléphone reste fermé
    const next = ready ? form.querySelector('.primary') : chosen ? issue : title;
    next.focus({ preventScroll: true });
    if (!ready) next.select();
    next.scrollIntoView({ block: 'center' }); // au milieu : « Annuler » occupe le bas
  };
  return form;
}
