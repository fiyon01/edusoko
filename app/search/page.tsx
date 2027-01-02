import Link from 'next/link';
import TrackedListingLink from '@/components/tracked-listing-link';
import type { Metadata } from 'next';
import { SlidersHorizontal, ArrowLeft, ArrowRight, Package, MapPin } from 'lucide-react';
import BrandLogo from '@/components/brand-logo';
import MarketplaceSearch from '@/components/marketplace-search';
import PopularSearches from '@/components/popular-searches';\nimport MarketplaceSearchTermTracker from '@/components/marketplace-search-term-tracker';
import { createClient } from '@/lib/supabase/server';
import { marketplaceSearchFilter } from '@/lib/marketplace-search';

type SearchParams = { q?: string; category?: string; type?: string; sort?: string; page?: string };
const categories = [
  ['all','All categories'],['textbooks','Textbooks & revision'],['calculators','Calculators'],['uniforms','Uniforms & shoes'],
  ['bags','Bags & accessories'],['maths_science','Maths & science'],['stationery','Stationery'],
  ['technology','Learning technology'],['school_equipment','School equipment'],['school_storage','Metallic boxes & storage'],['other','Other'],
] as const;
const types = [['all','All listing types'],['sale','For sale'],['exchange','Exchange'],['giveaway','Giveaways']] as const;
const label = (value:string) => value.replaceAll('_',' ').replace(/\b\w/g, c => c.toUpperCase());
const cleanTerm = (value:string) => value.replace(/[,%()*\\]/g,' ').replace(/[\u0000-\u001f]/g,' ').replace(/\s+/g,' ').trim().slice(0,80);

export async function generateMetadata({ searchParams }: { searchParams: Promise<SearchParams> }): Promise<Metadata> {
  const params = await searchParams;
  const hasFilters = Boolean(params.q || params.category || params.type || params.sort || params.page);
  const title = params.q ? "Search results for " + params.q.slice(0, 60) : "Browse school essentials";
  return {
    title,
    description: "Search textbooks, calculators, uniforms, bags, stationery and other learning essentials on EduSoko, Kenya's school marketplace.",
    alternates: { canonical: "/search" },
    robots: hasFilters ? { index: false, follow: true } : { index: true, follow: true },
    openGraph: { title: title + " | EduSoko", description: "Find school essentials listed by families, learners and education suppliers across Kenya.", url: "/search" },
  };
}

export default async function SearchPage({searchParams}:{searchParams:Promise<SearchParams>}) {
  const params = await searchParams;
  const q = typeof params.q === 'string' ? params.q.trim().slice(0,80) : '';
  const category = categories.some(([value]) => value === params.category) ? params.category! : 'all';
  const type = types.some(([value]) => value === params.type) ? params.type! : 'all';
  const sort = ['newest','price_low','price_high'].includes(params.sort || '') ? params.sort! : 'newest';
  const page = Math.max(1,Math.min(100,Number.parseInt(params.page || '1',10) || 1));
  const pageSize = 24;
  const supabase = await createClient();
  let items: Array<{id:string;title:string;description:string|null;category:string;condition:string;listing_type:string;price_kes:number|null;brand:string|null;item_variant:string|null;item_location:string;image_urls:string[]|null;created_at:string}> = [];
  let total = 0;
  let loadError = false;
  if (supabase) {
    let query = supabase.from('listings').select('id,title,description,category,condition,listing_type,price_kes,brand,item_variant,item_location,image_urls,created_at', {count:'exact'}).eq('status','active');
    if (category !== 'all') query = query.eq('category',category);
    if (type !== 'all') query = query.eq('listing_type',type);
    const term = cleanTerm(q);
    const searchFilter = marketplaceSearchFilter(term);
    if (searchFilter) query = query.or(searchFilter);
    if (sort === 'price_low') query = query.order('price_kes',{ascending:true,nullsFirst:false});
    else if (sort === 'price_high') query = query.order('price_kes',{ascending:false,nullsFirst:false});
    else query = query.order('created_at',{ascending:false});
    const {data,error,count} = await query.range((page-1)*pageSize,page*pageSize-1);
    if (error) loadError = true;
    else { items = data || []; total = count || 0; }
  } else loadError = true;
  const pages = Math.max(1,Math.ceil(total/pageSize));
  function href(nextPage:number) {
    const next = new URLSearchParams();
    if(q) next.set('q',q);
    if(category!=='all') next.set('category',category);
    if(type!=='all') next.set('type',type);
    if(sort!=='newest') next.set('sort',sort);
    if(nextPage>1) next.set('page',String(nextPage));
    return '/search'+(next.size?'?'+next.toString():'');
  }
  return <main className='market-search-page'>\n    {q.length>=2&&<MarketplaceSearchTermTracker term={q}/>}
    <header className='market-search-header'><Link href='/' aria-label='EduSoko home'><BrandLogo/></Link><nav><Link href='/'>Home</Link><Link href='#browse-categories'>Categories</Link><Link href='/sell'>Sell an item</Link><Link className='market-search-login' href='/login'>Log in</Link></nav></header>
    <section className='market-search-hero'><div className='market-search-wrap'><span className='market-search-kicker'>THE EDU SOKO MARKETPLACE</span><h1>Find what your learner needs.</h1><p>Search across school essentials listed by families, learners and education suppliers.</p>
      <MarketplaceSearch className="market-search-form" defaultValue={q} placeholder="Try “KCSE revision”, “calculator” or “uniform”…" buttonLabel="Search"/>
      <PopularSearches query={q} className='market-search-suggestions'/>
    </div></section>
    <div className='market-search-wrap market-search-content'>
      <aside id='browse-categories' className='market-search-sidebar'><div className='market-search-side-title'><SlidersHorizontal size={16}/> Browse categories</div>{categories.map(([value,name])=><Link key={value} className={category===value?'active':''} href={value==='all'?href(1):'/search?'+new URLSearchParams({...((q)?{q}:{}),category:value}).toString()}>{name}</Link>)}</aside>
      <section className='market-search-results'>
        <div className='market-search-results-head'><div><span className='market-search-kicker'>OPEN MARKETPLACE</span><h2>{q?'Results for “'+q+'”':category==='all'?'Explore available items':label(category)}</h2><p>{loadError?'We could not reach the marketplace right now.':total.toLocaleString('en-KE')+' available '+(total===1?'item':'items')+' · Browse freely, no account needed.'}</p></div><form action='/search' className='market-search-controls'><input type='hidden' name='q' value={q}/><input type='hidden' name='category' value={category}/><label><span>Listing type</span><select name='type' defaultValue={type}>{types.map(([v,n])=><option key={v} value={v}>{n}</option>)}</select></label><label><span>Sort by</span><select name='sort' defaultValue={sort}><option value='newest'>Recently added</option><option value='price_low'>Price: low to high</option><option value='price_high'>Price: high to low</option></select></label><button type='submit'>Apply</button></form></div>
        {loadError?<div className='market-search-empty'><Package size={30}/><h3>Marketplace temporarily unavailable</h3><p>Please refresh and try again. Browsing does not require an account.</p></div>:!items.length?<div className='market-search-empty'><Package size={30}/><h3>No items found</h3><p>Try a broader search, choose another category or clear your filters.</p><Link href='/search'>Browse all available items <ArrowRight size={15}/></Link></div>:<>
          <div className='market-search-grid'>{items.map(item=><TrackedListingLink href={'/listings/'+item.id+'?from=search'} listingId={item.id} className='market-product-card' key={item.id}><div className='market-product-image'>{item.image_urls?.[0]?<img src={item.image_urls[0]} alt={item.title} loading='lazy'/>:<Package size={28}/>}<span className={'market-product-type type-'+item.listing_type}>{item.listing_type==='sale'?'For sale':item.listing_type==='exchange'?'Exchange':'Giveaway'}</span></div><div className='market-product-copy'><small>{label(item.category)}{item.item_variant?' · '+label(item.item_variant):''}</small><h3>{item.title}</h3><span className='market-product-condition'>{label(item.condition)}{item.brand?' · '+item.brand:''}</span><strong>{item.listing_type==='sale'?'KSh '+Number(item.price_kes).toLocaleString('en-KE'):item.listing_type==='exchange'?'Open to exchange':'Free'}</strong><span className='market-product-location'><MapPin size={12}/>{item.item_location}</span></div></TrackedListingLink>)}</div>
          <div className='market-search-pagination'><span>Page {page} of {pages}</span><div>{page>1&&<Link href={href(page-1)}><ArrowLeft size={15}/> Previous</Link>}{page<pages&&<Link href={href(page+1)}>Next <ArrowRight size={15}/></Link>}</div></div>
        </>}
      </section>
    </div>
    <footer className='market-search-footer'><span>EduSoko · The marketplace for learning essentials</span><span>Buy · Sell · Exchange · Give</span></footer>
  </main>;
}
