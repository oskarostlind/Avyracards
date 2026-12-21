import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GuideArticle } from "@/components/guide/GuideArticle";
import { GUIDES_BY_SLUG } from "@/lib/guides/content";
import { guideMetadata } from "@/lib/seo-metadata";

type Props = { params: { slug: string } };

/** Bara guiderna i content.ts finns — alla andra adresser ger 404. */
export const dynamicParams = false;

export function generateStaticParams() {
  return Object.keys(GUIDES_BY_SLUG).map((slug) => ({ slug }));
}

export function generateMetadata({ params }: Props): Metadata {
  const guide = GUIDES_BY_SLUG[params.slug];
  return guide ? guideMetadata(guide) : {};
}

export default function GuidePage({ params }: Props) {
  const guide = GUIDES_BY_SLUG[params.slug];
  if (!guide) notFound();
  return <GuideArticle guide={guide} />;
}
