export type FeaturedCandidate = {
  id: string;
  title: string;
  description?: string | null;
  category: string;
  condition: string;
  listing_type: string;
  price_kes: number | null;
  item_location: string;
  image_urls: string[] | null;
  item_variant?: string | null;
  created_at?: string;
  seller_id?: string;
};

const hash = (value: string) => {
  let result = 2166136261;
  for (let i = 0; i < value.length; i++) result = Math.imul(result ^ value.charCodeAt(i), 16777619);
  return result >>> 0;
};

export function selectFeaturedProducts<T extends FeaturedCandidate>(candidates: T[], limit = 12): T[] {
  const week = Math.floor(Date.now() / (7 * 24 * 60 * 60 * 1000));
  const seenListings = new Set<string>();
  const eligible = candidates.filter((item) => {
    if (!item.image_urls?.some((url) => Boolean(url)) || item.title.trim().length < 5 || item.item_location.trim().length < 2) return false;
    const title = item.title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    const identity = (item.seller_id || "seller") + ":" + item.category + ":" + title;
    if (seenListings.has(identity)) return false;
    seenListings.add(identity);
    return true;
  });
  const ranked = eligible.map((item) => {
    const ageHours = item.created_at ? Math.max(0, (Date.now() - new Date(item.created_at).getTime()) / 3_600_000) : 0;
    const freshness = Math.max(0, 18 - Math.log2(ageHours + 1) * 2);
    const completeness = (item.image_urls?.length ? 8 : 0)
      + (item.description?.trim().length && item.description.trim().length >= 35 ? 4 : 0)
      + (item.item_location?.trim() ? 2 : 0)
      + (item.condition ? 1 : 0);
    const rotation = hash(item.id + ":" + week) / 0xffffffff;
    return { item, score: freshness + completeness + rotation * 5 };
  }).sort((a, b) => b.score - a.score);

  const selected: T[] = [];
  const usedCategories = new Set<string>();
  const usedSellers = new Set<string>();
  const usedTypes = new Set<string>();
  const remaining = [...ranked];
  while (selected.length < limit && remaining.length) {
    let bestIndex = 0;
    let bestScore = -Infinity;
    remaining.forEach(({ item, score }, index) => {
      const diversity = (usedCategories.has(item.category) ? -7 : 8)
        + (item.seller_id && usedSellers.has(item.seller_id) ? -5 : 4)
        + (usedTypes.has(item.listing_type) ? -1 : 2);
      if (score + diversity > bestScore) { bestScore = score + diversity; bestIndex = index; }
    });
    const [{ item }] = remaining.splice(bestIndex, 1);
    selected.push(item);
    usedCategories.add(item.category);
    usedTypes.add(item.listing_type);
    if (item.seller_id) usedSellers.add(item.seller_id);
  }
  return selected;
}
