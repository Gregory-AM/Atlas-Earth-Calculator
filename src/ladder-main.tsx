import "./utilities/autoUpdate";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { LadderPage } from "./components/season-ladder";
import { useAppState } from "./storage/useAppState";
import "./index.css";

function Ladder() {
  const { dark, toggleTheme } = useAppState();
  return <LadderPage dark={dark} onToggleTheme={toggleTheme} />;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Ladder />
  </StrictMode>,
);
