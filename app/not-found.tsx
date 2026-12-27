import Link from "next/link";
import { ArrowLeft, BookOpen } from "lucide-react";

export default function NotFound() {
  return (
    <main className="grid min-h-screen place-items-center bg-[#f7f8f5] px-6 py-16">
      <div className="w-full max-w-md rounded-[28px] border border-[#e6ece5] bg-white p-8 text-center shadow-[0_18px_50px_rgba(25,55,36,.06)] sm:p-10">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-[#174b3a] text-white"><BookOpen size={25} /></span>
        <p className="mt-7 text-[10px] font-extrabold uppercase tracking-[.18em] text-[#4d795b]">A little detour</p>
        <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-[#172b4d]">We haven’t opened this page yet.</h1>
        <p className="mt-3 text-sm leading-6 text-[#78877d]">This part of EduSoko is still being built. Head back to the marketplace landing page while we get it ready.</p>
        <Link href="/" className="mt-7 inline-flex h-11 items-center gap-2 rounded-xl bg-[#174b3a] px-5 text-sm font-bold text-white transition hover:bg-[#10392d]"><ArrowLeft size={16} /> Back to EduSoko</Link>
      </div>
    </main>
  );
}
