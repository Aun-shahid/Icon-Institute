import assert from 'node:assert/strict';
import test from 'node:test';
import {
  inRegion,
  matchesSearch,
  normaliseSearch,
  projectSearchText,
  regionsOf,
  searchTerms,
} from '../src/lib/projectSearch.mjs';

/** The client's example, with the fields as the published record has them. */
const accessToFinance = () => ({
  id: 'access-to-finance',
  slug: 'access-to-finance',
  title: 'Access to Finance',
  subtitle: 'WE4A Access to Finance (A2F) Country Guidance',
  country: 'Various countries',
  countries: ['Various countries'],
  region: 'africa',
  regions: ['africa'],
  description:
    'Women entrepreneurs in Africa are predominantly confronted with a lack of access to financial resources…',
  body: [
    'The main objective is to prepare country specific Access to Finance guides for 5 selected African countries - Ghana, Uganda, Kenya, Mozambique and Tanzania.',
    'Special consideration is given to capacity building and advisory of women entrepreneurs.',
    '(4410429)',
  ],
});

const homeGardens = () => ({
  id: 'home-gardens',
  title: 'Study on Contribution of Home Gardens to Nutrition',
  subtitle: 'Socio-economic study',
  country: 'Various countries',
  region: 'asia',
  regions: ['asia', 'africa', 'middle-east'],
  description: 'A study of home gardens.',
  body: ['Évaluation   of\n\thousehold   nutrition.'],
});

const found = (project, query) => matchesSearch(project, searchTerms(query));

test('the subtitle is searched: A2F finds Access to Finance', () => {
  assert.equal(found(accessToFinance(), 'A2F'), true);
  assert.equal(found(accessToFinance(), 'a2f'), true);
  assert.equal(found(accessToFinance(), 'WE4A country guidance'), true);
});

test('the full description is searched: the cost centre finds the project', () => {
  assert.equal(found(accessToFinance(), '4410429'), true);
  assert.equal(found(accessToFinance(), '(4410429)'), true);
  assert.equal(found(accessToFinance(), ' 4410429 '), true);
  assert.equal(found(accessToFinance(), '4410428'), false);
});

test('text beyond the short summary is searched', () => {
  assert.equal(found(accessToFinance(), 'Ghana'), true);
  assert.equal(found(accessToFinance(), 'mozambique tanzania'), true);
  assert.equal(found(accessToFinance(), 'capacity building'), true);
});

test('title, country and region are still searched', () => {
  assert.equal(found(accessToFinance(), 'access to finance'), true);
  assert.equal(found(accessToFinance(), 'various countries'), true);
  assert.equal(found(accessToFinance(), 'africa'), true);
  assert.equal(found(homeGardens(), 'middle east'), true);
  assert.equal(found(homeGardens(), 'middle-east'), true);
});

test('case, accents, punctuation and extra spaces do not matter', () => {
  assert.equal(found(homeGardens(), 'HOME   gardens'), true);
  assert.equal(found(homeGardens(), 'socio economic'), true);
  assert.equal(found(homeGardens(), 'Socio-Economic'), true);
  assert.equal(found(homeGardens(), 'evaluation of household'), true);
  assert.equal(found(homeGardens(), 'évaluation'), true);
  assert.equal(normaliseSearch('  Évaluation –  of\n(Household)  '), 'evaluation of household');
});

test('every word must be found, in any order, across fields', () => {
  assert.equal(found(accessToFinance(), 'ghana a2f 4410429'), true);
  assert.equal(found(accessToFinance(), '4410429 finance'), true);
  assert.equal(found(accessToFinance(), 'a2f brazil'), false);
});

test('an empty search matches every project', () => {
  assert.deepEqual(searchTerms('   '), []);
  assert.equal(found(accessToFinance(), ''), true);
  assert.equal(found(accessToFinance(), ' - '), true);
});

test('records with missing fields cause no errors', () => {
  const bare = { id: 'bare', title: 'Bare Project' };
  assert.equal(found(bare, 'bare'), true);
  assert.equal(found(bare, 'missing'), false);
  const odd = { id: 'odd', title: 'Odd', subtitle: null, body: null, countries: null, regions: null };
  assert.equal(projectSearchText(odd), 'odd');
});

test('the prepared text is reused for the same record', () => {
  const project = accessToFinance();
  assert.equal(found(project, 'a2f'), true);
  // A record is never edited in place on the website; a changed list arrives as
  // new objects. This shows the text was prepared once and kept.
  project.subtitle = 'changed';
  assert.equal(found(project, 'a2f'), true);
  assert.equal(found({ ...project }, 'a2f'), false);
});

test('a project is found under each of its regions', () => {
  const project = homeGardens();
  assert.deepEqual(regionsOf(project), ['asia', 'africa', 'middle-east']);
  for (const region of ['asia', 'africa', 'middle-east']) {
    assert.equal(inRegion(project, region), true, region);
  }
  assert.equal(inRegion(project, 'europe'), false);
  assert.equal(inRegion(project, ''), true, 'no region selected');
});

test('older records with a single region keep working', () => {
  const old = { id: 'old', title: 'Old', region: 'europe' };
  assert.deepEqual(regionsOf(old), ['europe']);
  assert.equal(inRegion(old, 'europe'), true);
  assert.equal(inRegion(old, 'asia'), false);
});

test('a worldwide project has no region', () => {
  for (const project of [{ title: 'W' }, { title: 'W', region: null }, { title: 'W', regions: [] }]) {
    assert.deepEqual(regionsOf(project), []);
    assert.equal(inRegion(project, 'asia'), false);
    assert.equal(inRegion(project, ''), true);
  }
  // The list decides when both are present.
  assert.deepEqual(regionsOf({ title: 'W', region: 'asia', regions: [] }), []);
});

test('a project without a country is still found by its text and under its regions', () => {
  const project = {
    ...accessToFinance(),
    country: '',
    countries: [],
    regions: ['africa', 'asia'],
  };

  // title, subtitle, summary and full description
  assert.equal(found(project, 'access to finance'), true);
  assert.equal(found(project, 'A2F'), true);
  assert.equal(found(project, 'women entrepreneurs'), true);
  assert.equal(found(project, '4410429'), true);

  // every assigned region
  assert.equal(inRegion(project, 'africa'), true);
  assert.equal(inRegion(project, 'asia'), true);
  assert.equal(inRegion(project, 'europe'), false);

  // no made-up country: a country it does not name does not find it
  assert.equal(found(project, 'Various countries'), false);
  assert.equal(found(project, 'Germany'), false);
  assert.doesNotMatch(projectSearchText(project), /undefined|null/);
});

test('a project with countries is found by each of them, as before', () => {
  const project = { ...accessToFinance(), country: 'Ghana, Kenya', countries: ['Ghana', 'Kenya'] };
  assert.equal(found(project, 'ghana'), true);
  assert.equal(found(project, 'Kenya'), true);
  assert.equal(found({ ...project, countries: undefined }, 'kenya'), true);
});

test('an incomplete project is still found by what it has', () => {
  // Restored from the old website: only a title and a longer name survived.
  const project = {
    id: 'advanced-technical-training',
    title: 'Advanced Technical Training',
    subtitle: 'Advanced Technical Training Programme for University Staff Members',
    country: '',
    countries: [],
    regions: [],
    description: '',
    body: [],
  };

  assert.equal(found(project, 'advanced technical'), true);
  assert.equal(found(project, 'university staff'), true);
  assert.equal(found(project, ''), true);
  assert.equal(found(project, 'Germany'), false);
  assert.deepEqual(regionsOf(project), []);
  assert.equal(inRegion(project, 'europe'), false);
  assert.equal(inRegion(project, ''), true);
  assert.doesNotMatch(projectSearchText(project), /undefined|null/);
});

test('a project with nothing but a title causes no errors', () => {
  const project = { id: 'x', title: 'Reconstruction …' };
  assert.equal(found(project, 'reconstruction'), true);
  assert.equal(found(project, 'anything else'), false);
  assert.deepEqual(regionsOf(project), []);
  assert.doesNotMatch(projectSearchText(project), /undefined|null/);
});
