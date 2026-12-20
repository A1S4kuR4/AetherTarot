import HomeView from "@/components/home/HomeView";
import { publicPageMetadata } from "@/lib/site-metadata";
import { getPublicDisclosures } from "@/server/public-disclosures";
import { getBetaOpsConfig } from "@/server/beta/config";

export const dynamic = "force-dynamic";
export const metadata = publicPageMetadata("/");

export default function HomePage() {
  const { anonymousDailyLimit } = getBetaOpsConfig();
  return (
    <HomeView
      anonymousDailyReadingLimit={anonymousDailyLimit}
      icpNumber={getPublicDisclosures().icpNumber}
    />
  );
}
