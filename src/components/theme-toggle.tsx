"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(subscribe, () => true, () => false);

  const isDark = mounted && resolvedTheme === "dark";
  const label = isDark ? "切换到浅色模式" : "切换到深色模式";

  return (
    <button type="button" onClick={() => setTheme(isDark ? "light" : "dark")} className="grid size-10 place-items-center border border-stone-300 bg-white text-stone-700 transition-colors hover:border-emerald-600 hover:text-emerald-700 disabled:cursor-wait dark:border-stone-700 dark:bg-stone-900 dark:text-stone-200 dark:hover:border-emerald-400 dark:hover:text-emerald-300" aria-label={label} title={label} disabled={!mounted}>
      {isDark ? <Sun size={18} aria-hidden /> : <Moon size={18} aria-hidden />}
    </button>
  );
}
