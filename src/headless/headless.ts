// Hooks for automated runs (puppeteer / CDP). Headless Chromium tends to lose the
// device when presenting to a canvas, so games skip presenting there and render
// offscreen on demand instead.

/** True under WebDriver/CDP automation. */
export function isHeadless(): boolean {
  return navigator.webdriver === true;
}

/** Publish a debug handle as `window[name]` for the console and headless scripts. */
export function exposeDebug(name: string, handle: object): void {
  (window as unknown as Record<string, unknown>)[name] = handle;
}
