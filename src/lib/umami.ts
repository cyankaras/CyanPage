type UmamiTracker = {
  track: (eventName: string, eventData?: Record<string, string>) => void;
};

declare global {
  interface Window {
    umami?: UmamiTracker;
  }
}

export function trackSiteOpen(siteName: string) {
  window.umami?.track("站点打开", { site_name: siteName });
}
