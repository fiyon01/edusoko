import type { Metadata } from "next";
import PublicSellerPage, { generateMetadata as sellerMetadata } from "@/app/seller/[slug]/page";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata(props: Props): Promise<Metadata> {
  const [{ slug }, metadata] = await Promise.all([props.params, sellerMetadata(props)]);
  return { ...metadata, alternates: { canonical: "/store/" + slug }, openGraph: { ...(metadata.openGraph || {}), url: "/store/" + slug } };
}

export default function StorePage(props: Props) {
  return PublicSellerPage(props);
}
