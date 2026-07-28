import categoryData from "@/data/categories.json";
import siteData from "@/data/sites.json";
import type { Category, Site } from "@/types/navigation";

export const categories: Category[] = categoryData;
export const sites: Site[] = siteData;

const categoryIds = new Set(categories.map((category) => category.id));

if (categoryIds.size !== categories.length) {
  throw new Error("Category IDs must be unique.");
}

if (new Set(sites.map((site) => site.id)).size !== sites.length) {
  throw new Error("Site IDs must be unique.");
}

if (sites.some((site) => !categoryIds.has(site.categoryId))) {
  throw new Error("Every site must reference a category defined in categories.json.");
}

for (const site of sites) {
  const url = new URL(site.url);

  if (url.protocol !== "https:") {
    throw new Error(`Site ${site.id} must use an HTTPS URL.`);
  }
}
