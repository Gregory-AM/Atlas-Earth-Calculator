import "./utilities/autoUpdate";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { LegalPage } from "./components/legal";
import { useAppState } from "./storage/useAppState";
import "./index.css";

function Legal() {
  const { dark, toggleTheme } = useAppState();
  return <LegalPage kind={location.pathname.startsWith("/terms") ? "terms" : "privacy"} dark={dark} onToggleTheme={toggleTheme} />;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Legal />
  </StrictMode>,
);
