import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const base = (process.env.NEXT_PUBLIC_APP_URL || "https://app.mediaflow.example").replace(/\/$/, "");
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/platforms", "/pricing", "/support", "/contact", "/legal/privacy", "/legal/terms"],
      disallow: ["/admin", "/dashboard", "/settings", "/history", "/jobs/", "/api/"]
    },
    sitemap: `${base}/sitemap.xml`
  };
}
