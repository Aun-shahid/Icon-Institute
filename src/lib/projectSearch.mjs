/**
 * Search and region matching for the public project pages.
 *
 * The website receives the published projects once and filters them in the
 * browser. This module holds that logic on its own, so it can be tested without
 * a browser.
 */

/**
 * Search-friendly form of a text: lower case, accents removed, and every run
 * of punctuation or whitespace (hyphens, dashes, commas, "&", brackets…) turned
 * into a single space — so "socio economic" finds "Socio-economic", "-" finds
 * "–" and "4410429" finds "(4410429)".
 */
export function normaliseSearch(text) {
  return String(text ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/** The words of a search query; every one of them must be found. */
export function searchTerms(query) {
  return normaliseSearch(query).split(' ').filter(Boolean);
}

/**
 * Every region a project belongs to. A project published before a project
 * could have several regions only carries the single `region`.
 */
export function regionsOf(project) {
  if (Array.isArray(project?.regions)) {
    return project.regions.filter((r) => typeof r === 'string' && r);
  }
  return project?.region ? [project.region] : [];
}

/** Whether the project belongs to `region` (an empty region matches everything). */
export function inRegion(project, region) {
  return !region || regionsOf(project).includes(region);
}

/**
 * The text of a project that the search looks through: title, subtitle,
 * country, summary, the complete description and the regions.
 */
export function projectSearchText(project) {
  const body = Array.isArray(project.body) ? project.body : [];
  const countries = Array.isArray(project.countries) ? project.countries : [];
  return normaliseSearch(
    [
      project.title,
      project.subtitle,
      project.country,
      ...countries,
      project.description,
      ...body,
      ...regionsOf(project),
    ]
      .filter((part) => typeof part === 'string' && part)
      .join(' ')
  );
}

// One prepared text per project record, kept for as long as the record itself
// is in memory. Typing in the search box then only compares strings — the long
// descriptions are not processed again on every key press.
const prepared = new WeakMap();

function searchTextOf(project) {
  let text = prepared.get(project);
  if (text === undefined) {
    text = projectSearchText(project);
    prepared.set(project, text);
  }
  return text;
}

/**
 * Whether every search term appears somewhere in the project (in any order).
 * `terms` comes from `searchTerms`; no terms matches every project.
 */
export function matchesSearch(project, terms) {
  if (terms.length === 0) return true;
  const text = searchTextOf(project);
  return terms.every((term) => text.includes(term));
}
