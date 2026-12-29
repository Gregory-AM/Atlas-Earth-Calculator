import "./utilities/autoUpdate";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { PlannerPage } from "./components/planner";
import { useAppState } from "./storage/useAppState";
import "./index.css";

function Planner() {
  const { state, set, dark, toggleTheme } = useAppState();
  return <PlannerPage state={state} set={set} dark={dark} onToggleTheme={toggleTheme} />;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Planner />
  </StrictMode>,
);
