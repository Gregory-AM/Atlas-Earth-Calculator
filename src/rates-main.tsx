import "./utilities/autoUpdate";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RatesPage } from "./components/rates";
import { useAppState } from "./storage/useAppState";
import "./index.css";

function Rates() {
  const { state, r, dark, toggleTheme } = useAppState();
  return <RatesPage state={state} r={r} dark={dark} onToggleTheme={toggleTheme} />;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Rates />
  </StrictMode>,
);
