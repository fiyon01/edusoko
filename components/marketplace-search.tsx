"use client";

import Link from "next/link";
import TrackedListingLink from "@/components/tracked-listing-link";
import TrackedListingLink from "@/components/tracked-listing-link";
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, LoaderCircle, Package, Search, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { marketplaceSearchFilter } from "@/lib/marketplace-search";

type Suggestion = {
  id: string;
  title: string;
  category: string;
  listing_type: string;
  price_kes: number | null;
  image_urls: string[] | null;
  item_location: string | null;
  brand: string | null;
  item_variant: string | null;
};

type Props = {
  className?: string;
  placeholder?: string;
  defaultValue?: string;
  buttonLabel?: string;
};

const clean = (value: string) => value.replace(/[,%()*\\]/g, " ").replace(/[\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
const pretty = (value: string) => value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
const price = (item: Suggestion) => item.listing_type === "sale" ? "KSh " + Number(item.price_kes || 0).toLocaleString("en-KE") : item.listing_type === "exchange" ? "Open to exchange" : "Free";

export default function MarketplaceSearch({ className = "hero-search", placeholder = "What does your learner need?", defaultValue = "", buttonLabel = "Find items" }: Props) {
  const router = useRouter();
  const root = useRef<HTMLFormElement>(null);
  const [value, setValue] = useState(defaultValue);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [focused, setFocused] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const term = clean(value);
  const showPanel = focused && term.length >= 2;
  const floating = focused || value.length > 0;

  useEffect(() => {
    if (term.length < 2) {
      setSuggestions([]);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    const timer = window.setTimeout(async () => {
      const supabase = createClient();
      if (!supabase) {
        if (!cancelled) { setSuggestions([]); setLoading(false); }
        return;
      }
      const searchFilter = marketplaceSearchFilter(term);
      const { data, error } = await supabase
        .from("listings")
        .select("id,title,category,listing_type,price_kes,image_urls,item_location,brand,item_variant")
        .eq("status", "active")
        .or(searchFilter || "title.ilike.%" + term + "%")
        .order("created_at", { ascending: false })
        .limit(6);
      if (cancelled) return;
      setSuggestions(error ? [] : (data || []) as Suggestion[]);
      setLoading(false);
      setActiveIndex(-1);
    }, 220);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [term]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (activeIndex >= 0 && suggestions[activeIndex]) {
      const supabase = createClient();
      if (supabase) void supabase.rpc("record_listing_interaction", { p_listing_id: suggestions[activeIndex].id, p_event_type: "click" });
      router.push("/listings/" + suggestions[activeIndex].id);
      return;
    }
    const supabase = createClient();
    if (supabase && term.length >= 2) void supabase.rpc("record_marketplace_search", { p_term: term });
    router.push("/search" + (term ? "?q=" + encodeURIComponent(term) : ""));
  }

  function keyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown" && suggestions.length) {
      event.preventDefault();
      setActiveIndex((index) => (index + 1) % suggestions.length);
    } else if (event.key === "ArrowUp" && suggestions.length) {
      event.preventDefault();
      setActiveIndex((index) => index <= 0 ? suggestions.length - 1 : index - 1);
    } else if (event.key === "Escape") {
      setFocused(false);
      setActiveIndex(-1);
    }
  }

  return (
    <form ref={root} action="/search" method="get" className={"marketplace-autocomplete " + className} role="search" onSubmit={submit} onBlur={(event) => { if (!root.current?.contains(event.relatedTarget as Node)) setFocused(false); }}>
      <span className="marketplace-search-icon"><Search size={19} aria-hidden="true" /></span>
      <span className={"marketplace-search-field"+(floating?" is-floating":"")}>
        <input
          name="q"
          type="text"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          onFocus={() => setFocused(true)}
          onKeyDown={keyDown}
          placeholder=" "
          aria-label={placeholder}
          aria-autocomplete="list"
          aria-expanded={showPanel}
          aria-controls="marketplace-search-suggestions"
          aria-activedescendant={activeIndex >= 0 ? "marketplace-search-option-" + activeIndex : undefined}
          autoComplete="off"
        />
        <label>{placeholder}</label>
        {value&&<button type="button" className="marketplace-search-clear" aria-label="Clear search" onClick={()=>{setValue("");setSuggestions([]);root.current?.querySelector("input")?.focus();}}><X size={15}/></button>}
      </span>
      <button type="submit" aria-label="Search listings">Search <ArrowRight size={16} /></button>
      {showPanel && (
        <div className="marketplace-search-dropdown" id="marketplace-search-suggestions" role="listbox" aria-label="Matching products">
          {loading ? <div className="marketplace-search-state"><LoaderCircle size={16} className="marketplace-search-spinner" /> Finding matching items…</div> : suggestions.length ? (
            <>
              <div className="marketplace-search-dropdown-label">MATCHING LISTINGS</div>
              {suggestions.map((item, index) => (
                <TrackedListingLink
                  key={item.id} listingId={item.id}
                  href={"/listings/" + item.id}
                  role="option"
                  id={"marketplace-search-option-" + index}
                  aria-selected={activeIndex === index}
                  className={"marketplace-search-suggestion" + (activeIndex === index ? " is-active" : "")}
                  onMouseEnter={() => setActiveIndex(index)}
                >
                  <span className="marketplace-search-thumb">{item.image_urls?.[0] ? <img src={item.image_urls[0]} alt="" /> : <Package size={19} />}</span>
                  <span className="marketplace-search-suggestion-copy"><b>{item.title}</b><small>{pretty(item.category)}{item.item_variant ? " · " + pretty(item.item_variant) : ""}{item.brand ? " · " + item.brand : ""}</small></span>
                  <strong>{price(item)}</strong>
                </TrackedListingLink>
              ))}
              <Link className="marketplace-search-see-all" href={"/search?q=" + encodeURIComponent(term)}>See all results for “{term}” <ArrowRight size={15} /></Link>
            </>
          ) : (
            <div className="marketplace-search-state"><span>No exact matches yet.</span><Link href={"/search?q=" + encodeURIComponent(term)}>Search all listings for “{term}” <ArrowRight size={14} /></Link></div>
          )}
        </div>
      )}
    </form>
  );
}
