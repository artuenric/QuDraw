import type { Metadata } from "next";
import { notFound } from "next/navigation";
import ComponentShowcase3D from "@/components/ComponentShowcase3D";
import {
  getComponentCatalogItem,
  listComponentCatalogItems,
} from "@/lib/component-catalog";

interface ComponentPageProps {
  params: Promise<{ componentSlug: string }>;
}

export function generateStaticParams() {
  return listComponentCatalogItems().map((item) => ({
    componentSlug: item.slug,
  }));
}

export async function generateMetadata({
  params,
}: ComponentPageProps): Promise<Metadata> {
  const { componentSlug } = await params;
  const item = getComponentCatalogItem(componentSlug);
  if (!item) {
    return { title: "QuDraw" };
  }
  return {
    title: `${item.name} · QuDraw`,
    description: item.summary,
  };
}

export default async function ComponentCategoryPage({
  params,
}: ComponentPageProps) {
  const { componentSlug } = await params;
  const item = getComponentCatalogItem(componentSlug);

  if (!item) {
    notFound();
  }

  return <ComponentShowcase3D item={item} />;
}
