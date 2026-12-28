import { Award, BadgeCheck, ShoppingBag, Store } from "lucide-react";

export type MemberBadge = {
 badge_key: string;
 badge_label: string;
 badge_description: string;
 completed_count: number;
};

const icons = {
 seller_activity: Store,
 buyer_activity: ShoppingBag,
 marketplace_all_rounder: Award,
} as const;

export default function MemberBadges({badges,title="Marketplace achievements"}:{badges:MemberBadge[];title?:string}) {
 if (!badges.length) return null;
 return <section className="my-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm" aria-label={title}>
  <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-800"><Award size={17} className="text-amber-600"/>{title}</div>
  <div className="flex flex-wrap gap-2">
   {badges.map((badge)=>{
    const Icon=icons[badge.badge_key as keyof typeof icons]||BadgeCheck;
    return <span key={badge.badge_key} title={badge.badge_description} className="inline-flex items-center gap-2 rounded-full border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-slate-800">
     <Icon size={15} className="text-amber-700"/>{badge.badge_label}<span className="rounded-full bg-white/80 px-2 py-0.5 text-[10px] font-bold text-slate-600">{badge.completed_count}</span>
    </span>;
   })}
  </div>
  <p className="mt-2 text-xs text-slate-500">Badges count completed sales and exchanges only. Both participants must confirm the handover.</p>
 </section>;
}
