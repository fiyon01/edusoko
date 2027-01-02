import Link from "next/link";
import TrackedListingLink from "@/components/tracked-listing-link";
import { ArrowRight, Backpack, BookOpen, Calculator, FlaskConical, Laptop, MapPin, Package, Pencil, Search, Shirt, Tag } from "lucide-react";
import MarketplaceSearch from "@/components/marketplace-search";
import SaveListingButton from "@/components/save-listing-button";
import type { RecommendationCandidate } from "@/lib/recommendations";

const categories = [
  { label: "Books", value: "textbooks", icon: BookOpen },
  { label: "Calculators", value: "calculators", icon: Calculator },
  { label: "Uniforms", value: "uniforms", icon: Shirt },
  { label: "Bags", value: "bags", icon: Backpack },
  { label: "School boxes", value: "school_storage", icon: Package },
  { label: "Stationery", value: "stationery", icon: Pencil },
  { label: "Maths & science", value: "maths_science", icon: FlaskConical },
  { label: "Equipment", value: "school_equipment", icon: Package },
  { label: "Learning tech", value: "technology", icon: Laptop },
  { label: "Other", value: "other", icon: Tag },
];

function ProductCard({ item }: { item: RecommendationCandidate }) {
  const kind = item.listing_type === "sale" ? "For sale" : item.listing_type === "exchange" ? "Swap" : "Free";
  const price = item.listing_type === "sale" ? "KSh " + Number(item.price_kes || 0).toLocaleString("en-KE") : item.listing_type === "exchange" ? "Open to swap" : "Free";
  return (
    <article className="buyer-market-card">
      <div className="buyer-market-card-image">
        <SaveListingButton listingId={item.id} compact/>
        <TrackedListingLink href={"/listings/" + item.id + "?from=account"} listingId={item.id} aria-label={"View " + item.title}>
          {item.image_urls?.[0] ? <img src={item.image_urls[0]} alt={item.title} loading="lazy" /> : <div className="buyer-market-image-placeholder"><Package size={30} /></div>}
        </TrackedListingLink>
        <span className={"buyer-market-kind buyer-market-kind-" + item.listing_type}>{kind}</span>
      </div>
      <TrackedListingLink href={"/listings/" + item.id + "?from=account"} listingId={item.id} className="buyer-market-card-copy">
        <small>{item.category.replaceAll("_", " ")}{item.item_variant ? " · " + item.item_variant.replaceAll("_", " ") : ""}</small>
        <b>{item.title}</b>
        {item.brand && <span className="buyer-market-brand">{item.brand}</span>}
        <strong>{price}</strong>
        <span className="buyer-market-card-location"><MapPin size={12} />{item.item_location || "Location shared by seller"}</span>
      </TrackedListingLink>
    </article>
  );
}

function Shelf({ title, href, items, emptyTitle, emptyCopy, featured = false }: {
  title: string; href: string; items: RecommendationCandidate[]; emptyTitle: string; emptyCopy: string; featured?: boolean;
}) {
  return (
    <section className={"buyer-market-shelf" + (featured ? " buyer-market-shelf-featured" : "")}>
      <div className="buyer-market-shelf-heading">
        <h2>{title}</h2>
        <Link href={href}>View all <ArrowRight size={14} /></Link>
      </div>
      {items.length ? (
        <div className={featured ? "buyer-market-products buyer-market-products-grid" : "buyer-market-products"} aria-label={title}>
          {items.map(item => <ProductCard key={item.id} item={item} />)}
        </div>
      ) : (
        <div className="buyer-market-empty-shelf"><span><Package size={19} /></span><div><b>{emptyTitle}</b><p>{emptyCopy}</p></div><Link href={href}>Browse <ArrowRight size={13} /></Link></div>
      )}
    </section>
  );
}

type HeroSettings={hero_image_url:string|null;hero_headline:string;hero_description:string;hero_cta_label:string;hero_cta_url:string};
type OfferBanner={id:string;title:string;description:string;image_url:string;target_url:string};
export default function BuyerMarketplaceHome({ products, recommendations, personalised, heroSettings, offerBanners }: {
  products: RecommendationCandidate[]; recommendations: RecommendationCandidate[]; personalised: boolean; heroSettings:HeroSettings|null; offerBanners:OfferBanner[];
}) {
  const fresh = products.slice(0, 10);
  const freeAndSwap = products.filter(x => x.listing_type === "giveaway" || x.listing_type === "exchange").slice(0, 8);
  const under500 = products.filter(x => x.listing_type === "sale" && Number(x.price_kes || 0) > 0 && Number(x.price_kes || 0) <= 500).slice(0, 8);
  // Compose the hero visual from real active marketplace photos, never stock imagery.
  const heroProducts = products.filter(item => item.image_urls?.[0]).slice(0, 3);

  return (
    <div className="buyer-market-home">
      <section className="buyer-market-hero">
        <div className="buyer-market-hero-copy">
          <span className="buyer-market-hero-kicker"><span /> SCHOOL ESSENTIALS, ALL IN ONE PLACE</span>
          <h1>{heroSettings?.hero_headline&&heroSettings.hero_headline!=="Find what they need."?heroSettings.hero_headline:<>Find what they need.<br /><em>Make every school day easier.</em></>}</h1>
          <p>{heroSettings?.hero_description||"Shop textbooks, uniforms, calculators and more from sellers across Kenya."}</p>
          <div className="buyer-market-hero-search">
            <MarketplaceSearch className="buyer-dashboard-search" placeholder="Search books, calculators, uniforms…" buttonLabel="Search" />
          </div>
          <div className="buyer-market-hero-foot">
            <span><Package size={14} /> Buy from local sellers</span><i />
            <span><ArrowRight size={13} /> Buy, swap or find free items</span>
          </div>
          <Link href={heroSettings?.hero_cta_url||"/search"} className="buyer-market-hero-cta">{heroSettings?.hero_cta_label||"Explore listings"} <ArrowRight size={14}/></Link>
        </div>
        <div className={"buyer-market-hero-poster"+(heroSettings?.hero_image_url?" has-managed-hero":"")} aria-label="EduSoko marketplace hero">
          {heroSettings?.hero_image_url ? <img className="buyer-market-managed-hero-image" src={heroSettings.hero_image_url} alt="EduSoko marketplace promotion"/> : heroProducts.length ? heroProducts.map((item, index) => (
            <Link href={"/listings/" + item.id + "?from=account"} key={item.id} className={"buyer-market-poster-tile buyer-market-poster-tile-" + index}>
              <img src={item.image_urls![0]} alt={item.title} />
              <span>{item.title}</span>
            </Link>
          )) : (
            <div className="buyer-market-poster-empty"><BookOpen size={42} /><Calculator size={38} /><Backpack size={44} /></div>
          )}
          <span className="buyer-market-poster-caption">{heroSettings?.hero_image_url?"EDUSOKO MARKETPLACE":"REAL FINDS ON EDUSOKO"}</span>
        </div>
      </section>

      <nav className="buyer-market-category-strip" aria-label="Shop by category">
        {categories.map(({ label, value, icon: Icon }) => (
          <Link href={"/search?category=" + value} key={value}><Icon size={15} /><span>{label}</span></Link>
        ))}
        <Link href="/search" className="buyer-market-all-categories">All categories <ArrowRight size={13} /></Link>
      </nav>

      {offerBanners.length>0&&<section className="buyer-offer-banner-section" aria-label="Current offers"><div className="buyer-offer-banner-heading"><span>OFFERS & UPDATES</span><small>Promotions from the EduSoko marketplace</small></div><div className="buyer-offer-banner-grid">{offerBanners.slice(0,3).map(offer=><Link href={offer.target_url||"/search"} className="buyer-offer-banner" key={offer.id}><img src={offer.image_url} alt=""/><span className="buyer-offer-banner-copy"><b>{offer.title}</b>{offer.description&&<small>{offer.description}</small>}<em>Explore offer <ArrowRight size={13}/></em></span></Link>)}</div></section>}

      <Shelf title="Recently added" href="/search?sort=newest" items={fresh} emptyTitle="No listings yet" emptyCopy="New school essentials will appear here as sellers add them." featured />
      <Shelf title={personalised ? "Picked for you" : "Worth exploring"} href="/search" items={recommendations.slice(0, 8)} emptyTitle="Your recommendations will appear here" emptyCopy="Browse a few listings to help us understand what you’re looking for." />
      <Shelf title="Under KSh 500" href="/search?sort=price_low" items={under500} emptyTitle="No items in this price range yet" emptyCopy="Browse all listings to find something within your budget." />
      <Shelf title="Free & open to exchange" href="/search?type=giveaway" items={freeAndSwap} emptyTitle="Nothing free or open to swap right now" emptyCopy="Check back as new community listings are added." />
      <div className="buyer-market-sell-banner"><div><span>HAVE AN ITEM TO PASS ON?</span><h2>List it on EduSoko.</h2></div><Link href="/sell/onboarding">Start selling <ArrowRight size={15} /></Link></div>
    </div>
  );
}
