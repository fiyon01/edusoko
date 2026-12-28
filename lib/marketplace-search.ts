const fields = ["title", "description", "subject", "brand", "item_variant"] as const;

const normalise = (value: string) =>
  value.toLowerCase().replace(/[^\w\s-]/g, " ").replace(/[\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);

const calculatorTerms = [
  "calculator", "calculators", "calc", "scientific calculator", "scientific calculators",
  "scientific calc", "school calculator", "school calculators", "graphing calculator",
  "basic calculator", "fx-82", "fx 82", "fx-83", "fx 83", "fx-85", "fx 85",
  "fx-991", "fx 991", "fx991", "fx991ex", "fx991es", "fx991cw", "fx82ms",
  "fx82es", "fx570es", "fx570ms", "fx-570", "fx 570", "casio fx", "casio",
  "canon f", "canon", "sharp", "el-w531", "el w531",
];

const isCalculatorSearch = (term: string) =>
  /(^|\b)(calculator|calculators|calc)(\b|$)/.test(term)
  || /^(fx[- ]?\d+[a-z]*(?:\s+(?:plus|classwiz|ex|es))?|casio(?:\s+fx[- ]?\d+[a-z]*)?)$/.test(term)
  || /^(scientific|graphing|basic) calculator/.test(term);

export function marketplaceSearchFilter(input: string): string | null {
  const term = normalise(input);
  if (term.length < 2) return null;

  const terms = new Set<string>([term]);
  if (isCalculatorSearch(term)) calculatorTerms.forEach((item) => terms.add(item));

  const clauses = new Set<string>();
  for (const value of terms) {
    const safe = value.replace(/[%_]/g, " ").trim();
    if (!safe) continue;
    for (const field of fields) clauses.add(field + ".ilike.%" + safe + "%");
  }

  // The category match is deliberate: a seller may list an "fx-991EX" without
  // ever typing the word calculator in the title or description.
  if (isCalculatorSearch(term)) clauses.add("category.eq.calculators");
  return Array.from(clauses).join(",");
}
