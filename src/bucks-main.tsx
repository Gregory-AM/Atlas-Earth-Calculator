import "./utilities/autoUpdate";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BucksPage } from "./components/bucks";
import { useAppState } from "./storage/useAppState";
import "./index.css";

function Bucks() {
  const { state, set, dark, toggleTheme } = useAppState();
  return <BucksPage state={state} set={set} dark={dark} onToggleTheme={toggleTheme} />;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Bucks />
  </StrictMode>,
);
