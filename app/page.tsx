import Link from "next/link";
import BrandLogo from "@/components/brand-logo";
import FeaturedProductsCarousel from "@/components/featured-products-carousel";
import MarketplaceSearch from "@/components/marketplace-search";
import { createClient } from "@/lib/supabase/server";
import { selectFeaturedProducts } from "@/lib/featured-products";
import {
  ArrowRight, ArrowUpRight, Backpack, BookOpen, Calculator, GraduationCap, HeartHandshake, Laptop, Menu, Search,
  ShieldCheck, Shirt, Sparkles, Tag, Users, PencilRuler,
} from "lucide-react";

const categories = [
  { name: "Textbooks & revision", value: "textbooks", detail: "Course books, set texts and past papers", icon: BookOpen, tone: "sage", visual: "books", label: "LEARN" },
  { name: "Uniforms & shoes", value: "uniforms", detail: "Uniform pieces, sportswear and shoes", icon: Shirt, tone: "peach", visual: "uniform", label: "SCHOOL WEAR" },
  { name: "Bags & accessories", value: "bags", detail: "Backpacks, lunch bags and more", icon: Backpack, tone: "blue", visual: "bag", label: "EVERYDAY" },
  { name: "Calculators", value: "calculators", detail: "Scientific, basic and graphing calculators", icon: Calculator, tone: "yellow", visual: "maths", label: "CALCULATE" },
  { name: "Maths & science", value: "maths_science", detail: "Geometry sets, lab tools and science kits", icon: PencilRuler, tone: "lavender", visual: "maths", label: "GET EQUIPPED" },
  { name: "Stationery", value: "stationery", detail: "Pens, notebooks and art supplies", icon: PencilRuler, tone: "lavender", visual: "stationery", label: "CREATE" },
  { name: "Learning technology", value: "technology", detail: "Laptops, tablets and digital tools", icon: Laptop, tone: "mint", visual: "tech", label: "GO DIGITAL" },
];

function Brand() { return <BrandLogo/>; }

function Header() {
  return <>
    <div className="announcement"><span>KENYA&apos;S SCHOOL ESSENTIALS MARKETPLACE</span><span className="announcement-right">BUY · SELL · EXCHANGE · GIVE</span></div>
    <header className="site-header"><div className="page-wrap header-inner"><Brand/>
      <nav className="desktop-nav" aria-label="Main navigation"><a href="#marketplace">Explore</a><a href="#how-it-works">How it works</a><a href="#community">Our community</a></nav>
      <div className="header-actions"><Link className="login-link" href="/login">Log in</Link><Link className="button button-primary button-small" href="/sell">Start selling <ArrowUpRight size={15}/></Link>
        <details className="mobile-menu"><summary aria-label="Open navigation menu"><Menu size={21}/></summary><nav aria-label="Mobile navigation"><a href="#marketplace">Explore</a><a href="#how-it-works">How it works</a><a href="#community">Our community</a><Link href="/login">Log in</Link><Link href="/sell">Start selling</Link></nav></details>
      </div>
    </div></header>
  </>;
}

function ProductVisual({ type }: { type: string }) {
  const Icon = type === "books" ? BookOpen : type === "uniform" ? Shirt : type === "bag" ? Backpack : type === "maths" ? Calculator : type === "tech" ? Laptop : PencilRuler;
  return <div className={`product-visual visual-${type}`} aria-hidden="true">
    <span className="visual-orbit"/><span className="visual-object"><Icon size={66} strokeWidth={1.15}/></span>
    <span className="visual-spark visual-spark-one"/><span className="visual-spark visual-spark-two"/>
  </div>;
}

function Hero() {
  const actions = [
    { title: "Find what you need", detail: "Search books, calculators, uniforms and more.", step: "01", action: "Browse items", href: "/search", icon: Search, tone: "find" },
    { title: "Sell what you no longer use", detail: "Create a listing and connect with a new owner.", step: "02", action: "List an item", href: "/sell", icon: Tag, tone: "sell" },
    { title: "Exchange with someone", detail: "Offer an item and agree on a useful swap.", step: "03", action: "Explore swaps", href: "/search?type=exchange", icon: HeartHandshake, tone: "swap" },
    { title: "Give it a second life", detail: "Offer good items free to another learner.", step: "04", action: "Find giveaways", href: "/search?type=giveaway", icon: Users, tone: "give" },
  ];
  return <section className="hero-section"><div className="hero-grid page-wrap">
    <div className="hero-copy"><div className="eyebrow"><span className="eyebrow-dot"/> KENYA&apos;S MARKETPLACE FOR SCHOOL ITEMS</div>
      <h1>School things,<br/><em>found. sold. shared.</em></h1>
      <p className="hero-description">EduSoko is a place to find school essentials, sell items you no longer need, exchange with other families, or give things away. Search textbooks, calculators, uniforms, bags, stationery and more — all in one marketplace.</p>
      <MarketplaceSearch className="hero-search" placeholder="Search for a textbook, calculator, uniform…" buttonLabel="Search"/>
      <div className="popular-searches"><span>Popular:</span><a href="/search?q=KCSE+revision">KCSE revision</a><a href="/search?q=uniforms">Uniforms</a><a href="/search?q=calculators">Calculators</a></div>
      <div className="hero-actions"><Link href="/search" className="button button-primary">Browse school items <ArrowRight size={17}/></Link><Link href="/sell" className="button button-outline">Sell or give away</Link></div>
      <p className="hero-trust-line"><ShieldCheck size={15}/> Browse freely. Create an account only when you are ready to list or contact a seller.</p>
    </div>
    <div className="hero-action-board" aria-label="Four ways to use EduSoko">
      <div className="hero-board-heading"><span>ONE MARKETPLACE</span><b>Four simple ways to use it</b></div>
      <div className="hero-action-grid">{actions.map(({title,detail,step,action,href,icon:Icon,tone})=><Link href={href} className={"hero-action-card hero-action-"+tone} key={step}>
        <div className="hero-action-card-top"><span className="hero-action-icon"><Icon size={22}/></span><small>{step}</small></div>
        <b>{title}</b><p>{detail}</p><span className="hero-action-link">{action} <ArrowRight size={13}/></span>
      </Link>)}</div>
      <div className="hero-board-foot"><span className="hero-board-pulse"/><span>Find it. Pass it on. Keep learning.</span></div>
    </div>
  </div><div className="hero-bottom page-wrap"><span>MADE FOR KENYA&apos;S LEARNING COMMUNITY</span><span className="hero-bottom-line"/><span>BUY <i>·</i> SELL <i>·</i> EXCHANGE <i>·</i> GIVE</span></div></section>;
}
function MarketplaceSection() {
  return <section id="marketplace" className="marketplace-section section-pad"><div className="page-wrap">
    <div className="marketplace-intro"><div><span className="section-kicker">A MARKETPLACE BUILT AROUND SCHOOL LIFE</span><h2>What are you looking for?</h2><p>Explore the essentials learners use every day. Find something new, discover a pre-loved option, or pass an item on when it is no longer needed.</p></div><Link className="text-link" href="/search">View all categories <ArrowRight size={16}/></Link></div>
    <div className="product-grid">{categories.map((item,index)=>{return <Link className="product-card" href={`/search?category=${item.value}`} key={item.name}>
      <ProductVisual type={item.visual}/><div className="product-card-body"><div className="product-card-meta"><span>{item.label}</span><span className="product-card-number">0{index+1}</span></div><h3>{item.name}</h3><p>{item.detail}</p><span className="product-card-link">Explore category <ArrowUpRight size={15}/></span></div>
    </Link>})}</div>
    <div className="marketplace-footnote"><ShieldCheck size={16}/><span>Listings are created by community members. Check item details and condition, ask questions, and agree on payment and handover directly.</span></div>
  </div></section>;
}

function WaysToUse() {
  const ways=[
    {n:"01",title:"Buy what you need",copy:"Find school essentials from other families, learners and education communities.",icon:Search,tone:"green",cta:"Browse items"},
    {n:"02",title:"Sell what you’ve outgrown",copy:"Give textbooks, uniforms, bags and equipment a useful next life.",icon:Tag,tone:"orange",cta:"List an item"},
    {n:"03",title:"Exchange with someone",copy:"Swap useful school items instead of letting them sit unused.",icon:HeartHandshake,tone:"blue",cta:"Explore exchanges"},
    {n:"04",title:"Give it away",copy:"Offer items in good condition to someone who can put them to use.",icon:Users,tone:"violet",cta:"See how it works"},
  ];
  return <section id="community" className="ways-section section-pad"><div className="page-wrap"><div className="section-heading centered-heading"><span className="section-kicker">MORE THAN A SHOP</span><h2>Four ways to make school essentials go further.</h2><p>EduSoko connects people around the things that help learning happen.</p></div>
    <div className="ways-grid">{ways.map(({n,title,copy,icon:Icon,tone,cta})=><article className="way-card" key={n}><div className="way-top"><span className={`way-icon ${tone}`}><Icon size={22}/></span><span className="way-number">{n}</span></div><h3>{title}</h3><p>{copy}</p><Link href={n==="02"?"/sell":"/search"}>{cta}<ArrowRight size={15}/></Link></article>)}</div>
  </div></section>;
}

function HowItWorks() {
  return <section id="how-it-works" className="how-section section-pad"><div className="page-wrap how-layout"><div className="how-heading"><span className="section-kicker">SIMPLE BY DESIGN</span><h2>From finding an item to getting it home.</h2><p>No complicated checkout. Connect with the person listing the item, ask what you need to know, then agree on a safe collection or delivery.</p><Link href="/safety" className="text-link">Read safe-trading tips <ArrowRight size={16}/></Link></div>
    <div className="how-steps"><div className="how-step"><span>01</span><div><h3>Discover</h3><p>Search by item, category, curriculum or learning need.</p></div></div><div className="how-step"><span>02</span><div><h3>Talk and agree</h3><p>Contact the lister, confirm condition, price or exchange terms.</p></div></div><div className="how-step"><span>03</span><div><h3>Meet and hand over</h3><p>Arrange collection or delivery and confirm the item is as agreed.</p></div></div></div>
  </div></section>;
}

function SellBanner() {
  return <section className="sell-banner-section"><div className="page-wrap"><div className="sell-banner"><div className="sell-banner-mark"><GraduationCap size={34}/></div><div className="sell-banner-copy"><span>HAVE SCHOOL ITEMS TO PASS ON?</span><h2>Make space. Help another learner.</h2><p>List your first item and connect with someone who needs it.</p></div><Link className="button button-warm" href="/sell">List an item <ArrowUpRight size={17}/></Link></div></div></section>;
}

export default async function HomePage() {
  const supabase = await createClient();
  const { data: candidates } = supabase ? await supabase.from("listings").select("id,title,description,category,condition,listing_type,price_kes,item_location,image_urls,item_variant,created_at,seller_id").eq("status","active").order("created_at",{ascending:false}).limit(48) : { data: [] };
  const featuredProducts = selectFeaturedProducts(candidates || [], 12);
  return <main><Header/><Hero/><MarketplaceSection/><FeaturedProductsCarousel products={featuredProducts || []}/><WaysToUse/><HowItWorks/><SellBanner/>
    <footer className="site-footer"><div className="page-wrap footer-main"><div className="footer-brand"><Brand/><p>The marketplace for learning essentials. Buy, sell, exchange and give school items a second life.</p><span>Made for Kenya&apos;s learning community.</span></div><div className="footer-column"><b>Marketplace</b><Link href="/search">Browse items</Link><Link href="/search">Categories</Link><Link href="/sell">Sell an item</Link></div><div className="footer-column"><b>Community</b><Link href="#how-it-works">How it works</Link><Link href="/safety">Safety centre</Link><Link href="/help">Help & support</Link></div><div className="footer-column"><b>Your account</b><Link href="/login">Log in</Link><Link href="/register">Create account</Link><Link href="/account">My EduSoko</Link></div></div><div className="footer-bottom"><div className="page-wrap"><span>© {new Date().getFullYear()} EduSoko. All rights reserved.</span><span>Pass value forward <HeartHandshake size={14}/></span></div></div></footer>
  </main>;
}