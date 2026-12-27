import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  BriefcaseBusiness,
  GraduationCap,
  Heart,
  Laptop,
  MapPin,
  Menu,
  Package,
  Search,
  ShieldCheck,
  Sparkles,
  Tag,
  Truck,
  Users,
} from "lucide-react";

const categories = [
  { name: "Textbooks", detail: "Curriculum & revision", icon: BookOpen, tone: "bg-[#e9f1e9] text-[#245d43]" },
  { name: "Uniforms", detail: "New term, less spend", icon: GraduationCap, tone: "bg-[#f8eee2] text-[#9a5c20]" },
  { name: "Stationery", detail: "Ready to learn", icon: BriefcaseBusiness, tone: "bg-[#e9eef8] text-[#385b91]" },
  { name: "Technology", detail: "Learning devices", icon: Laptop, tone: "bg-[#f1eafa] text-[#76539a]" },
  { name: "School bags", detail: "Bags & accessories", icon: Package, tone: "bg-[#f9e9e8] text-[#a64d48]" },
  { name: "Sports & more", detail: "Beyond the classroom", icon: Sparkles, tone: "bg-[#e8f2f2] text-[#397273]" },
];

const sampleListings = [
  { title: "Secondary Mathematics", meta: "Form 2 · 3rd Edition", price: "KSh 450", old: "KSh 850", area: "Kilimani, Nairobi", condition: "Very good", art: "bg-[#e8efe7]", cover: "bg-[#315d48]", coverTitle: "MATHEMATICS" },
  { title: "Complete school uniform", meta: "Size  Tiny · Navy blue", price: "KSh 700", old: "", area: "Thika, Kiambu", condition: "Good", art: "bg-[#f5ece1]", cover: "bg-[#d28d46]", coverTitle: "SCHOOL KIT" },
  { title: "Scientific calculator", meta: "Casio · FX series", price: "KSh 850", old: "KSh 1,200", area: "Rongai, Kajiado", condition: "Like new", art: "bg-[#e8edf3]", cover: "bg-[#384b63]", coverTitle: "CALCULATOR" },
  { title: "English set books", meta: "Set book collection", price: "KSh 300", old: "", area: "Westlands, Nairobi", condition: "Good", art: "bg-[#f0eaf3]", cover: "bg-[#75517c]", coverTitle: "SET BOOKS" },
];

function Brand() {
  return (
    <a href="/" aria-label="EduSoko home" className="flex shrink-0 items-center gap-2.5">
      <span className="grid h-10 w-10 place-items-center rounded-[13px] bg-[#174b3a] text-white shadow-sm">
        <svg aria-hidden="true" viewBox="0 0 48 48" className="h-8 w-8" fill="none">
          <path d="M5.5 13.5 18.5 9l10 4v24l-10-4-13 4V13.5Z" fill="#F4A340" />
          <path d="M18.5 9v24M8 18.5l7.5-2.5M8 24l7.5-2.5" stroke="#102D46" strokeWidth="1.8" strokeLinecap="round" />
          <path d="m28.5 13 9-3v22.5l-9 4.5V13Z" fill="#fff" />
          <path d="M28.5 13v24" stroke="#102D46" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M25 38h17l-3.2-12H29" stroke="#fff" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="32" cy="42" r="2.1" fill="#F4A340" />
          <circle cx="40" cy="42" r="2.1" fill="#F4A340" />
        </svg>
      </span>
      <span className="text-[21px] font-extrabold tracking-[-1.1px] text-[#172b4d]">Edu<span className="text-[#174b3a]">Soko</span></span>
    </a>
  );
}
function Header() {
  return (
    <>
      <div className="bg-[#123c30] text-center px-4 py-2 text-[11px] font-medium tracking-wide text-white/90 sm:text-xs">
        A smarter way to shop for school essentials. <a href="#how-it-works" className="ml-1 font-bold text-[#ffc16f] underline underline-offset-2">See how it works</a>
      </div>
      <header className="sticky top-0 z-40 border-b border-[#e9ede9] bg-white/95 backdrop-blur-md">
        <div className="container-shell flex h-[76px] items-center justify-between gap-6">
          <Brand />
          <nav className="hidden items-center gap-8 text-[13px] font-semibold text-[#526174] lg:flex" aria-label="Main navigation">
            <a className="transition hover:text-[#174b3a]" href="#categories">Explore</a>
            <a className="transition hover:text-[#174b3a]" href="#listings">Discover items</a>
            <a className="transition hover:text-[#174b3a]" href="#how-it-works">How it works</a>
          </nav>
          <div className="flex items-center gap-2 sm:gap-3">
            <a href="/login" className="hidden px-3 py-2 text-[13px] font-bold text-[#34445a] transition hover:text-[#174b3a] sm:inline-flex">Log in</a>
            <a href="/sell" className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#174b3a] px-4 text-[12px] font-bold text-white shadow-[0_4px_12px_rgba(23,75,58,.14)] transition hover:-translate-y-0.5 hover:bg-[#10392d] sm:px-5 sm:text-[13px]">
              Start selling <ArrowUpRight size={15} />
            </a>
            <details className="relative lg:hidden">
              <summary aria-label="Open navigation menu" className="grid h-10 w-10 cursor-pointer list-none place-items-center rounded-xl border border-[#e5ebe5] text-[#345443] [&::-webkit-details-marker]:hidden">
                <Menu size={19} />
              </summary>
              <div className="absolute right-0 top-12 z-50 grid w-52 gap-1 rounded-2xl border border-[#e5ebe5] bg-white p-2 shadow-[0_16px_40px_rgba(20,45,30,.14)]">
                <a className="rounded-xl px-3 py-3 text-[13px] font-semibold text-[#405348] hover:bg-[#f3f7f2]" href="#categories">Explore categories</a>
                <a className="rounded-xl px-3 py-3 text-[13px] font-semibold text-[#405348] hover:bg-[#f3f7f2]" href="#listings">Discover items</a>
                <a className="rounded-xl px-3 py-3 text-[13px] font-semibold text-[#405348] hover:bg-[#f3f7f2]" href="#how-it-works">How it works</a>
                <a className="rounded-xl px-3 py-3 text-[13px] font-semibold text-[#405348] hover:bg-[#f3f7f2]" href="/login">Log in</a>
              </div>
            </details>
          </div>
        </div>
      </header>
    </>
  );
}

function ProductCard({ item }: { item: (typeof sampleListings)[number] }) {
  return (
    <article className="group overflow-hidden rounded-2xl border border-[#e9ede9] bg-white transition duration-200 hover:-translate-y-1 hover:border-[#d3dfd5] hover:shadow-[0_14px_36px_rgba(24,48,37,.09)]">
      <div className={`product-art relative h-[190px] ${item.art}`}>
        <div className={`book-cover ${item.cover}`}>
          <span>EDUSOKO FINDS</span>
          <strong>{item.coverTitle}</strong>
          <span>PRE-LOVED · READY TO LEARN</span>
        </div>
        <span className="absolute left-3 top-3 rounded-full bg-white/90 px-2.5 py-1 text-[9px] font-bold uppercase tracking-wider text-[#4b5c50] backdrop-blur">Preview item</span>
        <button aria-label={`Save ${item.title}`} className="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-full bg-white/90 text-[#5d6b62] transition hover:text-[#b34e4e]">
          <Heart size={15} />
        </button>
      </div>
      <div className="p-4">
        <div className="mb-1 flex items-center justify-between gap-2">
          <span className="text-[10px] font-semibold text-[#6e7e73]">{item.condition}</span>
          <span className="flex items-center gap-1 text-[10px] text-[#879188]"><MapPin size={11} />{item.area}</span>
        </div>
        <h3 className="truncate text-[14px] font-bold text-[#24364b]">{item.title}</h3>
        <p className="mt-1 truncate text-[11px] text-[#89948d]">{item.meta}</p>
        <div className="mt-3 flex items-end gap-2">
          <span className="text-[17px] font-extrabold tracking-[-.5px] text-[#174b3a]">{item.price}</span>
          {item.old && <span className="pb-0.5 text-[11px] text-[#a2aaa4] line-through">{item.old}</span>}
        </div>
      </div>
    </article>
  );
}

export default function HomePage() {
  return (
    <main className="min-h-screen overflow-hidden bg-white">
      <Header />

      <section className="relative bg-[#f6f8f4]">
        <div className="hero-pattern absolute inset-0 opacity-40" />
        <div className="container-shell relative grid min-h-[570px] items-center gap-10 py-14 md:grid-cols-[1.08fr_.92fr] md:py-20">
          <div className="max-w-[610px]">
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-[#dce8dd] bg-white/80 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[.12em] text-[#37674c] shadow-sm">
              <span className="h-1.5 w-1.5 rounded-full bg-[#f4a340]" /> Kenya’s school essentials marketplace
            </div>
            <h1 className="max-w-[620px] text-[43px] font-extrabold leading-[1.06] tracking-[-2.4px] text-[#172b4d] sm:text-[55px] lg:text-[64px]">
              Good things deserve a <span className="relative inline-block text-[#1d6548]">second school life<span className="absolute -bottom-1 left-0 h-[5px] w-full rounded-full bg-[#f4a340]/75" /></span>.
            </h1>
            <p className="mt-6 max-w-[490px] text-[15px] leading-7 text-[#657467] sm:text-[16px]">
              Find the books, uniforms and learning essentials you need. Sell what your learner has outgrown. Pass value on.
            </p>

            <form action="/search" className="mt-8 flex max-w-[550px] items-center rounded-2xl border border-[#e1e8df] bg-white p-1.5 shadow-[0_12px_32px_rgba(36,64,43,.08)]">
              <Search className="ml-3 shrink-0 text-[#789080]" size={19} />
              <input name="q" aria-label="Search school essentials" placeholder="What are you looking for?" className="h-11 min-w-0 flex-1 bg-transparent px-3 text-[13px] text-[#24364b] outline-none placeholder:text-[#a0aaa2]" />
              <button type="submit" className="inline-flex h-11 shrink-0 items-center gap-2 rounded-xl bg-[#174b3a] px-4 text-[12px] font-bold text-white transition hover:bg-[#10392d] sm:px-5 sm:text-[13px]">Search <ArrowRight size={15} /></button>
            </form>

            <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] text-[#819084]">
              <span className="font-bold text-[#647467]">Popular:</span>
              <a href="/search?q=textbooks" className="underline decoration-[#cbd8cc] underline-offset-4 hover:text-[#174b3a]">Textbooks</a>
              <a href="/search?q=uniforms" className="underline decoration-[#cbd8cc] underline-offset-4 hover:text-[#174b3a]">Uniforms</a>
              <a href="/search?q=calculators" className="underline decoration-[#cbd8cc] underline-offset-4 hover:text-[#174b3a]">Calculators</a>
              <a href="/search?q=school+bags" className="underline decoration-[#cbd8cc] underline-offset-4 hover:text-[#174b3a]">School bags</a>
            </div>

            <div className="mt-9 flex items-center gap-5 border-t border-[#e3eae1] pt-6">
              <div className="flex -space-x-2">
                {["bg-[#d8a47e]", "bg-[#8aaf9b]", "bg-[#d5c18e]", "bg-[#a8b7ce]"].map((c, i) => <span key={i} className={`grid h-8 w-8 place-items-center rounded-full border-2 border-[#f6f8f4] ${c} text-[9px] font-bold text-white`}>{["P","S","T","L"][i]}</span>)}
              </div>
              <p className="text-[11px] leading-4 text-[#758477]"><strong className="text-[#344b3b]">For families, learners & educators</strong><br />Buy better. Waste less. Keep learning.</p>
            </div>
          </div>

          <div className="relative mx-auto hidden h-[440px] w-full max-w-[490px] md:block">
            <div className="absolute right-3 top-5 h-[340px] w-[340px] rounded-full bg-[#e6eee4]" />
            <div className="absolute right-0 top-0 h-[370px] w-[370px] rounded-full border border-[#d9e5d8]" />
            <div className="absolute left-4 top-12 h-[310px] w-[310px] rounded-full border border-dashed border-[#cfddcf]" />
            <div className="absolute left-[80px] top-[72px] h-[285px] w-[285px] rotate-[-8deg] rounded-[34px] bg-[#174b3a] p-6 shadow-[0_28px_60px_rgba(22,64,47,.22)]">
              <div className="flex items-center justify-between text-white/70"><span className="text-[10px] font-bold uppercase tracking-[.2em]">The learning loop</span><Sparkles size={17} /></div>
              <div className="mt-10 text-[39px] font-black leading-[.98] tracking-[-2px] text-white">Pass it<br />forward<span className="text-[#f4a340]">.</span></div>
              <div className="mt-5 h-px bg-white/20" />
              <div className="mt-4 flex items-center justify-between text-[11px] text-white/75"><span>Learn. Share. Repeat.</span><ArrowUpRight size={16} /></div>
              <div className="absolute -bottom-5 right-7 h-[104px] w-[82px] rotate-[17deg] rounded-md bg-[#f4a340] p-2 shadow-xl">
                <div className="h-full rounded border border-white/40 p-2 text-[8px] font-black leading-3 text-[#5e401e]">A NEW<br />CHAPTER<br /><span className="mt-2 block text-[20px]">↗</span></div>
              </div>
            </div>
            <div className="absolute -left-1 top-[105px] flex items-center gap-3 rounded-2xl border border-[#e8eee7] bg-white p-3.5 shadow-[0_12px_30px_rgba(35,57,42,.10)]">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#edf4ec] text-[#286348]"><BookOpen size={19} /></span>
              <span><strong className="block text-[12px] text-[#24364b]">Books find new readers</strong><small className="text-[10px] text-[#8b978e]">Keep knowledge moving</small></span>
            </div>
            <div className="absolute -right-2 bottom-[54px] flex items-center gap-3 rounded-2xl border border-[#e8eee7] bg-white p-3.5 shadow-[0_12px_30px_rgba(35,57,42,.10)]">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#fff3e3] text-[#b77932]"><Tag size={19} /></span>
              <span><strong className="block text-[12px] text-[#24364b]">Value goes further</strong><small className="text-[10px] text-[#8b978e]">Buy, sell, swap or give</small></span>
            </div>
            <div className="absolute bottom-2 left-[92px] flex items-center gap-2 rounded-full bg-white px-4 py-2 text-[10px] font-bold text-[#42634d] shadow-md"><span className="h-2 w-2 rounded-full bg-[#70a77d]" /> A more thoughtful marketplace</div>
          </div>
        </div>
      </section>

      <section className="border-y border-[#edf0ec] bg-white">
        <div className="container-shell grid grid-cols-2 gap-5 py-5 sm:grid-cols-4 sm:gap-8">
          {[
            { icon: ShieldCheck, title: "Shop with clarity", sub: "Know who you’re dealing with" },
            { icon: RefreshCwIcon, title: "Give items another turn", sub: "Buy, sell, exchange or give" },
            { icon: MapPin, title: "Find items nearby", sub: "Discover by your area" },
            { icon: Heart, title: "Keep value in use", sub: "Less waste, more opportunity" },
          ].map(({ icon: Icon, title, sub }) => <div key={title} className="flex items-center gap-3"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#f0f5ef] text-[#3b6d4d]"><Icon size={17} /></span><span><strong className="block text-[11px] text-[#34475a] sm:text-[12px]">{title}</strong><small className="mt-0.5 block text-[9px] text-[#89948c] sm:text-[10px]">{sub}</small></span></div>)}
        </div>
      </section>

      <section id="categories" className="container-shell py-16 sm:py-20">
        <div className="mb-8 flex items-end justify-between gap-4">
          <div><span className="eyebrow">Explore the marketplace</span><h2 className="mt-2 text-[27px] font-extrabold tracking-[-1px] text-[#172b4d] sm:text-[34px]">What are you looking for?</h2><p className="mt-2 text-[13px] text-[#849087]">A place for everything that helps a learner thrive.</p></div>
          <a href="/categories" className="mb-1 hidden items-center gap-2 text-[12px] font-bold text-[#245c43] sm:inline-flex">All categories <ArrowRight size={15} /></a>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {categories.map(({ name, detail, icon: Icon, tone }) => <a key={name} href={`/categories/${name.toLowerCase().replaceAll(" ", "-")}`} className="group rounded-2xl border border-[#e9ede9] bg-white p-4 transition hover:-translate-y-1 hover:border-[#cdddcf] hover:shadow-[0_10px_24px_rgba(31,65,43,.07)] sm:p-5"><span className={`mb-5 grid h-11 w-11 place-items-center rounded-[14px] ${tone} transition group-hover:scale-105`}><Icon size={20} strokeWidth={1.8} /></span><strong className="block text-[13px] font-bold text-[#293c50]">{name}</strong><span className="mt-1 block text-[10px] text-[#8b978e]">{detail}</span><ArrowUpRight className="mt-4 text-[#9eaaa0] transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#245c43]" size={15} /></a>)}
        </div>
      </section>

      <section id="listings" className="bg-[#f7f8f5] py-16 sm:py-20">
        <div className="container-shell">
          <div className="mb-8 flex items-end justify-between gap-4">
            <div><span className="eyebrow">A little inspiration</span><h2 className="mt-2 text-[27px] font-extrabold tracking-[-1px] text-[#172b4d] sm:text-[34px]">Good finds go a long way.</h2><p className="mt-2 text-[13px] text-[#849087]">A preview of the kinds of essentials you’ll find on EduSoko.</p></div>
            <a href="/search" className="mb-1 hidden items-center gap-2 text-[12px] font-bold text-[#245c43] sm:inline-flex">Explore items <ArrowRight size={15} /></a>
          </div>
          <div className="mb-5 flex flex-wrap gap-2">
            {["All items", "Books", "Uniforms", "Stationery", "Under KSh 500"].map((label, i) => <a key={label} href={i === 0 ? "/search" : `/search?filter=${encodeURIComponent(label)}`} className={`rounded-full border px-4 py-2 text-[10px] font-bold transition ${i === 0 ? "border-[#174b3a] bg-[#174b3a] text-white" : "border-[#e1e7df] bg-white text-[#718075] hover:border-[#b8cbb9] hover:text-[#174b3a]"}`}>{label}</a>)}
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-2 sm:gap-5 lg:grid-cols-4">
            {sampleListings.map((item) => <ProductCard key={item.title} item={item} />)}
          </div>
          <p className="mt-4 text-center text-[10px] text-[#9aa49c]">Illustrative preview cards — live listings will appear when marketplace inventory is connected.</p>
        </div>
      </section>

      <section id="how-it-works" className="container-shell py-16 sm:py-20">
        <div className="mx-auto max-w-[590px] text-center"><span className="eyebrow">Simple by design</span><h2 className="mt-2 text-[28px] font-extrabold tracking-[-1.2px] text-[#172b4d] sm:text-[36px]">One marketplace. More ways to make it count.</h2><p className="mt-3 text-[13px] leading-6 text-[#829087]">Whether you’re looking for a bargain or clearing space at home, getting started should feel effortless.</p></div>
        <div className="mt-10 grid gap-4 md:grid-cols-3">
          {[
            { n: "01", icon: Search, title: "Find what you need", body: "Search by item, subject, level or location. Discover useful essentials without the endless hunt." },
            { n: "02", icon: Users, title: "Connect with people", body: "Talk through the details, make an offer, or arrange an exchange that works for both sides." },
            { n: "03", icon: Truck, title: "Make the handover", body: "Agree on payment and collection directly. Confirm the handover and keep the value moving." },
          ].map(({ n, icon: Icon, title, body }) => <div key={n} className="relative rounded-2xl border border-[#e8ede7] p-6 sm:p-7"><span className="absolute right-6 top-6 text-[11px] font-extrabold tracking-widest text-[#d2dcd2]">{n}</span><span className="grid h-11 w-11 place-items-center rounded-[14px] bg-[#edf4ed] text-[#286348]"><Icon size={20} /></span><h3 className="mt-6 text-[16px] font-bold text-[#273b50]">{title}</h3><p className="mt-2 text-[12px] leading-6 text-[#819087]">{body}</p></div>)}
        </div>
      </section>

      <section className="container-shell pb-16 sm:pb-20">
        <div className="relative overflow-hidden rounded-[26px] bg-[#174b3a] px-6 py-10 sm:px-12 sm:py-14">
          <div className="absolute -right-10 -top-24 h-72 w-72 rounded-full border border-white/10" /><div className="absolute -right-2 -top-16 h-56 w-56 rounded-full border border-white/10" />
          <div className="relative flex flex-col items-start justify-between gap-7 md:flex-row md:items-center">
            <div className="max-w-[540px]"><span className="text-[10px] font-bold uppercase tracking-[.16em] text-[#f5bd76]">Have something to pass on?</span><h2 className="mt-3 text-[30px] font-extrabold leading-tight tracking-[-1px] text-white sm:text-[39px]">Someone else could make great use of it.</h2><p className="mt-3 text-[13px] leading-6 text-white/70">List school essentials, find a new home for them, and help another learner get what they need.</p></div>
            <a href="/sell" className="inline-flex h-12 shrink-0 items-center gap-3 rounded-xl bg-[#f4a340] px-6 text-[12px] font-extrabold text-[#352718] transition hover:-translate-y-0.5 hover:bg-[#ffb65c]">List an item <ArrowUpRight size={17} /></a>
          </div>
        </div>
      </section>

      <footer className="border-t border-[#e9ede9] bg-[#fbfcfa]">
        <div className="container-shell grid gap-10 py-10 sm:grid-cols-[1.4fr_1fr_1fr_1fr] sm:py-14">
          <div><Brand /><p className="mt-4 max-w-[230px] text-[11px] leading-5 text-[#859188]">The marketplace for learning essentials. Buy better, waste less, keep learning.</p><p className="mt-5 text-[10px] text-[#a1aaa3]">Made for the learning community in Kenya.</p></div>
          <div><strong className="text-[11px] text-[#34475a]">Explore</strong><div className="mt-4 grid gap-3 text-[11px] text-[#849087]"><a href="/search">Browse items</a><a href="/categories">Categories</a><a href="/sell">Sell an item</a></div></div>
          <div><strong className="text-[11px] text-[#34475a]">Community</strong><div className="mt-4 grid gap-3 text-[11px] text-[#849087]"><a href="#how-it-works">How it works</a><a href="/safety">Safety centre</a><a href="/help">Help & support</a></div></div>
          <div><strong className="text-[11px] text-[#34475a]">Your account</strong><div className="mt-4 grid gap-3 text-[11px] text-[#849087]"><a href="/login">Log in</a><a href="/register">Create account</a><a href="/account">My EduSoko</a></div></div>
        </div>
        <div className="border-t border-[#e9ede9]"><div className="container-shell flex flex-col gap-2 py-5 text-[10px] text-[#9aa49c] sm:flex-row sm:items-center sm:justify-between"><span>© {new Date().getFullYear()} EduSoko. All rights reserved.</span><span className="flex items-center gap-1">A little more value in every school year <Heart size={11} className="text-[#d28d46]" /></span></div></div>
      </footer>
    </main>
  );
}

function RefreshCwIcon({ size = 18 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 7v5h-5M4 17v-5h5" /><path d="M5.6 9A7 7 0 0 1 18 6l2 6M4 12l2 6a7 7 0 0 0 12.4-3" /></svg>;
}
