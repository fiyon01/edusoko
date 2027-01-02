import Link from "next/link";
import {LayoutDashboard,AlertCircle,MessageSquareWarning,Truck,ShieldCheck,Users,WalletCards,Image,ChartColumnIncreasing} from "lucide-react";
import SignOutButton from "@/components/sign-out-button";
const items=[
 {href:"/admin",label:"Overview",key:"overview",icon:LayoutDashboard},\n {href:"/admin/analytics",label:"Analytics",key:"analytics",icon:ChartColumnIncreasing},
 {href:"/admin/issues",label:"Issues & disputes",key:"issues",icon:AlertCircle},
 {href:"/admin/sellers",label:"Sellers",key:"sellers",icon:Users},
 {href:"/admin/message-reports",label:"Message reports",key:"reports",icon:MessageSquareWarning},
 {href:"/admin/deliveries",label:"Deliveries",key:"deliveries",icon:Truck},
 {href:"/admin/finance",label:"Payments & finance",key:"finance",icon:WalletCards},
 {href:"/admin/content",label:"Homepage content",key:"content",icon:Image},
 {href:"/admin/verifications",label:"Seller verification",key:"verification",icon:ShieldCheck}
] as const;
export default function AdminWorkspaceNav({active}:{active:(typeof items)[number]["key"]}){
 return <header className="admin-workspace-topbar"><Link className="admin-workspace-brand" href="/admin"><span className="admin-workspace-brand-mark">E</span><span>EduSoko<small>ADMIN WORKSPACE</small></span></Link><nav aria-label="Admin navigation">{items.map(item=>{const Icon=item.icon;return <Link key={item.key} href={item.href} className={active===item.key?"active":""}><Icon size={15}/>{item.label}</Link>;})}</nav><div className="admin-workspace-account"><span>Operations</span><SignOutButton redirectTo="/login"/></div></header>;
}
