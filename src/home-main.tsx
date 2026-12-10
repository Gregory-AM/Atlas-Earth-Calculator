import "./utilities/autoUpdate";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { HomePage } from "./components/home";
import { useAppState } from "./storage/useAppState";
import "./index.css";

function Home() {
  const { state, r, dark, toggleTheme } = useAppState();
  return <HomePage state={state} r={r} dark={dark} onToggleTheme={toggleTheme} />;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Home />
  </StrictMode>,
);
