import type { MetadataRoute } from "next";
import { publicPageUrls } from "@/lib/site-metadata";

export default function sitemap(): MetadataRoute.Sitemap {
  return publicPageUrls.map((url) => ({ url }));
}
