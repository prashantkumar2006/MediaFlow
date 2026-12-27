import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = (process.env.NEXT_PUBLIC_APP_URL || "https://app.mediaflow.example").replace(/\/$/, "");
  const now = new Date();
  const routes = [
    "",
    "/platforms",
    "/platforms/youtube",
    "/platforms/instagram",
    "/platforms/facebook",
    "/platforms/tiktok",
    "/platforms/snapchat",
    "/platforms/x-twitter",
    "/workspace",
    "/pricing",
    "/support",
    "/contact",
    "/legal/privacy",
    "/legal/terms"
  ];
  return routes.map((route) => ({
    url: `${base}${route}`,
    lastModified: now,
    changeFrequency: route === "" ? "weekly" : "monthly",
    priority: route === "" ? 1 : 0.7
  }));
}
