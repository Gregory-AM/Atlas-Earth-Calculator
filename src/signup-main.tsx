import "./utilities/autoUpdate";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { AuthPage } from "./components/auth-page";
import { useAppState } from "./storage/useAppState";
import "./index.css";

function SignUp() {
  const { state, r, dark, toggleTheme } = useAppState();
  return <AuthPage mode="signup" state={state} r={r} dark={dark} onToggleTheme={toggleTheme} />;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <SignUp />
  </StrictMode>,
);
