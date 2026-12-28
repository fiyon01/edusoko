"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Search, Store, UserRound, Users } from "lucide-react";

export type AdminSeller = {
  user_id: string;
  display_name: string;
  account_name: string;
  seller_type: string;
  public_location: string;
  status: string;
  created_at: string;
  store_enabled: boolean;
  store_name: string;
  public_slug: string;
};

const statusLabels: Record<string, string> = {
  draft: "Setup started",
  pending_review: "Pending review",
  approved: "Approved",
  suspended: "Suspended",
};

export default function AdminSellerDirectory({ initialSellers }: { initialSellers: AdminSeller[] }) {
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState("all");
  const [status, setStatus] = useState("all");

  const stores = initialSellers.filter((seller) => seller.store_enabled).length;
  const approved = initialSellers.filter((seller) => seller.status === "approved").length;
  const filtered = useMemo(() => initialSellers.filter((seller) => {
    const matchesScope = scope === "all" || (scope === "stores" ? seller.store_enabled : !seller.store_enabled);
    const matchesStatus = status === "all" || seller.status === status;
    const haystack = [seller.display_name, seller.account_name, seller.store_name, seller.public_location, seller.user_id].join(" ").toLowerCase();
    return matchesScope && matchesStatus && (!query.trim() || haystack.includes(query.trim().toLowerCase()));
  }), [initialSellers, query, scope, status]);

  return <section className="admin-seller-directory">
    <div className="admin-seller-stats">
      <article><span><Users size={15}/> Seller profiles</span><b>{initialSellers.length.toLocaleString("en-KE")}</b><small>All setup stages</small></article>
      <article><span><Store size={15}/> Store owners</span><b>{stores.toLocaleString("en-KE")}</b><small>Storefront enabled</small></article>
      <article><span><UserRound size={15}/> Approved sellers</span><b>{approved.toLocaleString("en-KE")}</b><small>Approved seller profiles</small></article>
    </div>
    <div className="admin-seller-controls">
      <label className="admin-seller-search"><Search size={16}/><span className="sr-only">Search sellers</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search seller, store or location"/></label>
      <div className="admin-seller-filter-row">
        <div className="admin-seller-scope" role="group" aria-label="Seller type">
          <button className={scope === "all" ? "active" : ""} onClick={() => setScope("all")}>All sellers</button>
          <button className={scope === "stores" ? "active" : ""} onClick={() => setScope("stores")}>Store owners</button>
          <button className={scope === "individuals" ? "active" : ""} onClick={() => setScope("individuals")}>Individual sellers</button>
        </div>
        <label className="admin-seller-status-filter"><span className="sr-only">Profile status</span><select value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="all">All profile statuses</option><option value="draft">Setup started</option><option value="pending_review">Pending review</option><option value="approved">Approved</option><option value="suspended">Suspended</option>
        </select></label>
      </div>
    </div>
    <div className="admin-seller-results-heading"><b>{filtered.length.toLocaleString("en-KE")} {filtered.length === 1 ? "seller" : "sellers"}</b><span>Sorted by newest registration</span></div>
    {filtered.length === 0 ? <div className="admin-seller-empty"><Users size={28}/><b>No sellers match this search</b><span>Try another name, location or filter.</span></div> :
      <div className="admin-seller-list">{filtered.map((seller) => <article className="admin-seller-row" key={seller.user_id}>
        <div className="admin-seller-avatar">{seller.store_enabled ? <Store size={19}/> : <UserRound size={19}/>}</div>
        <div className="admin-seller-main">
          <div className="admin-seller-name-line"><h2>{seller.store_enabled && seller.store_name ? seller.store_name : seller.display_name}</h2><span className={"admin-seller-status is-" + seller.status}>{statusLabels[seller.status] || seller.status.replaceAll("_", " ")}</span></div>
          <p>{seller.display_name} <span>·</span> {seller.public_location || "Location not added"}</p>
          <div className="admin-seller-meta"><span>{seller.seller_type === "business" ? "Business seller" : "Individual seller"}</span><span>{seller.store_enabled ? "Store enabled" : "No store"}</span><span>Joined {new Date(seller.created_at).toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric" })}</span></div>
        </div>
        <div className="admin-seller-row-actions">
          {seller.store_enabled && seller.public_slug && seller.status === "approved" ? <Link href={"/store/" + seller.public_slug} target="_blank">View store <ArrowUpRight size={14}/></Link> : <span>{seller.store_enabled ? "Store not public" : "Seller profile"}</span>}
        </div>
      </article>)}</div>}
    <p className="admin-seller-footnote">This directory includes every record in seller setup, including draft and pending profiles. Store status and seller approval are displayed separately.</p>
  </section>;
}
