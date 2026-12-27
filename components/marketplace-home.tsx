"use client";

import { useEffect, useState } from "react";
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Calculator,
  Check,
  ChevronDown,
  GraduationCap,
  Heart,
  Laptop,
  Menu,
  Package,
  Search,
  ShieldCheck,
  Shirt,
  ShoppingBag,
  Sparkles,
  Tag,
  Truck,
  X,
} from "lucide-react";
import { BrandMark } from "@/components/brand-mark";

const categories = [
  { name: "Books & learning", detail: "Textbooks, revision guides and more", icon: BookOpen, tone: "mint", count: "Books" },
  { name: "Uniforms", detail: "Everyday school wear and shoes", icon: Shirt, tone: "peach", count: "Uniforms" },
  { name: "Maths equipment", detail: "Calculators and geometry sets", icon: Calculator, tone: "lavender", count: "Maths" },
  { name: "Stationery", detail: "The little things that help you learn", icon: Package, tone: "butter", count: "Stationery" },
  { name: "Tech & devices", detail: "Laptops, tablets and accessories", icon: Laptop, tone: "blue", count: "Technology" },
  { name: "School essentials", detail: "Bags, boarding and sports gear", icon: GraduationCap, tone: "rose", count: "Essentials" },
];

const ways = [
  { number: "01", title: "Find what you need", copy: "Search by grade, subject, school item or location. Useful things are easier to find when they are organised for education." },
  { number: "02", title: "Connect with people", copy: "Ask questions, make an offer or suggest an exchange. Agree on the details directly with the other person." },
  { number: "03", title: "Make it happen", copy: "Pay the seller directly, arrange a safe handover and confirm when everything is complete." },
];

const highlights = [
  { icon: ShieldCheck, title: "People-first trust", copy: "Verification, clear seller profiles and practical safety tools help you make informed decisions." },
  { icon: RepeatIcon, title: "More than buying", copy: "Sell what you no longer need, exchange useful items or give something a second life." },
  { icon: Heart, title: "Less waste, more value", copy: "Keep useful school essentials in circulation and make learning more affordable." },
];

function RepeatIcon({ className }: { className?: string }) {
  return <ArrowDownRight className={className} aria-hidden="true" />;
}

export default function MarketplaceHome() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [query, setQuery] = useState("");

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      window.addEventListener("load", () => {
        void navigator.serviceWorker.register("/sw.js").catch(() => {
          // The site remains fully usable if offline support cannot be registered.
        });
      });
    }
  }, []);

  function submitSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = query.trim();
    if (!value) return;
    window.location.href = `/search?q=${encodeURIComponent(value)}`;
  }

  return (
    <main>
      <div className="announcement">
        <span className="announcement__spark"><Sparkles size={13} /></span>
        A smarter way to pass school essentials forward.
        <a href="#how-it-works">See how it works <ArrowUpRight size={13} /></a>
      </div>

      <header className="site-header">
        <div className="container header-inner">
          <BrandMark />
          <nav className={`desktop-nav${menuOpen ? " desktop-nav--open" : ""}`} aria-label="Main navigation">
            <a href="#categories" onClick={() => setMenuOpen(false)}>Explore</a>
            <a href="#how-it-works" onClick={() => setMenuOpen(false)}>How it works</a>
            <a href="#why-edusoko" onClick={() => setMenuOpen(false)}>Why EduSoko</a>
          </nav>
          <div className="header-actions">
            <a className="login-link" href="/login">Log in</a>
            <a className="button button--navy button--small" href="/sell">
              <Tag size={15} /> Start selling
            </a>
          </div>
          <button
            className="mobile-menu-button"
            type="button"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </header>

      <section className="hero">
        <div className="container hero-grid">
          <div className="hero-copy">
            <div className="eyebrow"><span className="eyebrow-dot" /> THE SCHOOL ESSENTIALS MARKETPLACE</div>
            <h1>Good things<br />deserve a <em>second</em><br />school life.</h1>
            <p className="hero-description">
              Find the books, uniforms and school essentials you need.
              Buy, sell, exchange or pass them on — all in one place.
            </p>
            <form className="search-box" onSubmit={submitSearch} role="search">
              <Search size={20} aria-hidden="true" />
              <label className="sr-only" htmlFor="market-search">Search school essentials</label>
              <input
                id="market-search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Try “Grade 8 maths book”"
                autoComplete="off"
              />
              <button type="submit" aria-label="Search marketplace"><span>Search</span><ArrowRight size={17} /></button>
            </form>
            <div className="hero-search-hints">
              <span>Popular:</span>
              <a href="/search?q=textbooks">Textbooks</a>
              <a href="/search?q=school+uniform">School uniform</a>
              <a href="/search?q=calculators">Calculators</a>
            </div>
            <div className="hero-proof">
              <div className="proof-avatars" aria-hidden="true">
                <span> P </span><span> T </span><span> S </span>
              </div>
              <p><strong>For parents, learners & teachers</strong><br />A community built around learning.</p>
            </div>
          </div>

          <div className="hero-art" aria-label="Illustration of books and school essentials finding a new home">
            <div className="art-orbit art-orbit--one" />
            <div className="art-orbit art-orbit--two" />
            <div className="art-note art-note--top"><span className="note-icon note-icon--green"><Check size={15} /></span><span><strong>Still useful.</strong><small>Ready for a new owner</small></span></div>
            <div className="art-stack">
              <div className="book book--back"><span>LEARN</span><i /></div>
              <div className="book book--middle"><span>GROW</span><i /></div>
              <div className="book book--front"><span>YOUR NEXT CHAPTER</span><i /></div>
              <div className="art-calculator"><span /><span /><span /><span /><span /><span /></div>
              <div className="art-pencil" />
            </div>
            <div className="art-note art-note--bottom"><span className="note-icon note-icon--orange"><Heart size={15} /></span><span><strong>More value, less waste.</strong><small>Pass good things forward</small></span></div>
            <div className="art-stamp">EDU<br />SOKO<span>↗</span></div>
          </div>
        </div>
        <div className="hero-bottom container">
          <span>ONE MARKETPLACE</span><i /><span>MORE WAYS TO SAVE</span><i /><span>LESS GOING TO WASTE</span>
        </div>
      </section>

      <section className="category-section section-pad" id="categories">
        <div className="container">
          <div className="section-heading">
            <div>
              <div className="eyebrow">A PLACE FOR EVERY SCHOOL ESSENTIAL</div>
              <h2>Find your <em>next</em> useful thing.</h2>
              <p>From the first page to the final school bell, discover essentials for every learning journey.</p>
            </div>
            <a className="text-link" href="/categories">Explore all categories <ArrowUpRight size={17} /></a>
          </div>
          <div className="category-grid">
            {categories.map((category) => {
              const Icon = category.icon;
              return (
                <a className="category-card" href={`/categories/${category.count.toLowerCase().replaceAll(" ", "-")}`} key={category.name}>
                  <div className={`category-icon category-icon--${category.tone}`}><Icon size={24} strokeWidth={1.7} /></div>
                  <div className="category-card__copy"><h3>{category.name}</h3><p>{category.detail}</p></div>
                  <span className="category-arrow"><ArrowUpRight size={17} /></span>
                </a>
              );
            })}
          </div>
        </div>
      </section>

      <section className="value-section section-pad" id="why-edusoko">
        <div className="container value-layout">
          <div className="value-intro">
            <div className="eyebrow eyebrow--light">A BETTER KIND OF SCHOOL RUN</div>
            <h2>Good for your pocket.<br /><em>Good for the next learner.</em></h2>
            <p>School essentials should not have to be brand new to make a difference. EduSoko makes it easier to find value in what is already out there.</p>
            <a className="button button--light" href="#how-it-works">Discover the difference <ArrowUpRight size={16} /></a>
          </div>
          <div className="value-points">
            {highlights.map((item, index) => {
              const Icon = item.icon;
              return (
                <div className="value-point" key={item.title}>
                  <div className="value-point__icon"><Icon size={21} /></div>
                  <div><span>0{index + 1}</span><h3>{item.title}</h3><p>{item.copy}</p></div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section className="how-section section-pad" id="how-it-works">
        <div className="container">
          <div className="section-heading section-heading--center">
            <div className="eyebrow">SIMPLE FROM THE START</div>
            <h2>School essentials, <em>sorted.</em></h2>
            <p>No complicated process. Just useful things finding the people who need them.</p>
          </div>
          <div className="steps-grid">
            {ways.map((step) => (
              <article className="step-card" key={step.number}>
                <div className="step-card__top"><span>{step.number}</span><ArrowUpRight size={19} /></div>
                <h3>{step.title}</h3>
                <p>{step.copy}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="seller-cta">
        <div className="container seller-cta__inner">
          <div><span className="eyebrow eyebrow--light">MAKE ROOM FOR WHAT'S NEXT</span><h2>Someone else could use<br />what you no longer do.</h2><p>Give your school essentials another chapter. Listing starts simple.</p></div>
          <a className="button button--orange" href="/sell">List an item <ArrowUpRight size={17} /></a>
          <div className="cta-decoration" aria-hidden="true"><ShoppingBag size={86} strokeWidth={0.8} /></div>
        </div>
      </section>

      <footer className="site-footer">
        <div className="container footer-main">
          <div className="footer-brand"><BrandMark light /><p>A smarter place for school essentials to find their next home.</p></div>
          <div className="footer-column"><h3>Explore</h3><a href="#categories">Categories</a><a href="/search">Browse listings</a><a href="#how-it-works">How it works</a></div>
          <div className="footer-column"><h3>Community</h3><a href="/sell">Sell on EduSoko</a><a href="/safety">Safety centre</a><a href="/help">Help & support</a></div>
          <div className="footer-column"><h3>EduSoko</h3><a href="/about">Our story</a><a href="/privacy">Privacy</a><a href="/terms">Terms</a></div>
        </div>
        <div className="container footer-bottom"><span>© {new Date().getFullYear()} EduSoko. Made for the learning community.</span><span>Find more. Spend less. Pass it on.</span></div>
      </footer>
    </main>
  );
}
