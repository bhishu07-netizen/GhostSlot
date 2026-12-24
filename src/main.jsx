import React, { lazy, Suspense } from "react";
import ReactDOM from "react-dom/client";
// Self-hosted fonts: bundled with the app, so no request ever goes to
// Google's font servers (no visitor IP shared with a third party).
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/space-grotesk/500.css";
import "@fontsource/space-grotesk/600.css";
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/500.css";
import "./shell.css";
import App from "./App.jsx";
const GuardianConsent = lazy(() => import("./auth/GuardianConsent.jsx"));
const LegalPage = lazy(() => import("./auth/LegalPage.jsx"));

// /guardian#<code> is the parent/guardian consent page for under-18 students.
const path = window.location.pathname.replace(/\/+$/, "");
// /terms and /privacy are public pages.
const LEGAL = { "/terms": "terms", "/privacy": "privacy" };
const Root = path === "/guardian" ? GuardianConsent : LEGAL[path] ? () => <LegalPage page={LEGAL[path]} /> : App;

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <Suspense fallback={null}><Root /></Suspense>
  </React.StrictMode>
);
