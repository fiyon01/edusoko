import Link from "next/link";
import { ArrowRight, Backpack, BookOpen, Calculator, FlaskConical, Laptop, MapPin, Package, Pencil, Search, Shirt, Tag } from "lucide-react";
import MarketplaceSearch from "@/components/marketplace-search";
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
    <Link href={"/listings/" + item.id} className="buyer-market-card">
      <div className="buyer-market-card-image">
        {item.image_urls?.[0] ? <img src={item.image_urls[0]} alt={item.title} loading="lazy" /> : <Package size={28} />}
        <span className={"buyer-market-kind buyer-market-kind-" + item.listing_type}>{kind}</span>
      </div>
      <div className="buyer-market-card-copy">
        <small>{item.category.replaceAll("_", " ")}{item.item_variant ? " · " + item.item_variant.replaceAll("_", " ") : ""}</small>
        <b>{item.title}</b>
        <strong>{price}</strong>
        <span><MapPin size={12} />{item.item_location || "Location shared by seller"}</span>
      </div>
    </Link>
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

export default function BuyerMarketplaceHome({ products, recommendations, personalised }: {
  products: RecommendationCandidate[]; recommendations: RecommendationCandidate[]; personalised: boolean;
}) {
  const fresh = products.slice(0, 8);
  const freeAndSwap = products.filter(x => x.listing_type === "giveaway" || x.listing_type === "exchange").slice(0, 8);
  const under500 = products.filter(x => x.listing_type === "sale" && Number(x.price_kes || 0) > 0 && Number(x.price_kes || 0) <= 500).slice(0, 8);
  const bannerProduct = products.find(item => item.image_urls?.[0]) || products[0];

  return (
    <div className="buyer-market-home">
      <div className="buyer-market-search-row">
        <div className="buyer-market-search-mark"><Search size={18} /></div>
        <MarketplaceSearch className="buyer-dashboard-search" placeholder="What do you need for school?" buttonLabel="Search" />
      </div>

      {bannerProduct ? (
        <Link href={"/listings/" + bannerProduct.id} className="buyer-market-banner">
          <div className="buyer-market-banner-image">
            {bannerProduct.image_urls?.[0] ? <img src={bannerProduct.image_urls[0]} alt="" /> : <div className="buyer-market-banner-placeholder"><BookOpen size={64} /></div>}
          </div>
          <div className="buyer-market-banner-shade" />
          <div className="buyer-market-banner-copy">
            <span>JUST LISTED ON EDUSOKO</span>
            <strong>{bannerProduct.title}</strong>
            <small>{bannerProduct.listing_type === "sale" ? "KSh " + Number(bannerProduct.price_kes || 0).toLocaleString("en-KE") : bannerProduct.listing_type === "exchange" ? "Available to swap" : "Available for free"}</small>
          </div>
          <span className="buyer-market-banner-arrow"><ArrowRight size={18} /></span>
        </Link>
      ) : (
        <div className="buyer-market-banner buyer-market-banner-empty" aria-hidden="true"><div className="buyer-market-banner-empty-art"><BookOpen size={50} /><Calculator size={34} /><Pencil size={30} /></div></div>
      )}

      <nav className="buyer-market-category-strip" aria-label="Shop by category">
        {categories.map(({ label, value, icon: Icon }) => (
          <Link href={"/search?category=" + value} key={value}><Icon size={15} /><span>{label}</span></Link>
        ))}
        <Link href="/search" className="buyer-market-all-categories">All <ArrowRight size={13} /></Link>
      </nav>

      <Shelf title="Recently added" href="/search?sort=newest" items={fresh} emptyTitle="No listings yet" emptyCopy="New school essentials will appear here as sellers add them." featured />
      <Shelf title={personalised ? "Picked for you" : "Worth exploring"} href="/search" items={recommendations.slice(0, 8)} emptyTitle="Your recommendations will appear here" emptyCopy="Browse a few listings to help us understand what you’re looking for." />
      <Shelf title="Under KSh 500" href="/search?sort=price_low" items={under500} emptyTitle="No items in this price range yet" emptyCopy="Browse all listings to find something within your budget." />
      <Shelf title="Free & open to exchange" href="/search?type=giveaway" items={freeAndSwap} emptyTitle="Nothing free or open to swap right now" emptyCopy="Check back as new community listings are added." />
      <div className="buyer-market-sell-banner"><div><span>HAVE AN ITEM TO PASS ON?</span><h2>List it on EduSoko.</h2></div><Link href="/sell/onboarding">Start selling <ArrowRight size={15} /></Link></div>
    </div>
  );
}
