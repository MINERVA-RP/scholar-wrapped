const ORCID_RE = /(\d{4}-\d{4}-\d{4}-\d{3}[\dX])/i;
const OPENALEX_AUTHOR_RE = /^(?:https?:\/\/(?:api\.)?openalex\.org\/(?:authors\/)?)?(A\d{4,})$/i;

/** "https://openalex.org/A123" -> "A123" */
export function shortId(id: string): string {
  return id.replace(/^https?:\/\/(?:api\.)?openalex\.org\/(?:authors\/|works\/)?/i, '').toUpperCase();
}

/** Pull an ORCID iD out of a bare iD or an orcid.org URL. */
export function parseOrcid(input: string): string | null {
  const m = input.trim().match(ORCID_RE);
  return m ? m[1].toUpperCase() : null;
}

/** Accept "A123…", "https://openalex.org/A123…" or the API URL form. */
export function parseAuthorId(input: string): string | null {
  const m = input.trim().match(OPENALEX_AUTHOR_RE);
  return m ? m[1].toUpperCase() : null;
}
