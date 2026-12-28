import "./utilities/autoUpdate";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Profile } from "./components/profile";
import { useAppState } from "./storage/useAppState";
import "./index.css";

function ProfilePage() {
  const { state, r, dark, toggleTheme } = useAppState();
  return <Profile state={state} r={r} dark={dark} onToggleTheme={toggleTheme} />;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ProfilePage />
  </StrictMode>,
);
