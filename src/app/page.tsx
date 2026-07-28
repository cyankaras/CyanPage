import { NavigationDirectory } from "@/components/navigation-directory";
import { categories, sites } from "@/lib/navigation-data";

export default function Home() {
  return <NavigationDirectory categories={categories} sites={sites} />;
}
