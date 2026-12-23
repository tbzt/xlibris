// Réglages : bibliothèques (créer, afficher, renommer, supprimer), ancienne copie, comptes autorisés.

import { INVITE_ROLES, ROLE_LABELS, cleanLibraryName, mainLibraryId, membersOf } from '../libraries.js';
import { agree, countOf } from '../words.js';
import {
  cancelInvitation, countLibraryItems, createLibrary, deleteLegacyCopy, deleteLibrary, getAllowedEmails, getLegacyCopy,
  getLibraries, getLibrary, getSentInvitations, getUser, hasLegacyCopy, inviteMember, memberProfile, isAdmin, leaveLibrary, removeMember, renameLibrary,
  saveAllowedEmails, selectLibrary, setMemberRole, subscribe,
} from '../store.js';
import { el } from './dom.js';
import { exlibris } from './exlibris.js';
import { peopleList, readerPanel, readersKey } from './readers-settings.js';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const openPanels = new Set(); // panneaux de partage ouverts

/** Exécute action ; affiche son message (ou son erreur) dans status. */
async function run(status, action) {
  status.textContent = '';
  try {
    status.textContent = (await action()) ?? '';
  } catch (error) {
    status.textContent = error.message;
  }
}

function libraryRow(library, uid, status) {
  const owner = library.proprietaire === uid;
  const main = library.id === mainLibraryId(uid);
  const shown = getLibrary()?.id === library.id;
  const name = el('span', { className: 'library-name' }, library.nom);
  const role = el('span', { className: 'note' }, main ? 'principale' : ROLE_LABELS[library.membres?.[uid]] ?? '');

  const renameForm = el('form', { className: 'field-row', hidden: true },
    el('label', { className: 'visually-hidden', htmlFor: `rename-${library.id}` }, `Nouveau nom pour « ${library.nom} »`),
    el('input', { id: `rename-${library.id}`, name: 'nom', value: library.nom, maxLength: 60, required: true }),
    el('button', { type: 'submit' }, 'Enregistrer'),
    el('button', { type: 'button', onclick: () => { renameForm.hidden = true; } }, 'Annuler'));
  renameForm.addEventListener('submit', (event) => {
    event.preventDefault();
    run(status, () => {
      renameLibrary(library.id, renameForm.elements.nom.value);
      return 'Bibliothèque renommée.';
    });
  });

  const actions = el('div', { className: 'actions' },
    shown ? el('span', { className: 'note' }, 'affichée')
      : el('button', { type: 'button', onclick: () => selectLibrary(library.id) }, 'Afficher'),
    owner ? el('button', {
      type: 'button',
      onclick: () => {
        renameForm.hidden = false;
        renameForm.elements.nom.focus();
      },
    }, 'Renommer') : '',
    owner && !main ? el('button', {
      type: 'button',
      onclick: () => run(status, async () => {
        const count = await countLibraryItems(library.id);
        const what = count ? `ses ${countOf(count, 'volume')}, leurs photos et vos lectures` : 'cette bibliothèque vide';
        if (!confirm(`Supprimer définitivement « ${library.nom} » et ${what} ? C'est irréversible ; exportez-la d'abord si besoin.`)) return 'Suppression annulée.';
        await deleteLibrary(library.id);
        return `« ${library.nom} » supprimée.`;
      }),
    }, 'Supprimer') : '');

  if (!owner) {
    actions.append(el('button', {
      type: 'button',
      onclick: () => run(status, async () => {
        if (!confirm(`Quitter « ${library.nom} » ? Vous ne la verrez plus, sauf nouvelle invitation. Vos statuts de lecture restent les vôtres.`)) return 'Annulé.';
        await leaveLibrary(library.id);
        return `Vous avez quitté « ${library.nom} ».`;
      }),
    }, 'Quitter'));
  }
  return el('li', { className: 'library-row' }, el('p', {}, name, ' ', role), actions, renameForm, readerPanel(library, status), owner ? sharePanel(library, uid, status) : '');
}

const roleSelect = (id, value, label) => el('select', { id, 'aria-label': label },
  ...INVITE_ROLES.map((role) => el('option', { value: role, selected: role === value }, ROLE_LABELS[role])));

/** Partage d'une bibliothèque possédée : membres et rôles, invitations en attente, nouvelle invitation. */
function sharePanel(library, uid, status) {
  const members = membersOf(library).filter((member) => member.uid !== uid);
  const pending = getSentInvitations().filter(({ bibliotheque }) => bibliotheque === library.id);
  const who = ({ nom, email }) => [nom, email && `(${email})`].filter(Boolean).join(' ') || 'membre';

  const memberItems = members.map((member) => {
    const select = roleSelect(`role-${library.id}-${member.uid}`, member.role, `Rôle de ${who(member)}`);
    select.addEventListener('change', () => run(status, async () => {
      await setMemberRole(library.id, member.uid, select.value);
      return `${who(member)} : ${ROLE_LABELS[select.value].toLowerCase()}.`;
    }));
    return el('li', {}, exlibris(memberProfile(library.id, member.uid, who(member)), 'is-small'), ' ', who(member), ' ', select, ' ', el('button', {
      type: 'button',
      onclick: () => run(status, async () => {
        if (!confirm(`Retirer ${who(member)} de « ${library.nom} » ?`)) return 'Annulé.';
        await removeMember(library.id, member.uid);
        return `${who(member)} retiré(e).`;
      }),
    }, 'Retirer'));
  });
  const pendingItems = pending.map((invitation) => el('li', {},
    `${invitation.email} — ${ROLE_LABELS[invitation.role].toLowerCase()}, invitation en attente `,
    el('button', { type: 'button', onclick: () => run(status, async () => {
      await cancelInvitation(invitation.id);
      return `Invitation de ${invitation.email} annulée.`;
    }) }, 'Annuler')));

  const emailId = `invite-${library.id}`;
  const form = el('form', { className: 'field-row' },
    el('label', { htmlFor: emailId }, 'Inviter'),
    el('input', { id: emailId, name: 'email', type: 'email', autocomplete: 'off', placeholder: 'courriel Google', required: true }),
    roleSelect(`invite-role-${library.id}`, 'lecteur', 'Rôle proposé'),
    el('button', { type: 'submit' }, 'Inviter'));
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    run(status, async () => {
      const role = form.querySelector('select').value;
      const email = await inviteMember(library.id, form.elements.email.value, role);
      let note = '';
      if (isAdmin()) {
        const allowed = await getAllowedEmails();
        if (!allowed.includes(email)) {
          await saveAllowedEmails([...allowed, email]);
          note = ' Courriel ajouté aux comptes autorisés.';
        }
      }
      form.reset();
      return `Invitation envoyée à ${email} (${ROLE_LABELS[role].toLowerCase()}). Prévenez cette personne : elle la verra à sa prochaine connexion.${note}`;
    });
  });

  const count = members.length + pending.length;
  const panel = el('details', { className: 'share-panel', open: openPanels.has(library.id) },
    el('summary', {}, count ? `Partage (${countOf(members.length, 'membre', 'membres', { none: 'aucun membre' })}${pending.length ? `, ${countOf(pending.length, 'invitation')}` : ''})` : 'Partager'),
    el('p', { className: 'note' }, 'Lecteur : consulte et note ses propres lectures. Éditeur : peut aussi ajouter, modifier et supprimer des volumes.'),
    members.length ? el('ul', { className: 'record-list' }, ...memberItems) : '',
    pending.length ? el('ul', { className: 'record-list' }, ...pendingItems) : '',
    form);
  // La liste est redessinée à chaque changement : le panneau reste ouvert s'il l'était.
  panel.addEventListener('toggle', () => (panel.open ? openPanels.add(library.id) : openPanels.delete(library.id)));
  return panel;
}

function createForm(status) {
  const form = el('form', { className: 'field-row' },
    el('label', { htmlFor: 'library-new' }, 'Nouvelle bibliothèque'),
    el('input', { id: 'library-new', name: 'nom', maxLength: 60, placeholder: 'Bibliothèque de…', required: true }),
    el('button', { type: 'submit' }, 'Créer'));
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    run(status, () => {
      const name = cleanLibraryName(form.elements.nom.value);
      selectLibrary(createLibrary(name));
      form.reset();
      return `« ${name} » créée et affichée.`;
    });
  });
  return form;
}

function legacySection() {
  const status = el('p', { role: 'status' });
  const result = el('div');
  const check = el('button', {
    type: 'button',
    onclick: () => run(status, async () => {
      const { volumes, photos } = await getLegacyCopy();
      if (!volumes && !photos) {
        result.replaceChildren();
        return 'Aucune ancienne copie.';
      }
      result.replaceChildren(el('div', { className: 'actions' }, el('button', {
        type: 'button',
        onclick: () => run(status, async () => {
          if (!confirm(`Supprimer définitivement l'ancienne copie (${countOf(volumes, 'volume', 'volumes', { none: 'aucun volume' })}, ${countOf(photos, 'photo', 'photos', { none: 'aucune photo' })}) ? Vérifiez d'abord que votre bibliothèque principale est complète.`)) return 'Suppression annulée.';
          const count = await deleteLegacyCopy();
          result.replaceChildren();
          return `Ancienne copie supprimée (${countOf(count, 'document', 'documents', { none: 'aucun document' })}).`;
        }),
      }, 'Supprimer l\'ancienne copie')));
      return `${countOf(volumes, 'volume', 'volumes', { none: 'Aucun volume' })} et ${countOf(photos, 'photo', 'photos', { none: 'aucune photo' })} ${agree(volumes + photos, 'reste', 'restent')} à l'ancien emplacement (copie d'avant les bibliothèques).`;
    }),
  }, 'Vérifier l\'ancienne copie');
  return el('div', {},
    el('h3', {}, 'Ancien emplacement'),
    el('p', { className: 'note' }, 'Lors du passage aux bibliothèques, vos volumes ont été copiés dans votre bibliothèque principale ; l\'ancienne copie est gardée jusqu\'à ce que vous la supprimiez.'),
    el('div', { className: 'actions' }, check), result, status);
}

function allowedSection() {
  const status = el('p', { role: 'status' });
  const area = el('textarea', { id: 'allowed-emails', rows: 4, spellcheck: false, autocapitalize: 'off' });
  const form = el('form', {},
    el('div', { className: 'field' },
      el('label', { htmlFor: 'allowed-emails' }, 'Courriels Google autorisés (un par ligne)'),
      area),
    el('div', { className: 'actions' }, el('button', { type: 'submit' }, 'Enregistrer la liste')));
  run(status, async () => {
    area.value = (await getAllowedEmails()).join('\n');
    return '';
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    run(status, async () => {
      const emails = [...new Set(area.value.split(/[\s,;]+/).map((value) => value.trim().toLowerCase()).filter(Boolean))];
      const wrong = emails.filter((value) => !EMAIL.test(value));
      if (wrong.length) throw new Error(`Courriel illisible : ${wrong.join(', ')}.`);
      await saveAllowedEmails(emails);
      area.value = emails.join('\n');
      return `${countOf(emails.length, 'compte autorisé', 'comptes autorisés', { none: 'Aucun compte autorisé' })}, en plus du vôtre.`;
    });
  });
  return el('div', {},
    el('h3', {}, 'Comptes autorisés'),
    el('p', { className: 'note' }, 'Seuls ces comptes peuvent se connecter et avoir leurs bibliothèques. Votre compte (administrateur) est toujours autorisé. Retirer un compte bloque son accès sans effacer ses données.'),
    form, status);
}

/** Section des Réglages ; retourne la fonction qui la détache du store. */
export function renderLibrariesSection(root) {
  const status = el('p', { role: 'status' });
  const list = el('ul', { className: 'library-list' });
  const people = el('div');
  let shownKey = '';

  function render() {
    const uid = getUser()?.uid;
    const libraries = getLibraries();
    const key = JSON.stringify([uid, getLibrary()?.id, libraries.map(({ id, nom, membres, profils }) => [id, nom, membres, profils]),
      getSentInvitations().map(({ id, role }) => [id, role]), readersKey()]);
    if (key === shownKey) return;
    shownKey = key;
    list.replaceChildren(...libraries.map((library) => libraryRow(library, uid, status)));
    people.replaceChildren(peopleList(status));
  }

  root.replaceChildren(
    el('p', { className: 'note' }, 'Une bibliothèque par personne ou par usage (par exemple celle d\'un enfant). La bibliothèque affichée se choisit aussi en haut de l\'écran.'),
    list, createForm(status), people, status, hasLegacyCopy() ? legacySection() : '', isAdmin() ? allowedSection() : '');
  render();
  return subscribe(render);
}
