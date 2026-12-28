import "./utilities/autoUpdate";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { AuthPage } from "./components/auth-page";
import { useAppState } from "./storage/useAppState";
import "./index.css";

function SignIn() {
  const { state, r, dark, toggleTheme } = useAppState();
  return <AuthPage mode="signin" state={state} r={r} dark={dark} onToggleTheme={toggleTheme} />;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <SignIn />
  </StrictMode>,
);
