// Registre des adaptateurs, dans l'ordre de priorité indicatif de BRIEF.md § 4.
// Google Books est en attente : aucune réponse réussie sans clé (docs/samples/googlebooks-429.json).

import * as bnf from './bnf.js';
import * as openlibrary from './openlibrary.js';

export const SOURCES = [bnf, openlibrary];

export const SOURCE_LABELS = { bnf: 'BnF', openlibrary: 'Open Library' };
