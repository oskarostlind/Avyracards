import type { Metadata } from "next";
import { ExampleCard } from "@/components/guide/ExampleCard";
import { GuideArticle } from "@/components/guide/GuideArticle";
import { BEST_CARDS_GUIDE } from "@/lib/guides/content";
import { guideMetadata } from "@/lib/seo-metadata";

export function generateMetadata(): Metadata {
  return guideMetadata(BEST_CARDS_GUIDE);
}

export default function BestCardsPage() {
  return <GuideArticle guide={BEST_CARDS_GUIDE} example={<ExampleCard />} />;
}
