import "./utilities/autoUpdate";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { AppHome } from "./components/app-home";
import { useAppState } from "./storage/useAppState";
import "./index.css";

function Overview() {
  const { state, r, dark, toggleTheme } = useAppState();
  return <AppHome state={state} r={r} dark={dark} onToggleTheme={toggleTheme} />;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Overview />
  </StrictMode>,
);
