import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: ["/", "/search", "/listings/", "/seller/", "/store/"], disallow: ["/account/", "/sell/", "/login", "/signup", "/register", "/auth/", "/api/"] },
    ],
    sitemap: "https://edusoko.vercel.app/sitemap.xml",
    host: "https://edusoko.vercel.app",
  };
}
