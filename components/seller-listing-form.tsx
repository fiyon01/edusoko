"use client";
import { useMemo, useState, type ChangeEvent, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, ImagePlus, LoaderCircle, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import BrandLogo from "@/components/brand-logo";

type ListingType="sale"|"exchange"|"giveaway";
const categories=[["textbooks","Textbooks & revision"],["uniforms","Uniforms & shoes"],["bags","Bags & accessories"],["maths_science","Maths & science"],["calculators","Calculators"],["stationery","Stationery"],["technology","Learning technology"],["school_equipment","School equipment"],["school_storage","Metallic boxes & storage"],["other","Other school essentials"]] as const;
const conditions=[["new","New"],["like_new","Like new"],["good","Good"],["fair","Fair"]] as const;
const categoryVariants:Record<string,[string,string][]>={
 maths_science:[["geometry_set","Geometry set"],["lab_equipment","Laboratory equipment"],["science_kit","Science kit"],["other","Other maths & science"]],
 calculators:[["scientific","Scientific calculator"],["basic","Basic calculator"],["graphing","Graphing calculator"],["financial","Financial calculator"],["other","Other calculator"]],
 uniforms:[["school_uniform","School uniform"],["sportswear","Sportswear"],["school_shoes","School shoes"],["other","Other uniform item"]],
 bags:[["school_bag","School bag"],["backpack","Backpack"],["lunch_bag","Lunch bag"],["other","Other bag or accessory"]],
 stationery:[["writing","Pens & writing"],["books_paper","Exercise books & paper"],["art_craft","Art & craft supplies"],["other","Other stationery"]],
 technology:[["laptop","Laptop"],["tablet","Tablet"],["printer","Printer"],["accessory","Device accessory"],["other","Other learning technology"]],
 school_equipment:[["desk_furniture","Desk & furniture"],["sports_equipment","Sports equipment"],["teaching_aid","Teaching aid"],["other","Other school equipment"]],
 school_storage:[["metal_box","Metallic school box"],["school_trunk","School trunk"],["locker","Locker"],["storage_box","Storage box"],["shelf","Storage shelf"],["other","Other storage item"]],
};
type Photo={file:File;preview:string};
function createUploadId(){const bytes=new Uint8Array(16);if(globalThis.crypto?.getRandomValues){globalThis.crypto.getRandomValues(bytes);}else{for(let i=0;i<bytes.length;i++)bytes[i]=Math.floor(Math.random()*256);}bytes[6]=(bytes[6]&0x0f)|0x40;bytes[8]=(bytes[8]&0x3f)|0x80;const hex=Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("");return `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;}
async function compressImage(file:File):Promise<Blob>{
 const bitmap=await createImageBitmap(file);
 const scale=Math.min(1,1400/Math.max(bitmap.width,bitmap.height));
 const canvas=document.createElement("canvas");canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);
 const context=canvas.getContext("2d");if(!context)throw new Error("This browser cannot process the selected image.");
 context.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
 return await new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error("Could not compress this photo.")),"image/webp",0.78));
}
export default function SellerListingForm({sellerId,defaultLocation,defaultType="sale"}:{sellerId:string;defaultLocation:string;defaultType?:"sale"|"exchange"|"giveaway"}){
 const router=useRouter();
 const [title,setTitle]=useState("");const [description,setDescription]=useState("");const [category,setCategory]=useState("textbooks");const [condition,setCondition]=useState("good");const [type,setType]=useState<ListingType>(defaultType);const [price,setPrice]=useState("");const [negotiable,setNegotiable]=useState(true);const [curriculum,setCurriculum]=useState("");const [grade,setGrade]=useState("");const [subject,setSubject]=useState("");const [brand,setBrand]=useState("");const [itemVariant,setItemVariant]=useState("");const [location,setLocation]=useState(defaultLocation);const [photos,setPhotos]=useState<Photo[]>([]);
 const [loading,setLoading]=useState(false);const [error,setError]=useState("");
 const total=useMemo(()=>photos.reduce((sum,p)=>sum+p.file.size,0),[photos]);
 function addPhotos(event:ChangeEvent<HTMLInputElement>){const incoming=Array.from(event.target.files||[]);event.target.value="";setError("");const accepted=incoming.filter(f=>f.type.startsWith("image/")).slice(0,4-photos.length);if(incoming.some(f=>!f.type.startsWith("image/"))){setError("Choose image files only.");return;}if(photos.length+accepted.length>4){setError("You can add up to 4 photos.");return;}setPhotos(old=>[...old,...accepted.map(file=>({file,preview:URL.createObjectURL(file)}))]);}
 function removePhoto(index:number){setPhotos(old=>{const removed=old[index];URL.revokeObjectURL(removed.preview);return old.filter((_,i)=>i!==index);});}
 async function submit(event:FormEvent<HTMLFormElement>){event.preventDefault();setError("");if(title.trim().length<5){setError("Use at least 5 characters for the item title.");return;}if(location.trim().length<2){setError("Add the general area where the item is available.");return;}if(type==="sale"&&(!Number.isInteger(Number(price))||Number(price)<=0)){setError("Enter a valid price in Kenyan shillings.");return;}if(photos.length===0){setError("Add at least one clear photo so buyers can see the item.");return;}
 const supabase=createClient();if(!supabase){setError("Marketplace services are unavailable. Try again later.");return;}setLoading(true);const uploadedPaths:string[]=[];
 try{
  const urls:string[]=[];
  for(let i=0;i<photos.length;i++){const blob=await compressImage(photos[i].file);if(blob.size>4*1024*1024)throw new Error("One of your photos is still too large. Choose a smaller image.");const path=`${sellerId}/${createUploadId()}.webp`;const {error:uploadError}=await supabase.storage.from("listing-images").upload(path,blob,{contentType:"image/webp",upsert:false,cacheControl:"31536000"});if(uploadError)throw uploadError;uploadedPaths.push(path);const {data}=supabase.storage.from("listing-images").getPublicUrl(path);urls.push(data.publicUrl);}
  const {data,error:insertError}=await supabase.from("listings").insert({seller_id:sellerId,title:title.trim(),description:description.trim(),category,condition,listing_type:type,price_kes:type==="sale"?Number(price):null,negotiable:type==="sale"&&negotiable,curriculum:category==="textbooks"?(curriculum||null):null,grade_level:category==="textbooks"?(grade.trim()||null):null,subject:category==="textbooks"?(subject.trim()||null):null,brand:brand.trim()||null,item_variant:itemVariant||null,item_location:location.trim(),image_urls:urls,status:"active"}).select("id").single();
  if(insertError)throw insertError;
  router.push(`/sell/listings?created=${data.id}`);router.refresh();
 }catch(e){if(uploadedPaths.length){await supabase.storage.from("listing-images").remove(uploadedPaths);}setError(e instanceof Error?e.message:"We couldn't publish your product. Please try again.");setLoading(false);}
 }
 return <main className="listing-editor-page">
  <header className="listing-editor-header"><BrandLogo/><Link href="/sell/listings" className="seller-back-link"><ArrowLeft size={16}/> My products</Link></header>
  <div className="listing-editor-wrap"><div className="listing-editor-heading"><span className="seller-step-label">SELL ON EDUSOKO</span><h1>Add a product.</h1><p>A clear photo and a few details help the right learner find it.</p></div>
   <form className="listing-editor-card" onSubmit={submit}>
    <section className="listing-editor-section"><div className="listing-section-title"><span>01</span><div><h2>Show your item</h2><p>Upload up to 4 clear photos. We automatically reduce image size to save data.</p></div></div>
     <div className="listing-photo-grid">{photos.map((photo,i)=><div className="listing-photo" key={photo.preview}><img src={photo.preview} alt={`Selected item photo ${i+1}`}/><button type="button" onClick={()=>removePhoto(i)} aria-label="Remove photo"><X size={15}/></button></div>)}{photos.length<4&&<label className="listing-photo-add"><ImagePlus size={22}/><b>Add photo</b><small>JPG, PNG or WebP</small><input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={addPhotos}/></label>}</div>
     <small className="listing-photo-meta">{photos.length}/4 photos selected · Original size {Math.round(total/1024)} KB · compressed before upload</small>
    </section>
    <section className="listing-editor-section"><div className="listing-section-title"><span>02</span><div><h2>Item details</h2><p>Be specific so buyers know exactly what you are offering.</p></div></div>
     <label className="listing-field listing-field-wide">Item title<input value={title} onChange={e=>setTitle(e.target.value)} maxLength={100} required placeholder="e.g. Mathematics Form 2 student book"/></label>
     <div className="listing-fields-two"><label className="listing-field">Category<select value={category} onChange={e=>{setCategory(e.target.value);setItemVariant("");setCurriculum("");setGrade("");setSubject("");setBrand("");}}>{categories.map(([v,l])=><option value={v} key={v}>{l}</option>)}</select></label><label className="listing-field">Condition<select value={condition} onChange={e=>setCondition(e.target.value)}>{conditions.map(([v,l])=><option value={v} key={v}>{l}</option>)}</select></label></div>
     <label className="listing-field listing-field-wide">Description <span>Optional</span><textarea value={description} onChange={e=>setDescription(e.target.value)} rows={4} maxLength={1500} placeholder="Mention edition, size, included accessories, defects or anything a buyer should know."/></label>
     {categoryVariants[category]&&<label className="listing-field listing-field-wide">Item type<select value={itemVariant} onChange={e=>setItemVariant(e.target.value)}><option value="">Choose the closest match (optional)</option>{categoryVariants[category].map(([v,l])=><option value={v} key={v}>{l}</option>)}</select></label>}
     {category==="textbooks"&&<div className="listing-fields-two"><label className="listing-field">Curriculum<select value={curriculum} onChange={e=>setCurriculum(e.target.value)}><option value="">Select if known</option><option value="CBC">CBC</option><option value="8-4-4">8-4-4</option><option value="IGCSE">IGCSE</option><option value="Other">Other</option></select></label><label className="listing-field">Grade / form<input value={grade} onChange={e=>setGrade(e.target.value)} maxLength={50} placeholder="e.g. Grade 8 / Form 2 (optional)"/></label><label className="listing-field">Subject<input value={subject} onChange={e=>setSubject(e.target.value)} maxLength={80} placeholder="e.g. Mathematics (optional)"/></label><label className="listing-field">Publisher<input value={brand} onChange={e=>setBrand(e.target.value)} maxLength={80} placeholder="Optional"/></label></div>}
     {category!=="textbooks"&&<label className="listing-field listing-field-wide">{category==="maths_science"?"Brand / model":category==="technology"?"Brand / model":"Brand"} <span>Optional</span><input value={brand} onChange={e=>setBrand(e.target.value)} maxLength={80} placeholder={category==="maths_science"?"e.g. Casio fx-82MS": "Optional"}/></label>}
    </section>
    <section className="listing-editor-section"><div className="listing-section-title"><span>03</span><div><h2>How would you like to pass it on?</h2><p>Choose sale, exchange or giveaway.</p></div></div>
     <div className="listing-type-options">{(["sale","exchange","giveaway"] as const).map(v=><button type="button" key={v} className={type===v?"selected":""} onClick={()=>setType(v)} aria-pressed={type===v}><b>{v==="sale"?"Sell":v==="exchange"?"Exchange":"Give away"}</b><small>{v==="sale"?"Set your asking price":v==="exchange"?"Swap for another useful item":"Offer it at no cost"}</small></button>)}</div>
     {type==="sale"&&<div className="listing-price-row"><label className="listing-field">Price (KSh)<input type="number" min="1" step="1" value={price} onChange={e=>setPrice(e.target.value)} required placeholder="e.g. 500"/></label><label className="listing-checkbox"><input type="checkbox" checked={negotiable} onChange={e=>setNegotiable(e.target.checked)}/> Price is negotiable</label></div>}
    </section>
    <section className="listing-editor-section"><div className="listing-section-title"><span>04</span><div><h2>Where is it available?</h2><p>Use a town or general area. Never enter your home address.</p></div></div><label className="listing-field listing-field-wide">General location<input value={location} onChange={e=>setLocation(e.target.value)} maxLength={100} required placeholder="e.g. Ruaka, Kiambu County"/></label></section>
    {error&&<p className="seller-form-error" role="alert">{error}</p>}
    <div className="listing-editor-actions"><Link href="/sell/listings" className="seller-wizard-back">Cancel</Link><button className="seller-wizard-submit" type="submit" disabled={loading}>{loading?<><LoaderCircle className="listing-spinner" size={17}/> Publishing…</>:<>Publish product <ArrowRight size={17}/></>}</button></div>
    <p className="listing-editor-disclaimer">Buyers pay sellers directly. EduSoko does not collect or hold payments. Confirm funds independently before handing over an item.</p>
   </form>
  </div>
 </main>;
}
