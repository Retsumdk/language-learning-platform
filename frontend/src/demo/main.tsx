import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "../App.js";
import "../index.css";
import { installDemoApi, resetDemoData } from "./shim.js";

/**
 * Static demo entry. Nothing here ships to the Node build: `vite build --config vite.config.demo.ts`
 * compiles `demo.html` against this file, and the API the app calls is answered in the tab by
 * `./shim.js`, which runs the real service layer over a localStorage-backed repository.
 */
installDemoApi();

const BANNER_HIDDEN_KEY = "sayso.demo.banner.hidden.v1";

/** A slim bar along the bottom: it states what the demo is, hands over the demo logins, and can be dismissed. */
function banner(): void {
  const bar = document.createElement("aside");
  bar.setAttribute("data-sayso-demo", "banner");
  bar.style.cssText = [
    "position:fixed",
    "left:16px",
    "bottom:16px",
    "z-index:2147483647",
    "display:flex",
    "align-items:center",
    "gap:10px",
    "max-width:calc(100vw - 32px)",
    "padding:7px 10px 7px 12px",
    // The bar floats over the page; anything under it must still be clickable, so the bar itself
    // never takes a pointer and only its own buttons do (D-102).
    "pointer-events:none",
    "border-radius:999px",
    "background:rgba(24,24,27,0.93)",
    "color:#fafafa",
    "border:1px solid rgba(255,255,255,0.14)",
    "box-shadow:0 8px 24px rgba(0,0,0,0.26)",
    "font:500 11px/1.35 ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif"
  ].join(";");

  const label = document.createElement("span");
  label.innerHTML =
    '<strong style="letter-spacing:0.06em;text-transform:uppercase;font-size:9px;opacity:0.6;margin-right:6px">Static demo</strong>' +
    "data stays in this browser · <span style=\"opacity:0.75\">student@example.com / Password123!</span>";

  const reset = document.createElement("button");
  reset.type = "button";
  reset.textContent = "Reset";
  reset.title = "Reset demo data";
  reset.style.cssText = [
    "padding:3px 9px",
    "border-radius:999px",
    "border:1px solid rgba(255,255,255,0.25)",
    "background:transparent",
    "color:inherit",
    "font:inherit",
    "font-size:11px",
    "cursor:pointer",
    "pointer-events:auto"
  ].join(";");
  reset.addEventListener("click", () => {
    resetDemoData();
    window.location.reload();
  });

  const close = document.createElement("button");
  close.type = "button";
  close.textContent = "\u00d7";
  close.setAttribute("aria-label", "Hide demo notice");
  close.style.cssText =
    "border:0;background:transparent;color:inherit;font-size:15px;line-height:1;opacity:0.6;cursor:pointer;padding:0 2px;pointer-events:auto";
  close.addEventListener("click", () => {
    try {
      window.localStorage.setItem(BANNER_HIDDEN_KEY, "1");
    } catch {
      // Private-mode storage is optional here; the notice simply comes back next visit.
    }
    releaseSpace();
    bar.remove();
  });

  bar.append(label, reset, close);
  document.body.append(bar);
  reserveSpace(bar);
}

/**
 * The bar is fixed to the bottom of the viewport, so the document has to end above it: without this
 * the last control on a page (the quiz's "Submit answers" at a 633 px-tall viewport) sits underneath
 * the bar and a click on its centre lands on the bar instead (D-102). The height is measured rather
 * than assumed because the bar wraps to two lines on a narrow screen.
 */
function reserveSpace(bar: HTMLElement): void {
  const apply = () => {
    const height = Math.ceil(bar.getBoundingClientRect().height);
    if (height <= 0) return;
    const space = `${height + 16}px`;
    document.body.style.paddingBottom = space;
    document.documentElement.style.scrollPaddingBottom = space;
  };
  apply();
  const observer = typeof ResizeObserver === "function" ? new ResizeObserver(apply) : null;
  observer?.observe(bar);
}

function releaseSpace(): void {
  document.body.style.paddingBottom = "";
  document.documentElement.style.scrollPaddingBottom = "";
}

const container = document.getElementById("root");
if (!container) throw new Error("Root element is missing from demo.html");

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>
);

let bannerHidden = false;
try {
  bannerHidden = window.localStorage.getItem(BANNER_HIDDEN_KEY) === "1";
} catch {
  bannerHidden = false;
}
if (!bannerHidden) banner();
