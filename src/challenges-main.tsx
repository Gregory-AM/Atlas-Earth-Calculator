import "./utilities/autoUpdate";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { ChallengesPage } from "./components/season-challenges";
import { useAppState } from "./storage/useAppState";
import "./index.css";

function Challenges() {
  const { dark, toggleTheme } = useAppState();
  return <ChallengesPage dark={dark} onToggleTheme={toggleTheme} />;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Challenges />
  </StrictMode>,
);
