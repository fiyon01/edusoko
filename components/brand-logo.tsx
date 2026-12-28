import Link from "next/link";

export default function BrandLogo({className=""}:{className?:string}){
 return <Link href="/" aria-label="EduSoko home" className={`edusoko-brand ${className}`}>
  <span className="edusoko-brand-symbol"><svg aria-hidden="true" width="27" height="27" viewBox="0 0 32 32" fill="none"><path d="M5 7h3l3.2 16.2h15.5l3-12H10" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/><path d="M13 13.5h5v8h-5zM19.5 12h5v9.5h-5z" fill="#f4a340" stroke="white" strokeWidth="1.2" strokeLinejoin="round"/><circle cx="14" cy="27" r="1.8" fill="white"/><circle cx="25" cy="27" r="1.8" fill="white"/></svg></span>
  <span className="edusoko-brand-word">edu<span>soko</span><i>.</i></span>
 </Link>;
}