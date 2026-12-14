import "./utilities/autoUpdate";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { MapPage } from "./components/map";
import { useAppState } from "./storage/useAppState";
import "./index.css";

function MapApp() {
  const { dark, toggleTheme } = useAppState();
  return <MapPage dark={dark} onToggleTheme={toggleTheme} />;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <MapApp />
  </StrictMode>,
);
