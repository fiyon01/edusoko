"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef } from "react";
import { ArrowRight, MapPin, Package } from "lucide-react";

type Product = {
  id: string;
  title: string;
  category: string;
  condition: string;
  listing_type: string;
  price_kes: number | null;
  item_location: string;
  image_urls: string[] | null;
  item_variant?: string | null;
  description?: string | null;
  created_at?: string;
  seller_id?: string;
};

const label = (value: string) =>
  value.replaceAll("_", " ").replace(/\b\w/g, (character) => character.toUpperCase());

function ProductCard({ item }: { item: Product }) {
  return (
    <Link href={"/listings/" + item.id} className="featured-product-card">
      <div className="featured-product-image">
        {item.image_urls?.[0] ? (
          <img src={item.image_urls[0]} alt={item.title} loading="lazy" />
        ) : (
          <Package size={28} aria-hidden="true" />
        )}
        <span>
          {item.listing_type === "sale"
            ? "For sale"
            : item.listing_type === "exchange"
              ? "Exchange"
              : "Giveaway"}
        </span>
      </div>
      <div className="featured-product-copy">
        <small>
          {label(item.category)}
          {item.item_variant ? " · " + label(item.item_variant) : ""}
        </small>
        <b>{item.title}</b>
        <strong>
          {item.listing_type === "sale"
            ? "KSh " + Number(item.price_kes).toLocaleString("en-KE")
            : item.listing_type === "exchange"
              ? "Open to exchange"
              : "Free"}
        </strong>
        <span><MapPin size={12} aria-hidden="true" />{item.item_location}</span>
      </div>
    </Link>
  );
}

export default function FeaturedProductsCarousel({ products }: { products: Product[] }) {
  const track = useRef<HTMLDivElement>(null);
  const uniqueProducts = useMemo(
    () => products.filter((item, index, all) => all.findIndex((candidate) => candidate.id === item.id) === index),
    [products],
  );

  useEffect(() => {
    const node = track.current;
    if (!node || uniqueProducts.length < 2) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let frame = 0;
    let previousTime = 0;
    let direction = 1;
    let paused = false;
    const pixelsPerSecond = 34;
    let inView = true;
    const visibility = new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; });
    visibility.observe(node);

    const animate = (time: number) => {
      if (previousTime && !paused && inView && document.visibilityState === "visible") {
        const elapsed = Math.min(time - previousTime, 40);
        const maxScroll = node.scrollWidth - node.clientWidth;

        if (maxScroll > 0) {
          node.scrollLeft += direction * (pixelsPerSecond * elapsed) / 1000;

          if (node.scrollLeft >= maxScroll) {
            node.scrollLeft = maxScroll;
            direction = -1;
          } else if (node.scrollLeft <= 0) {
            node.scrollLeft = 0;
            direction = 1;
          }
        }
      }

      previousTime = time;
      frame = window.requestAnimationFrame(animate);
    };

    const pause = () => { paused = true; };
    const resume = () => {
      paused = false;
      previousTime = 0;
    };

    frame = window.requestAnimationFrame(animate);
    node.addEventListener("mouseenter", pause);
    node.addEventListener("mouseleave", resume);
    node.addEventListener("focusin", pause);
    node.addEventListener("focusout", resume);
    node.addEventListener("touchstart", pause, { passive: true });
    node.addEventListener("touchend", resume, { passive: true });

    return () => {
      window.cancelAnimationFrame(frame);
      visibility.disconnect();
      node.removeEventListener("mouseenter", pause);
      node.removeEventListener("mouseleave", resume);
      node.removeEventListener("focusin", pause);
      node.removeEventListener("focusout", resume);
      node.removeEventListener("touchstart", pause);
      node.removeEventListener("touchend", resume);
    };
  }, [uniqueProducts.length]);

  if (!uniqueProducts.length) return null;

  return (
    <section className="featured-products-section" aria-labelledby="recent-listings-title">
      <div className="page-wrap">
        <div className="featured-products-heading">
          <div>
            <span className="section-kicker">AVAILABLE ON EDUSOKO</span>
            <h2 id="recent-listings-title">Recently listed school items</h2>
            <p>Browse items people are currently selling, exchanging or giving away.</p>
          </div>
          <Link href="/search">See all items <ArrowRight size={16} /></Link>
        </div>
        <div
          className="featured-products-viewport"
          ref={track}
          aria-label="Recently listed school items. The row moves slowly by itself. Hover, focus or touch to pause; you can also scroll horizontally."
          tabIndex={0}
          onWheel={(event) => { if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) { event.currentTarget.scrollLeft += event.deltaY; } }}
        >
          {uniqueProducts.map((item) => <ProductCard key={item.id} item={item} />)}
        </div>
      </div>
    </section>
  );
}
