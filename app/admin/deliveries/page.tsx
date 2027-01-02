import {redirect} from "next/navigation";
import Link from "next/link";
import {createClient} from "@/lib/supabase/server";
import AdminDeliveryQueue from "@/components/admin-delivery-queue";
import AdminWorkspaceNav from "@/components/admin-workspace-nav";
export const metadata={title:"Delivery coordination | EduSoko Admin"};
export default async function AdminDeliveryPage(){
 const db=await createClient();if(!db)redirect("/login");const {data:{user}}=await db.auth.getUser();if(!user)redirect("/login");
 const {data:isAdmin,error:adminError}=await db.rpc("is_app_admin");if(adminError||!isAdmin)redirect("/account");
 const [{data:requests,error},{data:activeRiders},{data:pricing}]=await Promise.all([
  db.from("delivery_requests").select("id,transaction_id,buyer_id,seller_id,status,quote_kes,quote_payer,quote_note,delivery_payment_status,delivery_payment_reference,created_at,quoted_at,buyer_quote_accepted_at,seller_quote_accepted_at,seller_package_ready_at,route_distance_km,quote_base_fee_kes,quote_distance_fee_kes,quote_adjustment_kes,quote_minimum_fare_kes,quote_pricing_version,rider_user_id,rider_name,rider_phone,rider_vehicle,tracking_code").not("status","in",'("cancelled","quote_declined")').order("created_at",{ascending:false}).limit(100),
  db.from("rider_profiles").select("user_id,full_name,phone,vehicle_type,vehicle_registration,service_area").eq("status","active").order("full_name"),
  db.from("delivery_pricing_settings").select("base_fee_kes,rate_per_km_kes,minimum_fare_kes,version").eq("singleton",true).maybeSingle()
 ]);
 if(error)return <main className="admin-review-page"><AdminWorkspaceNav active="deliveries"/><div className="admin-review-wrap"><h1>Delivery queue unavailable</h1><p>Apply the optional delivery and rider management migrations, then refresh.</p></div></main>;
 const ids=(requests||[]).map(x=>x.id),userIds=[...new Set((requests||[]).flatMap(x=>[x.buyer_id,x.seller_id]))];
 const [{data:locations},{data:profiles},{data:routeEstimates}]=await Promise.all([
  ids.length?db.from("delivery_locations").select("delivery_request_id,location_type,address_label,landmark,latitude,longitude").in("delivery_request_id",ids):Promise.resolve({data:[]}),
  userIds.length?db.from("profiles").select("id,full_name").in("id",userIds):Promise.resolve({data:[]}),
  ids.length?db.from("delivery_route_estimates").select("id,delivery_request_id,provider,costing_model,straight_line_distance_km,road_distance_km,detour_ratio,confidence,confidence_reasons,maximum_snap_distance_metres,pickup_mesh_cell,dropoff_mesh_cell,route_shape").in("delivery_request_id",ids).order("created_at",{ascending:false}):Promise.resolve({data:[]})
 ]);
 const names=new Map((profiles||[]).map(x=>[x.id,x.full_name||"EduSoko member"]));
 const routeEstimateByRequest=new Map((routeEstimates||[]).map(estimate=>[estimate.delivery_request_id,estimate] as const));
 for(const estimate of routeEstimates||[])if(!routeEstimateByRequest.has(estimate.delivery_request_id))routeEstimateByRequest.set(estimate.delivery_request_id,estimate);
 return <main className="admin-review-page"><AdminWorkspaceNav active="deliveries"/><div className="admin-review-wrap"><div className="admin-review-heading"><span>MARKETPLACE OPERATIONS · NAIROBI PILOT</span><h1>Delivery coordination</h1><p>Review private pickup and destination details, quote delivery and assign active registered riders.</p><div style={{display:"flex",gap:16,marginTop:14}}><Link href="/admin/riders">Manage delivery riders →</Link></div></div><AdminDeliveryQueue activeRiders={activeRiders||[]} initialPricing={pricing||{base_fee_kes:0,rate_per_km_kes:0,minimum_fare_kes:0,version:1}} initialRows={(requests||[]).map(x=>({...x,buyer_name:names.get(x.buyer_id)||"EduSoko member",seller_name:names.get(x.seller_id)||"EduSoko member",locations:(locations||[]).filter(l=>l.delivery_request_id===x.id),route_estimate_id:null,routeEstimate:(()=>{const estimate=routeEstimateByRequest.get(x.id);return estimate?{id:estimate.id,provider:estimate.provider,costingModel:estimate.costing_model,roadDistanceKm:Number(estimate.road_distance_km),straightLineDistanceKm:Number(estimate.straight_line_distance_km),detourRatio:Number(estimate.detour_ratio),confidence:estimate.confidence,confidenceReasons:Array.isArray(estimate.confidence_reasons)?estimate.confidence_reasons:[],maximumSnapDistanceMetres:estimate.maximum_snap_distance_metres==null?null:Number(estimate.maximum_snap_distance_metres),pickupMeshCell:estimate.pickup_mesh_cell,dropoffMeshCell:estimate.dropoff_mesh_cell,routeShape:estimate.route_shape}:null})()}))}/></div></main>;
}