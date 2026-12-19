# Échantillons de réponses réelles

Relevés le 2026-12-19, sans clé, avant l'écriture des adaptateurs (règle de `CLAUDE.md`).
La BnF répond en XML (UNIMARC) : ses échantillons gardent ce format.

| Fichier | Requête |
|---|---|
| `bnf-isbn.xml` | SRU, `bib.isbn adj "9782253004226" or bib.isbn adj "2253004227"` : 3 notices (Germinal, trois éditions de poche sous le même ISBN-10) |
| `bnf-titre.xml` | SRU, `bib.title all "égrégore" and bib.doctype any "a"` |
| `openlibrary-books.json` | `api/books?bibkeys=ISBN:9782012101333,ISBN:9782070360024&jscmd=data&format=json` |
| `openlibrary-search.json` | `search.json?q=égrégore&fields=…&limit=5` |
| `googlebooks-429.json` | `volumes?q=isbn:9782012101333` : quota anonyme épuisé, aucune réponse réussie obtenue |

Point SRU : `catalogue.bnf.fr/api/SRU?version=1.2&operation=searchRetrieve&recordSchema=unimarcXchange`.
