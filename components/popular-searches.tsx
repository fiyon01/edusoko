"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type PopularTerm = { search_term: string; search_count: number };

export default function PopularSearches({ query = "", className = "popular-searches" }: { query?: string; className?: string }) {
  const [terms, setTerms] = useState<PopularTerm[]>([]);

  useEffect(() => {
    let cancelled = false;
    const supabase = createClient();

    if (!supabase) {
      setTerms([]);
      return;
    }

    async function load(client: NonNullable<typeof supabase>) {
      const normalised = query.trim().toLowerCase().replace(/\s+/g, " ").slice(0, 60);

      if (normalised.length >= 2 && typeof window !== "undefined") {
        const key = "edusoko-search-seen:" + normalised;
        let alreadyCounted = false;

        try {
          alreadyCounted = window.sessionStorage.getItem(key) === "1";
          if (!alreadyCounted) window.sessionStorage.setItem(key, "1");
        } catch {
          // Search tracking is optional; continue loading popular terms.
        }

        if (!alreadyCounted) {
          try {
            await client.rpc("record_marketplace_search", { p_term: normalised });
          } catch {
            // A failed analytics request must not break marketplace search UI.
          }
        }
      }

      const { data, error } = await client.rpc("get_popular_marketplace_searches");

      if (!cancelled && !error && Array.isArray(data)) {
        setTerms(data as PopularTerm[]);
      }
    }

    void load(supabase);

    return () => {
      cancelled = true;
    };
  }, [query]);

  if (!terms.length) return null;

  return (
    <div className={className} aria-label="Popular searches based on recent marketplace activity">
      <span>Popular searches</span>
      {terms.map((item) => (
        <Link href={"/search?q=" + encodeURIComponent(item.search_term)} key={item.search_term}>
          {item.search_term}
        </Link>
      ))}
    </div>
  );
}
