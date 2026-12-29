// @vitest-environment jsdom
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import AdminAISettings from "../../src/pages/AdminAISettings.jsx";
import { apiClient } from "../../src/services/apiClient.js";

vi.mock("../../src/context/DemoContext", () => ({ useDemo: () => ({ state: { authenticated: true, profile: { role: "Admin" } } }) }));
vi.mock("../../src/context/SettingsContext", () => ({ useUiText: () => (english) => english }));
vi.mock("../../src/config/appMode", () => ({ APP_DATA_MODE: "demo" }));
vi.mock("../../src/services/apiClient.js", () => ({ apiClient: { get: vi.fn(), put: vi.fn() } }));

beforeEach(() => vi.clearAllMocks());

describe("Admin AI demo isolation", () => {
  it("keeps usage/config preview local and never calls backend endpoints", () => {
    render(<MemoryRouter><AdminAISettings /></MemoryRouter>);
    expect(screen.getByText(/Demo mode: settings below are a local preview/i)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Save AI settings" }));
    expect(screen.getByText(/Demo preview only. No backend settings were changed./i)).toBeTruthy();
    expect(apiClient.get).not.toHaveBeenCalled();
    expect(apiClient.put).not.toHaveBeenCalled();
  });
});
