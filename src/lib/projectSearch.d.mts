type SearchableProject = {
  title: string;
  subtitle?: string | null;
  country?: string | null;
  countries?: string[] | null;
  description?: string | null;
  body?: string[] | null;
  region?: string | null;
  regions?: string[] | null;
};

type WithRegions = { region?: string | null; regions?: string[] | null };

export function normaliseSearch(text: string | null | undefined): string;

export function searchTerms(query: string): string[];

export function regionsOf(project: WithRegions | null | undefined): string[];

export function inRegion(project: WithRegions, region: string | null | undefined): boolean;

export function projectSearchText(project: SearchableProject): string;

export function matchesSearch(project: SearchableProject, terms: string[]): boolean;
