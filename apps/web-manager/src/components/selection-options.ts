export type SelectionOption = {
  value: string;
  label: string;
  description?: string;
  keywords?: string;
  disabled?: boolean;
};

export function normalizeSelectionSearch(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("fr").trim();
}

export function filterSelectionOptions(options: readonly SelectionOption[], query: string): SelectionOption[] {
  const terms = normalizeSelectionSearch(query).split(/\s+/).filter(Boolean);
  return options.filter((option) => {
    const searchable = normalizeSelectionSearch([option.label, option.description, option.keywords].join(" "));
    return terms.every((term) => searchable.includes(term));
  });
}
