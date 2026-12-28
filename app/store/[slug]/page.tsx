import PublicSellerPage, { generateMetadata as sellerMetadata } from "@/app/seller/[slug]/page";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata(props: Props) {
  return sellerMetadata(props);
}

export default function StorePage(props: Props) {
  return PublicSellerPage(props);
}
