import type { Metadata } from "next";
import { GuideArticle } from "@/components/guide/GuideArticle";
import { APPLE_WALLET_GUIDE } from "@/lib/guides/content";
import { guideMetadata } from "@/lib/seo-metadata";

export function generateMetadata(): Metadata {
  return guideMetadata(APPLE_WALLET_GUIDE);
}

export default function AppleWalletGuidePage() {
  return <GuideArticle guide={APPLE_WALLET_GUIDE} />;
}
