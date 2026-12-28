import Link from "next/link";
import { ArrowRight, Backpack, BookOpen, Calculator, FlaskConical, Gift, Laptop, MapPin, Package, Pencil, Shirt, Sparkles, Tag, Truck, Wallet } from "lucide-react";
import MarketplaceSearch from "@/components/marketplace-search";
import type { RecommendationCandidate } from "@/lib/recommendations";

const categories = [
  { label: "Textbooks", value: "textbooks", icon: BookOpen, tone: "sage" },
  { label: "Calculators", value: "calculators", icon: Calculator, tone: "blue" },
  { label: "Uniforms & shoes", value: "uniforms", icon: Shirt, tone: "peach" },
  { label: "Bags", value: "bags", icon: Backpack, tone: "lavender" },
  { label: "Metallic boxes", value: "school_storage", icon: Package, tone: "gold" },
  { label: "Stationery", value: "stationery", icon: Pencil, tone: "mint" },
  { label: "Maths & science", value: "maths_science", icon: FlaskConical, tone: "blue" },
  { label: "School equipment", value: "school_equipment", icon: Package, tone: "peach" },
  { label: "Learning tech", value: "technology", icon: Laptop, tone: "lavender" },
  { label: "Other essentials", value: "other", icon: Tag, tone: "sage" },
];

function ProductCard({ item }: { item: RecommendationCandidate }) {
  const kind = item.listing_type === "sale" ? "For sale" : item.listing_type === "exchange" ? "Swap" : "Free";
  const price = item.listing_type === "sale"
    ? "KSh " + Number(item.price_kes || 0).toLocaleString("en-KE")
    : item.listing_type === "exchange" ? "Open to swap" : "Free";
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

function Shelf({ title, eyebrow, href, items, emptyTitle, emptyCopy, tone = "plain" }: {
  title: string; eyebrow: string; href: string; items: RecommendationCandidate[];
  emptyTitle: string; emptyCopy: string; tone?: "plain" | "warm" | "green";
}) {
  return (
    <section className={"buyer-market-shelf buyer-market-shelf-" + tone}>
      <div className="buyer-market-shelf-heading">
        <div><span>{eyebrow}</span><h2>{title}</h2></div>
        <Link href={href}>See all <ArrowRight size={15} /></Link>
      </div>
      {items.length ? (
        <div className="buyer-market-products" aria-label={title + " products"}>
          {items.map(item => <ProductCard key={item.id} item={item} />)}
        </div>
      ) : (
        <div className="buyer-market-empty-shelf">
          <span><Package size={20} /></span>
          <div><b>{emptyTitle}</b><p>{emptyCopy}</p></div>
          <Link href={href}>Browse items <ArrowRight size={13} /></Link>
        </div>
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

  return (
    <div className="buyer-market-home">
      <section className="buyer-market-hero">
        <div className="buyer-market-hero-copy">
          <span className="buyer-market-hero-kicker"><Sparkles size={13} /> THE SCHOOL ESSENTIALS MARKETPLACE</span>
          <h1>Everything they need<br /><em>for the next big thing.</em></h1>
          <p>Find textbooks, uniforms, calculators and everyday school essentials — from people and shops around Kenya.</p>
          <div className="buyer-market-hero-search">
            <MarketplaceSearch className="buyer-dashboard-search" placeholder="Search books, calculators, school boxes…" buttonLabel="Search" />
            <div className="buyer-market-search-hints"><span>Popular:</span><Link href="/search?q=mathematics">Mathematics</Link><Link href="/search?q=calculator">Calculators</Link><Link href="/search?category=school_storage">School boxes</Link></div>
          </div>
        </div>
        <div className="buyer-market-hero-art" aria-hidden="true">
          <div className="buyer-market-art-orbit buyer-market-art-orbit-one" />
          <div className="buyer-market-art-orbit buyer-market-art-orbit-two" />
          <div className="buyer-market-art-core"><BookOpen size={76} strokeWidth={1.15} /></div>
          <div className="buyer-market-art-card buyer-market-art-card-top"><span><Calculator size={18} /></span><div><b>Ready for class</b><small>Tools to keep learning moving</small></div></div>
          <div className="buyer-market-art-card buyer-market-art-card-bottom"><span><Gift size={18} /></span><div><b>Give it another chapter</b><small>Buy · Swap · Give away</small></div></div>
          <div className="buyer-market-art-spark buyer-market-art-spark-one">✳</div>
          <div className="buyer-market-art-spark buyer-market-art-spark-two">✦</div>
        </div>
        <div className="buyer-market-hero-foot"><span><Wallet size={14} /> Deal directly with sellers</span><i /><span><Truck size={14} /> Agree on collection or delivery</span><i /><span><Gift size={14} /> Find free and exchange items</span></div>
      </section>

      <section className="buyer-market-categories">
        <div className="buyer-market-shelf-heading">
          <div><span>START EXPLORING</span><h2>What are you looking for?</h2></div>
          <Link href="/search">All categories <ArrowRight size={15} /></Link>
        </div>
        <div className="buyer-market-category-grid">
          {categories.map(({ label, value, icon: Icon, tone }) => (
            <Link href={"/search?category=" + value} key={value} className={"buyer-market-category buyer-market-category-" + tone}>
              <span><Icon size={20} /></span><b>{label}</b><ArrowRight className="buyer-market-category-arrow" size={15} />
            </Link>
          ))}
        </div>
      </section>

      <Shelf title={personalised ? "Picked for you" : "Worth a look"} eyebrow={personalised ? "BASED ON YOUR BROWSING" : "A GOOD PLACE TO START"} href="/search" items={recommendations.slice(0, 8)} emptyTitle="Your picks are taking shape" emptyCopy="Explore a few products and we’ll start bringing relevant school essentials closer to you." tone="green" />
      <Shelf title="Good finds under KSh 500" eyebrow="EASY-ON-THE-POCKET FINDS" href="/search?sort=price_low" items={under500} emptyTitle="No items in this price range yet" emptyCopy="Explore all listings to find something that fits your needs." tone="warm" />
      <Shelf title="Free & open to exchange" eyebrow="PASS IT ON OR SWAP" href="/search?type=giveaway" items={freeAndSwap} emptyTitle="Nothing free or open to swap right now" emptyCopy="Check the full catalogue again soon — new items are added by the community." />
      <Shelf title="Fresh on EduSoko" eyebrow="JUST ADDED" href="/search?sort=newest" items={fresh} emptyTitle="Be the first to discover what’s next" emptyCopy="There are no active listings yet. Explore a category or be the first to add a useful school item." />
      <section className="buyer-market-sell-banner">
        <div className="buyer-market-sell-icon"><Gift size={25} /></div>
        <div><span>HAVE SOMETHING USEFUL?</span><h2>Give school essentials a second life.</h2><p>Sell, swap or give away items another learner can use.</p></div>
        <Link href="/sell/onboarding">List an item <ArrowRight size={16} /></Link>
      </section>
      <div className="buyer-market-footer-links"><Link href="/account/giveaways"><Gift size={15} /> My requests</Link><Link href="/account/transactions">My purchases <ArrowRight size={14} /></Link><Link href="/account/messages">My messages <ArrowRight size={14} /></Link></div>
    </div>
  );
}
