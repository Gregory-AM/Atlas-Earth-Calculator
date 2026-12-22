import "./utilities/autoUpdate";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { SeasonPage } from "./components/season";
import { useAppState } from "./storage/useAppState";
import "./index.css";

function Season() {
  const { dark, toggleTheme } = useAppState();
  return <SeasonPage dark={dark} onToggleTheme={toggleTheme} />;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Season />
  </StrictMode>,
);
