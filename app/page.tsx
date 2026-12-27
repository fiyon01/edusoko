import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Backpack,
  Calculator,
  Check,
  ChevronRight,
  BriefcaseBusiness,
  GraduationCap,
  Heart,
  HeartHandshake,
  Laptop,
  MapPin,
  Menu,
  Package,
  Search,
  Shirt,
  ShieldCheck,
  Sparkles,
  Tag,
  Truck,
  Users,
} from "lucide-react";

const categories = [
  { name: "Textbooks & revision", detail: "Books, set texts and past papers", icon: BookOpen, tone: "sage" },
  { name: "Uniforms & shoes", detail: "Everyday school wear", icon: Shirt, tone: "peach" },
  { name: "Stationery", detail: "The little things that add up", icon: Sparkles, tone: "blue" },
  { name: "Bags & accessories", detail: "Ready for the school day", icon: Backpack, tone: "lavender" },
  { name: "Maths equipment", detail: "Calculators and geometry sets", icon: Calculator, tone: "yellow" },
  { name: "Learning technology", detail: "Devices and digital tools", icon: Laptop, tone: "mint" },
];

function Brand() {
  return (
    <Link href="/" aria-label="EduSoko home" className="flex shrink-0 items-center gap-2.5">
      <span className="grid h-10 w-10 place-items-center rounded-[13px] bg-[#174b3a] text-white shadow-sm">
        <svg aria-hidden="true" width="27" height="27" viewBox="0 0 32 32" fill="none">
          <path d="M5 7h3l3.2 16.2h15.5l3-12H10" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
          <path d="M13 13.5h5v8h-5zM19.5 12h5v9.5h-5z" fill="#f4a340" stroke="white" strokeWidth="1.2" strokeLinejoin="round"/>
          <circle cx="14" cy="27" r="1.8" fill="white"/><circle cx="25" cy="27" r="1.8" fill="white"/>
        </svg>
      </span>
      <span className="text-[21px] font-extrabold tracking-[-1.1px] text-[#172b4d]">edu<span className="text-[#174b3a]">soko</span><span className="text-[#f4a340]">.</span></span>
    </Link>
  );
}

function HeroArtwork() {
  return <div className="hero-art" role="img" aria-label="School books, backpack, uniform, stationery and calculator arranged together">
    <div className="art-orbit art-orbit-one"/><div className="art-orbit art-orbit-two"/><div className="art-sun"/>
    <div className="art-note"><span className="note-check"><Check size={13}/></span><span><b>Good things,</b><small>used again</small></span></div>
    <svg className="school-still-life" viewBox="0 0 580 470" fill="none" aria-hidden="true">
      <ellipse cx="291" cy="405" rx="232" ry="25" fill="#183B30" opacity=".10"/><path d="M68 349h438l-29 57H94z" fill="#D6B58B"/><path d="M68 349h438l-9 16H77z" fill="#E9D1B1"/>
      <g transform="translate(83 182) rotate(-8 86 100)"><rect width="172" height="194" rx="9" fill="#1D684C"/><rect x="9" y="8" width="154" height="178" rx="5" fill="#2B795A"/><path d="M24 28h123M24 42h84" stroke="#B8D8C3" strokeWidth="2" opacity=".6"/><text x="24" y="130" fill="white" fontSize="21" fontWeight="800">LEARN</text><text x="24" y="151" fill="#D9EBDD" fontSize="9" letterSpacing="2">EVERY DAY</text><path d="M0 10h9v174H0z" fill="#164C38"/></g>
      <g transform="translate(186 252) rotate(5 95 55)"><rect width="205" height="110" rx="7" fill="#F4A64B"/><rect x="8" y="8" width="189" height="94" rx="4" fill="#F8BD72"/><path d="M23 27h154M23 41h154M23 55h154M23 69h111" stroke="#9B642D" strokeWidth="1.5" opacity=".45"/></g>
      <g transform="translate(345 101) rotate(8 76 135)"><path d="M23 47C23 20 43 0 72 0s49 20 49 47v24H23V47Z" fill="#172E50"/><rect y="55" width="145" height="225" rx="35" fill="#203B62"/><rect x="15" y="69" width="115" height="188" rx="26" fill="#294A74"/><path d="M42 63c0-18 13-32 30-32s30 14 30 32" stroke="#91A8C3" strokeWidth="8" strokeLinecap="round"/><rect x="28" y="157" width="89" height="79" rx="17" fill="#172E50"/><path d="M43 176h59M43 188h59" stroke="#7890AC" strokeWidth="3" strokeLinecap="round"/></g>
      <g transform="translate(248 91) rotate(-5 55 60)"><path d="m8 29 49-29 48 29-12 12H20L8 29Z" fill="#F0EEE5"/><rect x="20" y="41" width="73" height="104" fill="#F7F5EE"/><path d="M20 41h73v14H20z" fill="#DCE4E0"/><path d="m42 41 14 19 15-19" fill="#203B62"/></g>
      <g transform="translate(170 318) rotate(-12 28 40)"><rect width="55" height="78" rx="7" fill="#26394E"/><rect x="7" y="8" width="41" height="18" rx="3" fill="#C8D8D2"/><path d="M10 37h35M10 48h35M10 59h35" stroke="#91A79D" strokeWidth="3" strokeLinecap="round"/><circle cx="17" cy="68" r="2" fill="#F2A447"/><circle cx="27" cy="68" r="2" fill="#F2A447"/><circle cx="37" cy="68" r="2" fill="#F2A447"/></g>
      <g transform="translate(88 325) rotate(12 45 10)"><path d="m0 9 87-9-5 12L0 18z" fill="#E7A64E"/><path d="m0 9 10-1-2 9z" fill="#D4B18C"/><path d="m0 9 4 0-2 5z" fill="#283747"/></g>
    </svg><div className="art-caption"><Sparkles size={14}/> Pass value forward</div>
  </div>;
}

function Header() {
  return <><div className="announcement"><span>KENYA&apos;S MARKETPLACE FOR LEARNING ESSENTIALS</span><a href="#how-it-works">A smarter way to shop <ArrowUpRight size={12}/></a></div>
    <header className="site-header"><div className="page-wrap header-inner"><Brand/><nav className="desktop-nav" aria-label="Main navigation"><a href="#categories">Explore categories</a><a href="#why-edusoko">Why EduSoko</a><a href="#how-it-works">How it works</a></nav>
      <div className="header-actions"><a className="login-link" href="/login">Log in</a><a className="button button-primary button-small" href="/sell">Sell an item <ArrowUpRight size={15}/></a><details className="mobile-menu"><summary aria-label="Open navigation menu"><Menu size={21}/></summary><nav aria-label="Mobile navigation"><a href="#categories">Explore categories</a><a href="#why-edusoko">Why EduSoko</a><a href="#how-it-works">How it works</a><a href="/login">Log in</a><a href="/sell">Sell an item</a></nav></details></div>
    </div></header></>;
}

export default function HomePage() {
  return <main><Header/>
    <section className="hero-section"><div className="hero-grid page-wrap"><div className="hero-copy"><div className="eyebrow"><span className="eyebrow-dot"/> THE SCHOOL ESSENTIALS MARKETPLACE</div>
      <h1>School essentials.<br/><em>Shared smarter.</em></h1><p className="hero-description">Find what your learner needs. Give out what they’ve outgrown. EduSoko helps families keep useful school essentials moving.</p>
      <form action="/search" className="hero-search"><Search size={20} aria-hidden="true"/><input name="q" type="search" placeholder="Search books, uniforms, calculators..." aria-label="Search school essentials"/><button type="submit">Search <ArrowRight size={16}/></button></form>
      <div className="popular-searches"><span>Popular:</span><a href="/search?q=textbooks">Textbooks</a><a href="/search?q=uniforms">Uniforms</a><a href="/search?q=school+bags">School bags</a></div>
      <div className="hero-proof"><span className="proof-icon"><ShieldCheck size={17}/></span><span><b>Built around trust and clarity</b><small>Know the item. Know the condition. Connect directly.</small></span></div>
    </div><HeroArtwork/></div><div className="hero-bottom page-wrap"><span>MADE FOR THE LEARNING COMMUNITY</span><span className="hero-bottom-line"/><span>BUY <i>·</i> SELL <i>·</i> EXCHANGE <i>·</i> GIVE</span></div></section>

    <section id="categories" className="categories-section section-pad"><div className="page-wrap"><div className="section-heading"><div><span className="section-kicker">FIND YOUR NEXT SCHOOL ESSENTIAL</span><h2>Start with what you need.</h2><p>From the first school bell to the final exam, find the essentials that help learners move forward.</p></div><a className="text-link" href="/categories">Explore all categories <ArrowRight size={16}/></a></div>
      <div className="category-grid">{categories.map(({name,detail,icon:Icon,tone})=><a className="category-card" href={`/categories/${name.toLowerCase().replaceAll(" ","-")}`} key={name}><span className={`category-icon ${tone}`}><Icon size={22} strokeWidth={1.8}/></span><span className="category-card-copy"><b>{name}</b><small>{detail}</small></span><ChevronRight className="category-arrow" size={17}/></a>)}</div>
    </div></section>

    <section id="why-edusoko" className="purpose-section section-pad"><div className="page-wrap purpose-layout"><div className="purpose-intro"><span className="section-kicker">MORE THAN BUYING AND SELLING</span><h2>Good learning essentials should go further.</h2><p>School items often have plenty of life left in them. EduSoko makes it easier to pass that value to another family, learner or educator.</p><a className="text-link" href="#how-it-works">Discover how it works <ArrowRight size={16}/></a></div>
      <div className="purpose-cards"><article className="purpose-card"><span className="purpose-icon green"><BookOpen size={21}/></span><span className="purpose-number">01 / FIND</span><h3>Find what you need</h3><p>Discover new and pre-loved essentials across learning levels, subjects and school life.</p></article><article className="purpose-card"><span className="purpose-icon orange"><HeartHandshake size={21}/></span><span className="purpose-number">02 / PASS ON</span><h3>Give useful things another turn</h3><p>Sell, exchange or give away items your learner no longer needs.</p></article><article className="purpose-card"><span className="purpose-icon blue"><Users size={21}/></span><span className="purpose-number">03 / CONNECT</span><h3>Deal with clarity</h3><p>Connect with other members, agree on the details and arrange a handover.</p></article></div>
    </div></section>

    <section id="how-it-works" className="how-section section-pad"><div className="page-wrap"><div className="how-heading"><span className="section-kicker">STRAIGHTFORWARD FROM THE START</span><h2>A better way to keep school essentials moving.</h2></div>
      <div className="steps-grid"><div className="step"><span className="step-count">01</span><span className="step-icon"><Search size={21}/></span><h3>Discover</h3><p>Search by item, category or learning need. Explore options at your own pace.</p></div><div className="step-connector"/><div className="step"><span className="step-count">02</span><span className="step-icon"><Users size={21}/></span><h3>Connect</h3><p>Ask questions, discuss condition and agree on the details with the other person.</p></div><div className="step-connector"/><div className="step"><span className="step-count">03</span><span className="step-icon"><Truck size={21}/></span><h3>Complete the handover</h3><p>Arrange collection or delivery and confirm that the item has changed hands.</p></div></div>
      <p className="direct-note"><ShieldCheck size={15}/> Payments and handovers are agreed directly between members. Always follow safe-trading guidance.</p>
    </div></section>

    <section className="sell-banner-section"><div className="page-wrap"><div className="sell-banner"><div className="sell-banner-mark"><GraduationCap size={34}/></div><div className="sell-banner-copy"><span>MAKE ROOM. PASS VALUE ON.</span><h2>Someone else could use what you no longer need.</h2><p>List a school essential and help it find its next learner.</p></div><a className="button button-warm" href="/sell">Start selling <ArrowUpRight size={17}/></a><div className="banner-decoration" aria-hidden="true"/></div></div></section>

    <footer className="site-footer"><div className="page-wrap footer-main"><div className="footer-brand"><Brand/><p>The marketplace for learning essentials. Buy better, waste less, keep learning.</p><span>Made for Kenya&apos;s learning community.</span></div><div className="footer-column"><b>Marketplace</b><a href="/search">Browse items</a><a href="/categories">Categories</a><a href="/sell">Sell an item</a></div><div className="footer-column"><b>Community</b><a href="#how-it-works">How it works</a><a href="/safety">Safety centre</a><a href="/help">Help & support</a></div><div className="footer-column"><b>Your account</b><a href="/login">Log in</a><a href="/register">Create account</a><a href="/account">My EduSoko</a></div></div>
      <div className="footer-bottom"><div className="page-wrap"><span>© {new Date().getFullYear()} EduSoko. All rights reserved.</span><span>Pass value forward <HeartHandshake size={14}/></span></div></div>
    </footer></main>;
}