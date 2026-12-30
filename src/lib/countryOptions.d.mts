export type CountryOption = { label: string; values: string[] };

type PageResult<T> = {
  items: T[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
};

type Sortable = { id: string; yearStart?: number | null };

export const NAMES_WITH_AND: [string, string][];

export function splitCountryText(text: string | null | undefined): string[];

export function countryLabel(stored: string | null | undefined): string;

export function countryOptions(storedNames: string[] | null | undefined): CountryOption[];

export function storedNamesFor(options: CountryOption[], label: string): string[];

export function compareProjects(a: Sortable, b: Sortable): number;

export function listForCountries<T extends Sortable>(
  fetchPage: (params: Record<string, unknown>) => Promise<PageResult<T>>,
  params: Record<string, unknown>,
  storedNames: string[],
  page: number,
  pageSize: number
): Promise<PageResult<T>>;
