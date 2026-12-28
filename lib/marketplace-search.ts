const fields = ["title", "description", "subject", "brand", "item_variant"] as const;

const normalise = (value: string) =>
  value.toLowerCase().replace(/[^\\w\\s-]/g, " ").replace(/[\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);

const calculatorTerms = [
  "calculator", "calculators", "calc", "scientific calculator", "scientific calculators",
  "fx-82", "fx 82", "fx-83", "fx 83", "fx-85", "fx 85", "fx-991", "fx 991",
  "fx-570", "fx 570", "casio fx", "casio", "canon f", "canon", "sharp", "el-w531", "el w531", "graphing calculator", "basic calculator",
];

export function marketplaceSearchFilter(input: string): string | null {
  const term = normalise(input);
  if (term.length < 2) return null;
  const terms = new Set<string>([term]);
  if (/(^|\b)(calculator|calculators|calc)(\b|$)/.test(term) || /^(fx[- ]?\d+|casio)$/.test(term)) {
    calculatorTerms.forEach((item) => terms.add(item));
  }
  const clauses = new Set<string>();
  for (const value of terms) {
    const safe = value.replace(/[%_]/g, " ").trim();
    if (!safe) continue;
    for (const field of fields) clauses.add(field + ".ilike.%" + safe + "%");
  }
  if (terms.size > 1) clauses.add("category.eq.calculators");
  return Array.from(clauses).join(",");
}

export function marketplaceCategoryFilter(category: string): string | null {
  if (category === "calculators") {
    return [
      "category.eq.calculators",
      "title.ilike.%calculator%",
      "description.ilike.%calculator%",
      "item_variant.ilike.%calculator%",
      "title.ilike.%fx-%",
      "title.ilike.%fx %",
      "title.ilike.%casio%",
      "brand.ilike.%casio%",
      "item_variant.ilike.%scientific%",
    ].join(",");
  }
  return null;
}
