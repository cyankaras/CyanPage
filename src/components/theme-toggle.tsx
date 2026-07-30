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
    <button type="button" onClick={() => setTheme(isDark ? "light" : "dark")} className="grid size-10 place-items-center rounded-lg text-stone-600 transition-colors hover:bg-stone-200 hover:text-stone-950 disabled:cursor-wait dark:text-stone-300 dark:hover:bg-stone-800 dark:hover:text-white" aria-label={label} title={label} disabled={!mounted}>
      {isDark ? <Sun size={18} aria-hidden /> : <Moon size={18} aria-hidden />}
    </button>
  );
}
