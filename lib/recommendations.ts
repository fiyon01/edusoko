export type RecommendationSignal = { category: string; item_variant: string | null; listing_type: string; item_location: string | null; event_type: string; created_at: string };
export type RecommendationCandidate = { id: string; title: string; category: string; condition: string; listing_type: string; price_kes: number | null; item_location: string; image_urls: string[] | null; item_variant: string | null; brand: string | null; created_at: string; seller_id: string };
const eventWeight: Record<string, number> = { view: 1, click: 2, message: 4, save: 5, purchase: 7 };
const norm = (value: string | null | undefined) => (value || "").toLowerCase().trim();
export function rankRecommendedProducts<T extends RecommendationCandidate>(candidates: T[], signals: RecommendationSignal[], limit = 6): T[] {
 const now = Date.now();
 const categoryWeights = new Map<string, number>();
 const variantWeights = new Map<string, number>();
 const typeWeights = new Map<string, number>();
 const locationWeights = new Map<string, number>();
 for (const signal of signals) {
  const ageDays = Math.max(0, (now - new Date(signal.created_at).getTime()) / 86400000);
  const weight = (eventWeight[signal.event_type] || 1) * Math.exp(-ageDays / 21);
  const category = norm(signal.category);
  if (category) categoryWeights.set(category, (categoryWeights.get(category) || 0) + weight);
  const variant = norm(signal.item_variant);
  if (variant) variantWeights.set(variant, (variantWeights.get(variant) || 0) + weight * 0.65);
  const type = norm(signal.listing_type);
  if (type) typeWeights.set(type, (typeWeights.get(type) || 0) + weight * 0.3);
  const location = norm(signal.item_location);
  if (location) locationWeights.set(location, (locationWeights.get(location) || 0) + weight * 0.2);
 }
 const maxCategory = Math.max(1, ...categoryWeights.values());
 const maxVariant = Math.max(1, ...variantWeights.values());
 const maxType = Math.max(1, ...typeWeights.values());
 const maxLocation = Math.max(1, ...locationWeights.values());
 const ranked = candidates.filter(item => item.title?.trim() && item.status !== "sold" && item.image_urls !== undefined).map(item => {
  const ageHours = Math.max(0, (now - new Date(item.created_at).getTime()) / 3600000);
  const freshness = 7 * Math.exp(-ageHours / 240);
  const quality = (item.image_urls?.length ? 2.5 : 0) + (item.title.length >= 12 ? 0.7 : 0) + (item.item_location ? 0.8 : 0) + (item.condition ? 0.5 : 0);
  const category = categoryWeights.get(norm(item.category)) || 0;
  const variant = variantWeights.get(norm(item.item_variant)) || 0;
  const type = typeWeights.get(norm(item.listing_type)) || 0;
  const location = locationWeights.get(norm(item.item_location)) || 0;
  const personal = signals.length ? 13 * category / maxCategory + 5 * variant / maxVariant + 2 * type / maxType + 1.5 * location / maxLocation : 0;
  const score = freshness + quality + personal;
  return { item, score };
 }).sort((a,b) => b.score-a.score);
 const selected: T[] = [];
 const sellers = new Set<string>();
 const categories = new Set<string>();
 for (const entry of ranked) {
  if (selected.length >= limit) break;
  const sellerRepeated = sellers.has(entry.item.seller_id);
  const categoryRepeated = categories.has(entry.item.category);
  if (selected.length < limit - 1 && sellerRepeated && ranked.length > limit) continue;
  if (selected.length < Math.min(3, limit) && categoryRepeated && ranked.length > limit * 1.5) continue;
  selected.push(entry.item); sellers.add(entry.item.seller_id); categories.add(entry.item.category);
 }
 for (const entry of ranked) { if (selected.length >= limit) break; if (!selected.some(item => item.id === entry.item.id)) selected.push(entry.item); }
 return selected;
}
