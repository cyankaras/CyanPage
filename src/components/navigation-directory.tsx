"use client";

/* eslint-disable @next/next/no-img-element */

import Fuse from "fuse.js";
import { ArrowUpRight, Bookmark, Search, Sparkles, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { trackSiteOpen } from "@/lib/umami";
import type { Category, Site } from "@/types/navigation";
import { ThemeToggle } from "./theme-toggle";

type NavigationDirectoryProps = {
  categories: Category[];
  sites: Site[];
};

const allCategories = "all";
const githubRepository = "https://github.com/wuiyan/dreamrabbit";

export function NavigationDirectory({ categories, sites }: NavigationDirectoryProps) {
  const heroRef = useRef<HTMLElement>(null);
  const [query, setQuery] = useState("");
  const [activeCategoryId, setActiveCategoryId] = useState<string | null>(null);
  const normalizedQuery = query.trim();
  const matchedSites = normalizedQuery
    ? new Fuse(sites, {
        keys: ["title", "description", "tags"],
        threshold: 0.35,
        ignoreLocation: true,
      })
        .search(normalizedQuery)
        .map(({ item }) => item)
    : sites;
  const groups = categories
    .map((category) => ({
      category,
      sites: matchedSites.filter((site) => site.categoryId === category.id),
    }))
    .filter((group) => group.sites.length > 0);
  const visibleCategoryKey = groups.map((group) => group.category.id).join("|");
  const activeTab = activeCategoryId ?? allCategories;

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const visibleEntries = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);

        if (visibleEntries[0]) {
          setActiveCategoryId(visibleEntries[0].target.id.replace("category-", ""));
        }
      },
      { rootMargin: "-144px 0px -55% 0px", threshold: 0 },
    );

    for (const categoryId of visibleCategoryKey.split("|").filter(Boolean)) {
      const element = document.getElementById(`category-${categoryId}`);
      if (element) observer.observe(element);
    }

    return () => observer.disconnect();
  }, [visibleCategoryKey]);

  function scrollToCategory(categoryId: string) {
    if (categoryId === allCategories) {
      setActiveCategoryId(null);
      heroRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }

    const target = document.getElementById(`category-${categoryId}`);
    if (target) {
      setActiveCategoryId(categoryId);
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  return (
    <div className="min-h-screen bg-stone-50 text-stone-950 dark:bg-[#141516] dark:text-stone-100">
      <header className="fixed inset-x-0 top-0 z-50 h-16 border-b border-stone-200/80 bg-stone-50/85 backdrop-blur-md dark:border-stone-800/80 dark:bg-[#141516]/85">
        <div className="mx-auto flex h-full max-w-7xl items-center justify-between px-5 sm:px-8">
          <a href="#top" onClick={(event) => { event.preventDefault(); scrollToCategory(allCategories); }} className="flex items-center gap-2 font-semibold">
            <span className="grid size-8 place-items-center rounded-lg bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-950"><Bookmark size={16} fill="currentColor" aria-hidden /></span>
            <span>梦兔导航</span>
          </a>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <a href={githubRepository} target="_blank" rel="noreferrer" className="grid size-10 place-items-center rounded-lg text-stone-600 transition-colors hover:bg-stone-200 hover:text-stone-950 dark:text-stone-300 dark:hover:bg-stone-800 dark:hover:text-white" aria-label="在 GitHub 查看项目" title="在 GitHub 查看项目">
              <GitHubIcon />
            </a>
          </div>
        </div>
      </header>

      <main id="top">
        <section ref={heroRef} className="flex min-h-[320px] scroll-mt-16 flex-col items-center justify-center border-b border-stone-200 px-5 pt-16 text-center dark:border-stone-800 sm:min-h-[340px] sm:px-8">
          <div className="mb-4 flex items-center gap-2 text-sm font-medium text-emerald-700 dark:text-emerald-400">
            <Sparkles size={16} aria-hidden />
            PERSONAL BOOKMARKS
          </div>
          <h1 className="text-4xl font-bold sm:text-5xl">梦兔导航</h1>
          <p className="mt-4 text-base text-stone-600 dark:text-stone-400 sm:text-lg">常用网站、工具与灵感收集</p>
          <label className="relative mt-8 block w-full max-w-2xl text-left">
            <Search className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-stone-400" size={20} aria-hidden />
            <input value={query} onChange={(event) => setQuery(event.target.value)} type="search" placeholder="搜索站点、描述或标签" className="h-13 w-full rounded-xl border border-stone-300 bg-white py-3 pr-12 pl-12 text-base shadow-sm outline-none transition-[border-color,box-shadow] placeholder:text-stone-400 focus:border-stone-500 focus:ring-4 focus:ring-stone-200/70 dark:border-stone-700 dark:bg-stone-900 dark:placeholder:text-stone-500 dark:focus:border-stone-500 dark:focus:ring-stone-800" />
            {query && (
              <button type="button" onClick={() => setQuery("")} className="absolute top-1/2 right-3 grid size-8 -translate-y-1/2 place-items-center rounded-md text-stone-500 transition-colors hover:bg-stone-100 hover:text-stone-900 dark:hover:bg-stone-800 dark:hover:text-white" aria-label="清空搜索" title="清空搜索">
                <X size={18} aria-hidden />
              </button>
            )}
          </label>
        </section>

        <nav className="sticky top-16 z-40 border-b border-stone-200 bg-stone-50/95 py-3 backdrop-blur-md dark:border-stone-800 dark:bg-[#141516]/95" aria-label="站点分类">
          <div className="mx-auto flex max-w-7xl gap-2 overflow-x-auto px-5 sm:px-8">
            <CategoryTab active={activeTab === allCategories} label="全部" onClick={() => scrollToCategory(allCategories)} />
            {categories.map((category) => (
              <CategoryTab key={category.id} active={activeTab === category.id} label={category.name} onClick={() => scrollToCategory(category.id)} />
            ))}
          </div>
        </nav>

        <div className="mx-auto max-w-7xl px-5 py-12 sm:px-8 sm:py-16">
          {groups.length > 0 ? (
            <div className="space-y-20">
              {groups.map(({ category, sites: categorySites }) => (
                <CategorySection key={category.id} category={category} sites={categorySites} />
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-stone-300 px-6 py-20 text-center dark:border-stone-700">
              <p className="text-lg font-semibold">没有找到匹配的站点</p>
              <button type="button" onClick={() => setQuery("")} className="mt-4 text-sm font-medium text-emerald-700 hover:underline dark:text-emerald-400">清空搜索条件</button>
            </div>
          )}
        </div>
      </main>

      <footer className="border-t border-stone-200 dark:border-stone-800">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-5 py-8 text-sm text-stone-500 sm:flex-row sm:items-center sm:justify-between sm:px-8 dark:text-stone-400">
          <p>DreamRabbit Navigation · Built with care</p>
          <div className="flex gap-4">
            <a href={githubRepository} target="_blank" rel="noreferrer" className="hover:text-stone-950 dark:hover:text-white">GitHub</a>
            <a href={`${githubRepository}/blob/main/LICENSE`} target="_blank" rel="noreferrer" className="hover:text-stone-950 dark:hover:text-white">MIT License</a>
          </div>
        </div>
      </footer>
    </div>
  );
}

function CategoryTab({ active, label, onClick }: { active: boolean; label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active} className={`h-9 shrink-0 rounded-full border px-4 text-sm font-medium transition-colors ${active ? "border-stone-900 bg-stone-900 text-white dark:border-stone-100 dark:bg-stone-100 dark:text-stone-950" : "border-stone-300 bg-white text-stone-600 hover:border-stone-500 hover:text-stone-950 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-300 dark:hover:border-stone-500 dark:hover:text-white"}`}>
      {label}
    </button>
  );
}

function CategorySection({ category, sites }: { category: Category; sites: Site[] }) {
  const featuredSites = sites.filter((site) => site.featured);
  const normalSites = sites.filter((site) => !site.featured);

  return (
    <section id={`category-${category.id}`} className="scroll-mt-36">
      <div className="mb-7 flex flex-col gap-2 sm:flex-row sm:items-baseline sm:justify-between">
        <h2 className="text-2xl font-bold">{category.name}</h2>
        <p className="text-sm text-stone-500 dark:text-stone-400">{category.description}</p>
      </div>
      {featuredSites.length > 0 && (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {featuredSites.map((site) => <ProjectCard key={site.id} site={site} featured />)}
        </div>
      )}
      {normalSites.length > 0 && (
        <>
          {featuredSites.length > 0 && <h3 className="mt-8 mb-4 text-sm font-semibold text-stone-500 dark:text-stone-400">更多站点</h3>}
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {normalSites.map((site) => <ProjectCard key={site.id} site={site} />)}
          </div>
        </>
      )}
    </section>
  );
}

function ProjectCard({ site, featured = false }: { site: Site; featured?: boolean }) {
  return (
    <a href={site.url} target="_blank" rel="noreferrer" onClick={() => trackSiteOpen(site.title)} className={`group flex min-h-62 flex-col rounded-xl border bg-white p-5 shadow-sm transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-1 hover:shadow-md dark:bg-stone-900 ${featured ? "border-emerald-300 dark:border-emerald-800" : "border-stone-200 hover:border-stone-300 dark:border-stone-800 dark:hover:border-stone-700"}`}>
      <div className="flex items-start justify-between gap-3">
        <ProjectIcon title={site.title} url={site.url} />
        {featured ? <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"><Sparkles size={12} aria-hidden />精华</span> : <ArrowUpRight className="text-stone-400 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-stone-700 dark:group-hover:text-stone-200" size={18} aria-hidden />}
      </div>
      <h3 className="mt-5 text-lg font-semibold">{site.title}</h3>
      <p className="mt-2 line-clamp-3 text-sm leading-6 text-stone-600 dark:text-stone-400">{site.description}</p>
      <div className="mt-auto flex flex-wrap gap-1.5 pt-6">
        {site.tags.map((tag) => <span key={tag} className="rounded-md border border-stone-200 px-2 py-1 text-xs text-stone-500 dark:border-stone-700 dark:text-stone-400">{tag}</span>)}
      </div>
    </a>
  );
}

function ProjectIcon({ title, url }: { title: string; url: string }) {
  const [failed, setFailed] = useState(false);
  const domain = new URL(url).hostname;
  const faviconUrl = `https://a.favicon.im/${encodeURIComponent(domain)}?larger=true&throw-error-on-404=true`;

  if (failed) {
    return <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-stone-100 text-sm font-bold text-stone-600 dark:bg-stone-800 dark:text-stone-300">{title.slice(0, 1).toUpperCase()}</span>;
  }

  return <img src={faviconUrl} alt="" onError={() => setFailed(true)} className="size-11 shrink-0 rounded-lg border border-stone-200 bg-white p-1 dark:border-stone-700 dark:bg-stone-950" />;
}

function GitHubIcon() {
  return (
    <svg viewBox="0 0 24 24" width="19" height="19" fill="currentColor" aria-hidden>
      <path d="M12 2C6.477 2 2 6.586 2 12.247c0 4.528 2.865 8.368 6.84 9.724.5.096.682-.222.682-.494 0-.244-.009-.89-.014-1.748-2.782.62-3.369-1.376-3.369-1.376-.455-1.184-1.11-1.5-1.11-1.5-.908-.642.069-.63.069-.63 1.004.072 1.532 1.057 1.532 1.057.892 1.567 2.341 1.114 2.91.852.091-.663.349-1.114.635-1.37-2.22-.26-4.555-1.14-4.555-5.072 0-1.12.39-2.035 1.03-2.753-.104-.26-.447-1.31.098-2.73 0 0 .84-.276 2.75 1.052A9.383 9.383 0 0 1 12 6.94a9.32 9.32 0 0 1 2.504.346c1.91-1.328 2.748-1.052 2.748-1.052.547 1.42.203 2.47.1 2.73.64.718 1.028 1.633 1.028 2.753 0 3.942-2.34 4.809-4.568 5.064.359.32.678.95.678 1.915 0 1.383-.012 2.498-.012 2.837 0 .274.18.595.688.493C19.14 20.611 22 16.773 22 12.247 22 6.586 17.523 2 12 2Z" />
    </svg>
  );
}
