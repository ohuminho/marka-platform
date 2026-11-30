import type { MetadataRoute } from "next";
import { prisma } from "@/database/client/prisma";

// Generate at request time so the sitemap reflects the current public catalog.
export const dynamic = "force-dynamic";

const baseUrl = "https://markaao.com";
const MAX_DYNAMIC_URLS = 49_995;

// Keep room for every public entity type within the sitemap protocol limit.
const URL_BUDGET = {
  products: 39_995,
  stores: 5_000,
  profiles: 5_000,
} as const;

type DynamicUrl = MetadataRoute.Sitemap[number];

function toUrl(
  path: string,
  updatedAt: Date,
  priority: number,
): DynamicUrl {
  return {
    url: `${baseUrl}${path}`,
    lastModified: updatedAt,
    changeFrequency: "weekly",
    priority,
  };
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const routes: MetadataRoute.Sitemap = [
    { url: baseUrl, changeFrequency: "daily", priority: 1 },
    { url: `${baseUrl}/marketplace`, changeFrequency: "daily", priority: 0.9 },
    { url: `${baseUrl}/vender`, changeFrequency: "weekly", priority: 0.8 },
    { url: `${baseUrl}/mobilidade`, changeFrequency: "weekly", priority: 0.8 },
    { url: `${baseUrl}/advertise`, changeFrequency: "weekly", priority: 0.7 },
    { url: `${baseUrl}/legal/privacy`, changeFrequency: "yearly", priority: 0.3 },
    { url: `${baseUrl}/legal/mobility-driver`, changeFrequency: "yearly", priority: 0.3 },
  ];

  // Core public URLs remain available in environments without database access.
  if (!process.env.DATABASE_URL) return routes;

  const dynamicRoutes: DynamicUrl[] = [];

  try {
    const products = await prisma.product.findMany({
      where: {
        status: "ACTIVE",
        stock: { gt: 0 },
        store: { status: "ACTIVE", vendor: { status: "ACTIVE" } },
      },
      select: { id: true, updatedAt: true },
      orderBy: { updatedAt: "desc" },
      take: URL_BUDGET.products,
    });
    dynamicRoutes.push(
      ...products.map((product) =>
        toUrl(`/produto/${product.id}`, product.updatedAt, 0.75),
      ),
    );
  } catch (error) {
    console.error("[MARKA_SITEMAP_PRODUCTS_FAILED]", error);
  }

  try {
    // Public store pages remain indexable even before the seller publishes products.
    const stores = await prisma.store.findMany({
      where: {
        status: "ACTIVE",
        isIndividualListing: false,
        vendor: { status: "ACTIVE" },
      },
      select: { id: true, updatedAt: true },
      orderBy: { updatedAt: "desc" },
      take: URL_BUDGET.stores,
    });
    dynamicRoutes.push(
      ...stores.map((store) =>
        toUrl(`/loja/${store.id}`, store.updatedAt, 0.8),
      ),
    );
  } catch (error) {
    console.error("[MARKA_SITEMAP_STORES_FAILED]", error);
  }

  try {
    const profiles = await prisma.user.findMany({
      where: {
        status: "ACTIVE",
        vendors: {
          some: {
            status: "ACTIVE",
            store: { status: "ACTIVE" },
          },
        },
      },
      select: { id: true, updatedAt: true },
      orderBy: { updatedAt: "desc" },
      take: URL_BUDGET.profiles,
    });
    dynamicRoutes.push(
      ...profiles.map((profile) =>
        toUrl(`/perfil/${profile.id}`, profile.updatedAt, 0.6),
      ),
    );
  } catch (error) {
    console.error("[MARKA_SITEMAP_PROFILES_FAILED]", error);
  }

  // Never exceed the sitemap protocol limit of 50,000 URLs.
  routes.push(...dynamicRoutes.slice(0, MAX_DYNAMIC_URLS));
  return routes;
}
