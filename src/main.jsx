import React from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { DemoProvider } from "./context/DemoContext";
import { PlavSkyAIProvider } from "./context/PlavSkyAIContext";
import { GoalsProvider } from "./context/GoalsContext";
import { SettingsProvider } from "./context/SettingsContext";
import { AuthProvider } from "./context/AuthContext";
import App from "./App";
import "./styles/global.css";
import "./styles/layout.css";
import "./styles/components.css";
import "./styles/pages.css";
import "./styles/app.css";
import "./styles/plavsky-ai.css";
import "./styles/brand.css";
import "./styles/sidebar-collapse.css";
import "./styles/goals.css";
import "./styles/studio-dark.css";
import "./styles/settings.css";
createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <DemoProvider>
        <SettingsProvider>
          <PlavSkyAIProvider>
            <GoalsProvider>
              <App />
            </GoalsProvider>
          </PlavSkyAIProvider>
        </SettingsProvider>
        </DemoProvider>
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>,
);
