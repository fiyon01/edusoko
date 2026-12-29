import Link from "next/link";
import BrandLogo from "@/components/brand-logo";
import FeaturedProductsCarousel from "@/components/featured-products-carousel";
import MarketplaceSearch from "@/components/marketplace-search";
import PopularSearches from "@/components/popular-searches";
import { createClient } from "@/lib/supabase/server";
import { selectFeaturedProducts } from "@/lib/featured-products";
import {
  ArrowRight, ArrowUpRight, GraduationCap, HeartHandshake, Menu, Search, ShieldCheck, Tag, Users,
} from "lucide-react";


const websiteStructuredData = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: "EduSoko",
  url: "https://edusoko.vercel.app",
  description: "Kenya's marketplace for school and learning essentials.",
  inLanguage: "en-KE",
  potentialAction: {
    "@type": "SearchAction",
    target: "https://edusoko.vercel.app/search?q={search_term_string}",
    "query-input": "required name=search_term_string",
  },
};

const categories = [
  { name: "Textbooks & revision", value: "textbooks", detail: "Course books, set texts and past papers", image: "textbooks", label: "LEARN" },
  { name: "Uniforms & shoes", value: "uniforms", detail: "Uniform pieces, sportswear and shoes", image: "uniforms", label: "SCHOOL WEAR" },
  { name: "Bags & accessories", value: "bags", detail: "Backpacks, lunch bags and more", image: "bags", label: "EVERYDAY" },
  { name: "Calculators", value: "calculators", detail: "Scientific, basic and graphing calculators", image: "calculators", label: "CALCULATE" },
  { name: "Maths & science", value: "maths_science", detail: "Geometry sets, lab tools and science kits", image: "maths-science", label: "GET EQUIPPED" },
  { name: "Stationery", value: "stationery", detail: "Pens, notebooks and art supplies", image: "stationery", label: "CREATE" },
  { name: "Learning technology", value: "technology", detail: "Laptops, tablets and digital tools", image: "technology", label: "GO DIGITAL" },
];

function Brand() { return <BrandLogo/>; }

function Header() {
  return <>
    <div className="announcement"><span>KENYA&apos;S SCHOOL ESSENTIALS MARKETPLACE</span><span className="announcement-right">BUY · SELL · EXCHANGE · GIVE</span></div>
    <header className="site-header"><div className="page-wrap header-inner"><Brand/>
      <nav className="desktop-nav" aria-label="Main navigation"><a href="#marketplace">Explore</a><a href="#how-it-works">How it works</a><a href="/safety">Safety</a></nav>
      <div className="header-actions"><Link className="login-link" href="/login">Log in</Link><Link className="button button-primary button-small" href="/sell">Start selling <ArrowUpRight size={15}/></Link>
        <details className="mobile-menu"><summary aria-label="Open navigation menu"><Menu size={21}/></summary><nav aria-label="Mobile navigation"><a href="#marketplace">Explore</a><a href="#how-it-works">How it works</a><a href="/safety">Safety</a><Link href="/login">Log in</Link><Link href="/sell">Start selling</Link></nav></details>
      </div>
    </div></header>
  </>;
}


function Hero() {
  const actions = [
    { title: "Buy school items", detail: "Find books, uniforms, bags and supplies listed by other people.", step: "01", action: "Find items", href: "/search", icon: Search, tone: "find" },
    { title: "Sell an item", detail: "List something your family no longer needs.", step: "02", action: "Start selling", href: "/sell", icon: Tag, tone: "sell" },
    { title: "Exchange items", detail: "Swap an item with another person by agreement.", step: "03", action: "Find exchanges", href: "/search?type=exchange", icon: HeartHandshake, tone: "swap" },
    { title: "Give items away", detail: "Pass on useful school things for free.", step: "04", action: "Find free items", href: "/search?type=giveaway", icon: Users, tone: "give" },
  ];
  return <section className="hero-section"><div className="hero-grid page-wrap">
    <div className="hero-copy"><div className="eyebrow"><span className="eyebrow-dot"/> KENYA&apos;S MARKETPLACE FOR SCHOOL ITEMS</div>
      <h1>Find school items.<br/><em>Buy, sell or pass them on.</em></h1>
      <p className="hero-description">Find textbooks, uniforms, calculators, bags and other school essentials listed by people in Kenya. You can also sell, exchange or give away items your family no longer needs.</p>
      <MarketplaceSearch className="hero-search" placeholder="Search for a textbook, calculator, uniform…" buttonLabel="Search"/>
      <PopularSearches />
      <div className="hero-actions"><Link href="/search" className="button button-primary">Browse school items <ArrowRight size={17}/></Link><Link href="/sell" className="button button-outline">Sell or give away</Link></div>
      <p className="hero-trust-line"><ShieldCheck size={15}/> Browse freely. Create an account only when you are ready to list or contact a seller.</p>
    </div>
    <div className="hero-action-board" aria-label="Four ways to use EduSoko">
      <div className="hero-board-heading"><span>ONE MARKETPLACE</span><b>Four simple ways to use EduSoko</b></div>
      <div className="hero-action-grid">{actions.map(({title,detail,step,action,href,icon:Icon,tone})=><Link href={href} className={"hero-action-card hero-action-"+tone} key={step}>
        <div className="hero-action-card-top"><span className="hero-action-icon"><Icon size={22}/></span><small>{step}</small></div>
        <b>{title}</b><p>{detail}</p><span className="hero-action-link">{action} <ArrowRight size={13}/></span>
      </Link>)}</div>
      <div className="hero-board-foot"><span className="hero-board-pulse"/><span>Search, compare and contact the person listing the item.</span></div>
    </div>
  </div><div className="hero-bottom page-wrap"><span>SCHOOL ITEMS FOR FAMILIES AND LEARNERS IN KENYA</span><span className="hero-bottom-line"/><span>BUY <i>·</i> SELL <i>·</i> EXCHANGE <i>·</i> GIVE</span></div></section>;
}
function MarketplaceSection() {
  return <section id="marketplace" className="marketplace-section section-pad"><div className="page-wrap">
    <div className="marketplace-intro"><div><span className="section-kicker">A MARKETPLACE BUILT AROUND SCHOOL LIFE</span><h2>What are you looking for?</h2><p>Explore the essentials learners use every day. Find something new, discover a pre-loved option, or pass an item on when it is no longer needed.</p></div><Link className="text-link" href="/search">View all categories <ArrowRight size={16}/></Link></div>
    <div className="product-grid">{categories.map((item,index)=>{return <Link className="product-card" href={`/search?category=${item.value}`} key={item.name}>
      <div className="product-visual"><img src={`/images/discover/${item.image}.webp`} alt={item.name + " school essentials"} loading="lazy" decoding="async"/></div><div className="product-card-body"><div className="product-card-meta"><span>{item.label}</span><span className="product-card-number">0{index+1}</span></div><h3>{item.name}</h3><p>{item.detail}</p><span className="product-card-link">Explore category <ArrowUpRight size={15}/></span></div>
    </Link>})}</div>
    <div className="marketplace-footnote"><ShieldCheck size={16}/><span>Listings are created by community members. Check item details and condition, ask questions, and agree on payment and handover directly.</span></div>
  </div></section>;
}


function HowItWorks() {
  return <section id="how-it-works" className="how-section section-pad"><div className="page-wrap">
    <div className="journey-intro"><span className="section-kicker">TWO SIDES. ONE CLEAR PROCESS.</span><h2>Know what happens before you buy or list.</h2><p>EduSoko helps people find the right school essentials, agree directly, and organise the handover. Here is what each side does.</p></div>
    <div className="journey-columns">
      <article className="journey-panel journey-buyer"><header><span className="journey-icon"><Search size={20}/></span><div><span className="journey-label">FOR BUYERS</span><h3>From search to handover</h3></div></header>
        <ol className="journey-list">
          <li><b>Find the right listing</b><p>Search by name, category or learning need. Open a listing to check photos, condition, price, location and the seller’s description.</p></li>
          <li><b>Ask before you commit</b><p>Start a conversation with the seller. Ask about edition, condition, availability and price. You can compare options and discuss exchange or giveaway listings too.</p></li>
          <li><b>Unlock direct contact when ready</b><p>When you are ready to arrange the next step, either you or the seller can request an unlock. You each pay KSh35. Once both payments are confirmed, the seller’s number, WhatsApp option and private location pins become available.</p></li>
          <li><b>Choose how to connect and collect</b><p>Call or open WhatsApp with a message prepared for you to send. Share or receive a pickup pin, then agree on a meeting. Self-collection is available; motorcycle delivery is optional.</p></li>
          <li><b>Complete the arrangement</b><p>For a sale, pay the seller directly and have them confirm receipt. For an exchange or giveaway, agree on the handover. Both sides confirm the handover in EduSoko.</p></li>
        </ol>
      </article>
      <article className="journey-panel journey-seller"><header><span className="journey-icon"><Tag size={20}/></span><div><span className="journey-label">FOR SELLERS</span><h3>From listing to completion</h3></div></header>
        <ol className="journey-list">
          <li><b>Create a useful listing</b><p>Add clear photos, an accurate title, category, condition, description, price where applicable, and item location. Choose whether to sell, exchange or give it away.</p></li>
          <li><b>Respond and answer questions</b><p>Buyers can message you through EduSoko. Clarify the item’s condition, edition, availability and terms so both sides know what is being offered.</p></li>
          <li><b>Accept the connection request</b><p>Either person can initiate the unlock. You and the buyer each pay KSh35. Direct contact and private location sharing open only after both payments are verified.</p></li>
          <li><b>Arrange the handover</b><p>Share a pickup pin and choose a meeting plan together. The buyer may choose self-collection or request optional motorcycle delivery.</p></li>
          <li><b>Confirm and close</b><p>For a sale, check your own M-Pesa or bank account and confirm when payment arrives. Then both parties confirm the handover in EduSoko.</p></li>
        </ol>
      </article>
    </div>
    <div className="journey-delivery"><span className="journey-delivery-icon"><ShieldCheck size={19}/></span><div><b>Choosing motorcycle delivery?</b><p>Delivery is optional. If requested, EduSoko coordinates a delivery quote; both buyer and seller accept it, the buyer pays the quoted delivery fee, and an approved rider is assigned. You can follow the delivery and confirm receipt. The item’s purchase price is still paid directly to the seller.</p></div></div>
    <div className="journey-bottom"><span>Questions before you proceed?</span><Link href="/safety">Read how to trade safely <ArrowRight size={15}/></Link><Link href="/help">Visit help & support <ArrowRight size={15}/></Link></div>
  </div></section>;
}

function SellBanner() {
  return <section className="sell-banner-section"><div className="page-wrap"><div className="sell-banner"><div className="sell-banner-mark"><GraduationCap size={34}/></div><div className="sell-banner-copy"><span>HAVE SCHOOL ITEMS TO PASS ON?</span><h2>Make space. Help another learner.</h2><p>List your first item and connect with someone who needs it.</p></div><Link className="button button-warm" href="/sell">List an item <ArrowUpRight size={17}/></Link></div></div></section>;
}

export default async function HomePage() {
  const supabase = await createClient();
  const { data: candidates } = supabase ? await supabase.from("listings").select("id,title,description,category,condition,listing_type,price_kes,item_location,image_urls,item_variant,created_at,seller_id").eq("status","active").order("created_at",{ascending:false}).limit(48) : { data: [] };
  const featuredProducts = selectFeaturedProducts(candidates || [], 12);
  return <main><script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteStructuredData).replace(/</g, "\\u003c") }}/><Header/><Hero/><MarketplaceSection/><FeaturedProductsCarousel products={featuredProducts || []}/><HowItWorks/><SellBanner/>
    <footer className="site-footer"><div className="page-wrap footer-main"><div className="footer-brand"><Brand/><p>The marketplace for learning essentials. Buy, sell, exchange and give school items a second life.</p><span>Made for Kenya&apos;s learning community.</span></div><div className="footer-column"><b>Marketplace</b><Link href="/search">Browse items</Link><Link href="/search">Categories</Link><Link href="/sell">Sell an item</Link></div><div className="footer-column"><b>Community</b><Link href="#how-it-works">How it works</Link><Link href="/safety">Safety centre</Link><Link href="/help">Help & support</Link></div><div className="footer-column"><b>Your account</b><Link href="/login">Log in</Link><Link href="/register">Create account</Link><Link href="/account">My EduSoko</Link></div></div><div className="footer-bottom"><div className="page-wrap"><span>© {new Date().getFullYear()} EduSoko. All rights reserved.</span><span>Pass value forward <HeartHandshake size={14}/></span></div></div></footer>
  </main>;
}