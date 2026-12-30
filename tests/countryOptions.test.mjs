import test from 'node:test';
import assert from 'node:assert/strict';

import {
  compareProjects,
  countryLabel,
  countryOptions,
  listForCountries,
  splitCountryText,
  storedNamesFor,
} from '../src/lib/countryOptions.mjs';

test('country text from the old website keeps names that contain "and"', () => {
  assert.deepEqual(splitCountryText('Trinidad and Tobago'), ['Trinidad and Tobago']);
  assert.deepEqual(splitCountryText('Bosnia and Herzegovina, Serbia'), ['Bosnia and Herzegovina', 'Serbia']);
  assert.deepEqual(splitCountryText('Sao Tome and Principe'), ['Sao Tome and Principe']);
  assert.deepEqual(splitCountryText('Wallis and Futuna Islands'), ['Wallis and Futuna Islands']);
  assert.deepEqual(splitCountryText('Trinidad & Tobago'), ['Trinidad & Tobago']);
});

test('country text is still split at commas, slashes, semicolons and "and"', () => {
  assert.deepEqual(splitCountryText('Syria, and Tunisia'), ['Syria', 'Tunisia']);
  assert.deepEqual(splitCountryText('Kenya and Uganda'), ['Kenya', 'Uganda']);
  assert.deepEqual(splitCountryText('Mali / Niger; Chad'), ['Mali', 'Niger', 'Chad']);
  assert.deepEqual(splitCountryText('Rwanda'), ['Rwanda']);
  assert.deepEqual(splitCountryText(''), []);
});

// Every country name stored on the published projects (live data, 31 Dec 2026).
const STORED = ["Afghanistan", "Albania", "Algeria", "and Tunisia", "Angola", "Argentina", "Armenia", "Aruba", "Azerbaijan", "Bangladesh", "Barbados", "Belarus", "Belgium", "Benin", "Bosnia", "Botswana", "Brazil", "Burkina Faso", "Burundi", "Cambodia", "Cameroon", "Central African Republic", "Chad", "China", "Congo", "Congo Dem. Rep.", "Dominican Republic", "Ecuador", "Egypt", "El Salvador", "Ethiopia", "Futuna Islands", "Gabon", "Georgia", "Germany", "Ghana", "Greece", "Guatemala", "Guinea", "Guinea Bissau", "Guyana", "Haiti", "Herzegovina", "Honduras", "India", "Iran", "Iraq", "Israel", "Italy", "Ivory Coast", "Jamaica", "Jordan", "Kenya", "Kosovo", "Kyrgyzstan", "Lebanon", "Libya", "Libyan Arab Jamahiriya", "Luxembourg", "Madagascar", "Malawi", "Malaysia", "Mali", "Mauritania", "Mauritius", "Moldova", "Mongolia", "Montenegro", "Morocco", "Mozambique", "Myanmar", "Namibia", "Nepal", "Nicaragua", "Niger", "Nigeria", "North Macedonia", "Oman", "Pakistan", "Palestine", "Peru", "Philippines", "Poland", "Portugal", "Principe", "Qatar", "Romania", "Russian Federation", "Rwanda", "Sao Tome", "Saudi Arabia", "Senegal", "Serbia", "Sierra Leone", "South Africa", "South Sudan", "Sri Lanka", "Sudan", "Syria", "Tajikistan", "Tanzania", "Timor-Leste", "Tobago", "Togo", "Trinidad", "Tunisia", "Turkey", "Uganda", "Ukraine", "United Arab Emirates", "Uzbekistan", "Vanuatu", "Various countries", "Viet Nam", "Wallis", "Zambia"];

const labels = (opts) => opts.map((o) => o.label);
const option = (opts, label) => opts.find((o) => o.label === label);

test('a leading "and" is removed from a stored name', () => {
  assert.equal(countryLabel('and Tunisia'), 'Tunisia');
  assert.equal(countryLabel('  And   Tunisia '), 'Tunisia');
  assert.equal(countryLabel('& Tobago'), 'Tobago');
});

test('a legitimate name is shown exactly as stored', () => {
  for (const name of ['Tunisia', 'Andorra', 'Anguilla', 'Congo Dem. Rep.', 'Timor-Leste', 'Various countries']) {
    assert.equal(countryLabel(name), name);
  }
});

test('a name that is only "and" stays visible', () => {
  assert.equal(countryLabel('and'), 'and');
});

test('Tunisia appears once and stands for both stored spellings', () => {
  const opts = countryOptions(STORED);
  assert.equal(labels(opts).filter((l) => l === 'Tunisia').length, 1);
  assert.deepEqual(option(opts, 'Tunisia').values.sort(), ['Tunisia', 'and Tunisia'].sort());
  assert.ok(!labels(opts).includes('and Tunisia'));
});

test('the split halves of a country name are shown as the full name', () => {
  const opts = countryOptions(STORED);
  for (const [full, halves] of [
    ['Bosnia and Herzegovina', ['Bosnia', 'Herzegovina']],
    ['Sao Tome and Principe', ['Sao Tome', 'Principe']],
    ['Trinidad and Tobago', ['Trinidad', 'Tobago']],
    ['Wallis and Futuna Islands', ['Wallis', 'Futuna Islands']],
  ]) {
    assert.deepEqual(option(opts, full)?.values.sort(), [...halves].sort(), full);
    for (const half of halves) assert.ok(!labels(opts).includes(half), half);
  }
});

test('no choice in the live list is broken, duplicated or lost', () => {
  const opts = countryOptions(STORED);
  const seen = new Set();
  for (const label of labels(opts)) {
    assert.ok(!/^(and|&)\b/i.test(label), label);
    assert.ok(!seen.has(label.toLowerCase()), `duplicate ${label}`);
    seen.add(label.toLowerCase());
  }
  // Every stored name is still reachable through exactly one choice.
  const covered = opts.flatMap((o) => o.values).sort();
  assert.deepEqual(covered, [...STORED].sort());
  // 117 stored names: Tunisia merges 2 into 1, and four split names merge 8 into 4.
  assert.equal(opts.length, STORED.length - 1 - 4);
});

test('different names are not merged or renamed', () => {
  const opts = countryOptions(STORED);
  assert.ok(labels(opts).includes('Libya'));
  assert.ok(labels(opts).includes('Libyan Arab Jamahiriya'));
  assert.ok(labels(opts).includes('Guinea'));
  assert.ok(labels(opts).includes('Guinea Bissau'));
  assert.deepEqual(option(opts, 'Congo').values, ['Congo']);
});

test('a half is kept as it is when its other half is not stored', () => {
  const opts = countryOptions(['Bosnia', 'Serbia']);
  assert.deepEqual(labels(opts), ['Bosnia', 'Serbia']);
});

test('a correctly stored full name joins the split halves in one choice', () => {
  const opts = countryOptions(['Trinidad and Tobago', 'Trinidad', 'Tobago']);
  assert.deepEqual(labels(opts), ['Trinidad and Tobago']);
  assert.deepEqual(opts[0].values.sort(), ['Tobago', 'Trinidad', 'Trinidad and Tobago']);
});

test('the choices are in alphabetical order', () => {
  const l = labels(countryOptions(STORED));
  assert.deepEqual(l, [...l].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' })));
  assert.equal(l[0], 'Afghanistan');
});

test('empty and invalid input gives no choices', () => {
  assert.deepEqual(countryOptions([]), []);
  assert.deepEqual(countryOptions(null), []);
  assert.deepEqual(countryOptions(['', '  ', null]), []);
});

test('a chosen label finds its stored names', () => {
  const opts = countryOptions(STORED);
  assert.deepEqual(storedNamesFor(opts, 'Kenya'), ['Kenya']);
  assert.deepEqual(storedNamesFor(opts, 'Tunisia').sort(), ['Tunisia', 'and Tunisia'].sort());
  assert.deepEqual(storedNamesFor(opts, ''), []);
  // A name no record carries any more is still sent as it is.
  assert.deepEqual(storedNamesFor(opts, 'Atlantis'), ['Atlantis']);
});

test('projects are ordered like the CMS list', () => {
  const rows = [
    { id: 'a1', yearStart: 2019 },
    { id: 'a3', yearStart: null },
    { id: 'a2', yearStart: 2021 },
    { id: 'a4', yearStart: 2019 },
    { id: 'a0' },
  ];
  assert.deepEqual(rows.sort(compareProjects).map((r) => r.id), ['a2', 'a4', 'a1', 'a3', 'a0']);
});

function fakeServer(records) {
  const calls = [];
  const fetchPage = async (params) => {
    calls.push(params);
    const hits = records.filter((r) => r.countries.includes(params.country));
    const start = (params.page - 1) * params.page_size;
    return {
      items: hits.slice(start, start + params.page_size),
      total: hits.length,
      page: params.page,
      page_size: params.page_size,
      total_pages: Math.ceil(hits.length / params.page_size),
    };
  };
  return { fetchPage, calls };
}

test('several stored names give one combined list without duplicates', async () => {
  const records = [
    { id: 'p1', yearStart: 2015, countries: ['Tunisia'] },
    { id: 'p2', yearStart: 2020, countries: ['Syria', 'and Tunisia'] },
    { id: 'p3', yearStart: 2018, countries: ['Tunisia', 'and Tunisia'] },
    { id: 'p4', yearStart: 2018, countries: ['Kenya'] },
  ];
  const { fetchPage, calls } = fakeServer(records);
  const result = await listForCountries(fetchPage, { search: 'x' }, ['Tunisia', 'and Tunisia'], 1, 10);
  assert.deepEqual(result.items.map((r) => r.id), ['p2', 'p3', 'p1']);
  assert.equal(result.total, 3);
  assert.equal(result.total_pages, 1);
  // The other filters are passed on with every request.
  assert.ok(calls.every((c) => c.search === 'x'));
});

test('the combined list is paged and reads every server page', async () => {
  const records = Array.from({ length: 230 }, (_, i) => ({
    id: `r${String(i).padStart(3, '0')}`,
    yearStart: 2000 + (i % 20),
    countries: [i % 2 ? 'Trinidad' : 'Tobago'],
  }));
  const { fetchPage, calls } = fakeServer(records);
  const page3 = await listForCountries(fetchPage, {}, ['Trinidad', 'Tobago'], 3, 10);
  assert.equal(page3.total, 230);
  assert.equal(page3.total_pages, 23);
  assert.equal(page3.items.length, 10);
  // 115 records per name at 100 a page: two requests per name.
  assert.equal(calls.length, 4);
  const all = records.slice().sort(compareProjects);
  assert.deepEqual(page3.items.map((r) => r.id), all.slice(20, 30).map((r) => r.id));
});

test('no match gives an empty list with no pages', async () => {
  const { fetchPage } = fakeServer([]);
  const result = await listForCountries(fetchPage, {}, ['Tunisia', 'and Tunisia'], 1, 10);
  assert.deepEqual(result, { items: [], total: 0, page: 1, page_size: 10, total_pages: 0 });
});
