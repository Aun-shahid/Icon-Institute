/**
 * Country choices for the Projects Manager's country filter.
 *
 * The filter lists every country stored on a project record. Some records were
 * imported from the old website by a script that cut its country text at every
 * comma and at every word "and". That left two kinds of broken names behind:
 *
 *   "Syria, and Tunisia"     -> "Syria", "and Tunisia"
 *   "Trinidad and Tobago"    -> "Trinidad", "Tobago"
 *
 * The stored records are left exactly as they are. This module only decides how
 * the stored names are shown, and which stored names one choice stands for.
 */

/**
 * Country and territory names that themselves contain "and", as [before, after].
 * When both halves are stored, they are shown as the one full name.
 */
export const NAMES_WITH_AND = [
  ['Antigua', 'Barbuda'],
  ['Bosnia', 'Herzegovina'],
  ['Heard Island', 'McDonald Islands'],
  ['Saint Kitts', 'Nevis'],
  ['Saint Pierre', 'Miquelon'],
  ['Saint Vincent', 'the Grenadines'],
  ['Sao Tome', 'Principe'],
  ['South Georgia', 'the South Sandwich Islands'],
  ['Svalbard', 'Jan Mayen'],
  ['Trinidad', 'Tobago'],
  ['Turks', 'Caicos Islands'],
  // The longer form first, so "Wallis and Futuna Islands" is not cut short.
  ['Wallis', 'Futuna Islands'],
  ['Wallis', 'Futuna'],
];

const key = (text) => text.trim().replace(/\s+/g, ' ').toLocaleLowerCase('en');
const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Splits a country text from the old website into country names: at commas,
 * slashes, semicolons and the word "and", but never inside a name that contains
 * "and" ("Trinidad and Tobago"). A list ending in ", and Tunisia" gives "Tunisia".
 */
export function splitCountryText(text) {
  const kept = [];
  let rest = String(text ?? '');
  for (const [before, after] of NAMES_WITH_AND) {
    const re = new RegExp(`\\b${escapeRegExp(before)}\\s+(?:and|&)\\s+${escapeRegExp(after)}\\b`, 'gi');
    rest = rest.replace(re, (name) => {
      kept.push(name.replace(/\s+/g, ' '));
      return `\u0000${kept.length - 1}\u0000`;
    });
  }
  return rest
    .split(/,|\/|;|\band\b/i)
    .map((part) => part.trim().replace(/\u0000(\d+)\u0000/g, (_, i) => kept[Number(i)]))
    .filter(Boolean);
}

/** How one stored country name is shown: spaces tidied, a leading "and" or "&" removed. */
export function countryLabel(stored) {
  if (typeof stored !== 'string') return '';
  const tidy = stored.trim().replace(/\s+/g, ' ');
  const cut = tidy.replace(/^(?:and|&)\s+/i, '');
  // A name that was only "and" stays visible rather than disappearing.
  return cut || tidy;
}

/**
 * The filter's choices, in alphabetical order. Each choice has the label shown and
 * every stored name it stands for: stored names with the same label are one
 * choice, and the two stored halves of a split name are one choice.
 */
export function countryOptions(storedNames) {
  const byLabel = new Map();
  const add = (label, stored) => {
    const k = key(label);
    const entry = byLabel.get(k) ?? { label, values: [] };
    if (!entry.values.includes(stored)) entry.values.push(stored);
    byLabel.set(k, entry);
  };

  const names = [...new Set((storedNames ?? []).filter((n) => typeof n === 'string' && n.trim()))];
  const labelled = names.map((stored) => ({ stored, label: countryLabel(stored) }));
  const present = new Set(labelled.map((n) => key(n.label)));

  // A half is joined only when its other half is stored too.
  const joinedAs = new Map();
  for (const [before, after] of NAMES_WITH_AND) {
    if (present.has(key(before)) && present.has(key(after))) {
      const full = `${before} and ${after}`;
      joinedAs.set(key(before), full);
      joinedAs.set(key(after), full);
    }
  }

  for (const { stored, label } of labelled) add(joinedAs.get(key(label)) ?? label, stored);

  return [...byLabel.values()].sort(
    (a, b) => a.label.localeCompare(b.label, 'en', { sensitivity: 'base' }) || a.label.localeCompare(b.label)
  );
}

/** The stored names one chosen label stands for (the label itself if no record names it any more). */
export function storedNamesFor(options, label) {
  if (!label) return [];
  const found = options.find((o) => key(o.label) === key(label));
  return found ? found.values : [label];
}

/**
 * The same order as the CMS list: newest start year first, records without a year
 * last, then the most recently created record first.
 */
export function compareProjects(a, b) {
  const ya = typeof a.yearStart === 'number' ? a.yearStart : null;
  const yb = typeof b.yearStart === 'number' ? b.yearStart : null;
  if (ya !== yb) {
    if (ya === null) return 1;
    if (yb === null) return -1;
    return yb - ya;
  }
  return String(b.id).localeCompare(String(a.id));
}

const MAX_PAGES_PER_NAME = 50;

/**
 * One page of projects matching ANY of several stored country names. The server
 * filter takes one name at a time, so each name is fetched in full, the results
 * are combined without duplicates, and the requested page is cut from them.
 */
export async function listForCountries(fetchPage, params, storedNames, page, pageSize) {
  const found = new Map();
  for (const name of storedNames) {
    let current = 1;
    let pages = 1;
    do {
      const result = await fetchPage({ ...params, country: name, page: current, page_size: 100 });
      for (const item of result.items) found.set(item.id, item);
      pages = result.total_pages;
      current += 1;
    } while (current <= pages && current <= MAX_PAGES_PER_NAME);
  }
  const all = [...found.values()].sort(compareProjects);
  const start = (page - 1) * pageSize;
  return {
    items: all.slice(start, start + pageSize),
    total: all.length,
    page,
    page_size: pageSize,
    total_pages: all.length ? Math.ceil(all.length / pageSize) : 0,
  };
}
