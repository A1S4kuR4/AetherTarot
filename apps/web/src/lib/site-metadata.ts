import type { Metadata } from "next";
import { BRAND, BRAND_NAME } from "./brand";

export const SITE_ORIGIN = `https://${BRAND.domain}`;

// Never derive canonical or preview URLs from a request, referral or reading.
const publicPages = {
  "/": {
    title: BRAND_NAME,
    description: BRAND.description,
  },
  "/encyclopedia": {
    title: `塔罗百科 | ${BRAND_NAME}`,
    description: "浏览 78 张塔罗牌的画面、象征与正逆位含义，了解牌阵与位置如何影响解读。",
  },
  "/privacy": {
    title: `使用与隐私说明 | ${BRAND_NAME}`,
    description: `了解${BRAND.shortName}内测期间的使用边界、AI 解读、信息处理方式、保存时间与隐私选择。`,
  },
} as const;

export const publicPageUrls = Object.keys(publicPages).map((path) => SITE_ORIGIN + path);

export function publicPageMetadata(path: keyof typeof publicPages): Metadata {
  const { title, description } = publicPages[path];
  const url = SITE_ORIGIN + path;
  const image = {
    url: `${SITE_ORIGIN}/preview.jpg`,
    width: 1200,
    height: 630,
    alt: `${BRAND_NAME} · ${BRAND.description}`,
  };
  return {
    title,
    description,
    alternates: { canonical: url },
    robots: { index: true, follow: true },
    openGraph: {
      type: "website",
      siteName: BRAND_NAME,
      locale: "zh_CN",
      title,
      description,
      url,
      images: [image],
    },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}
