import "./utilities/autoUpdate";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { TrackerPage } from "./components/tracker";
import { useAppState } from "./storage/useAppState";
import "./index.css";

function Tracker() {
  const { state, dark, toggleTheme } = useAppState();
  return <TrackerPage state={state} dark={dark} onToggleTheme={toggleTheme} />;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Tracker />
  </StrictMode>,
);
