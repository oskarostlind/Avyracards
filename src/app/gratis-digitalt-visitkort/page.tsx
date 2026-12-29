import type { Metadata } from "next";
import { FreeCardExamples } from "@/components/guide/FreeCardExamples";
import { GuideArticle } from "@/components/guide/GuideArticle";
import { FREE_CARD_GUIDE } from "@/lib/guides/content";
import { guideMetadata } from "@/lib/seo-metadata";

export function generateMetadata(): Metadata {
  return guideMetadata(FREE_CARD_GUIDE);
}

export default function FreeCardPage() {
  return <GuideArticle guide={FREE_CARD_GUIDE} example={<FreeCardExamples />} />;
}
