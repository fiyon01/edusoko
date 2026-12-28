import type { MetadataRoute } from "next";
import { createClient } from "@/lib/supabase/server";

const SITE_URL = "https://edusoko.vercel.app";
const PAGE_SIZE = 1000;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const entries: MetadataRoute.Sitemap = [
    { url: SITE_URL, changeFrequency: "daily", priority: 1 },
    { url: SITE_URL + "/search", changeFrequency: "hourly", priority: 0.9 },
    { url: SITE_URL + "/safety", changeFrequency: "monthly", priority: 0.5 },
    { url: SITE_URL + "/help", changeFrequency: "monthly", priority: 0.4 },
  ];

  const supabase = await createClient();
  if (!supabase) return entries;

  for (let offset = 0; offset < 50000; offset += PAGE_SIZE) {
    const { data } = await supabase.from("listings").select("id,created_at")
      .eq("status", "active").order("created_at", { ascending: false })
      .range(offset, offset + PAGE_SIZE - 1);
    const rows = data || [];
    for (const item of rows) {
      entries.push({
        url: SITE_URL + "/listings/" + item.id,
        lastModified: item.created_at ? new Date(item.created_at) : undefined,
        changeFrequency: "weekly",
        priority: 0.7,
      });
    }
    if (rows.length < PAGE_SIZE) break;
  }

  for (let offset = 0; offset < 10000; offset += PAGE_SIZE) {
    const { data } = await supabase.from("seller_profiles").select("public_slug,store_enabled")
      .eq("status", "approved").not("public_slug", "is", null)
      .range(offset, offset + PAGE_SIZE - 1);
    const rows = data || [];
    for (const seller of rows) {
      if (!seller.public_slug) continue;
      entries.push({
        url: SITE_URL + (seller.store_enabled ? "/store/" : "/seller/") + seller.public_slug,
        changeFrequency: "weekly",
        priority: 0.6,
      });
    }
    if (rows.length < PAGE_SIZE) break;
  }

  return entries;
}
