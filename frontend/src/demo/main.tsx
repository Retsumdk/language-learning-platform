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

function banner(): void {
  const bar = document.createElement("aside");
  bar.setAttribute("data-sayso-demo", "banner");
  bar.style.cssText = [
    "position:fixed",
    "left:16px",
    "bottom:16px",
    "z-index:2147483647",
    "max-width:min(360px,calc(100vw - 32px))",
    "padding:10px 12px",
    "border-radius:12px",
    "background:rgba(24,24,27,0.94)",
    "color:#fafafa",
    "border:1px solid rgba(255,255,255,0.14)",
    "box-shadow:0 10px 30px rgba(0,0,0,0.28)",
    "font:500 12px/1.45 ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif",
    "letter-spacing:0.01em"
  ].join(";");

  const title = document.createElement("div");
  title.textContent = "Static demo — no server";
  title.style.cssText = "font-weight:700;letter-spacing:0.06em;text-transform:uppercase;font-size:10px;opacity:0.65;margin-bottom:4px";

  const body = document.createElement("div");
  body.textContent =
    "Lessons, quizzes, progress and admin tools run in your browser and save there. Sign in with student@example.com or admin@example.com, password Password123!";

  const reset = document.createElement("button");
  reset.type = "button";
  reset.textContent = "Reset demo data";
  reset.style.cssText = [
    "margin-top:8px",
    "padding:4px 9px",
    "border-radius:999px",
    "border:1px solid rgba(255,255,255,0.25)",
    "background:transparent",
    "color:inherit",
    "font:inherit",
    "font-size:11px",
    "cursor:pointer"
  ].join(";");
  reset.addEventListener("click", () => {
    resetDemoData();
    window.location.reload();
  });

  bar.append(title, body, reset);
  document.body.append(bar);
}

const container = document.getElementById("root");
if (!container) throw new Error("Root element is missing from demo.html");

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>
);

banner();
