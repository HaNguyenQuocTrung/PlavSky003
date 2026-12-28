import { afterEach, describe, expect, it, vi } from "vitest";
import viteConfig from "../../vite.config.js";

describe("Mejin Vite proxy", () => {
  afterEach(() => {
    delete process.env.MEJIN_API_URL;
    delete process.env.MEJIN_API_SECRET;
  });

  it("forwards the API path to the local service by default", () => {
    const config = viteConfig({ mode: "test" });
    const proxy = config.server.proxy["/api/mejin"];
    expect(proxy.target).toBe("http://localhost:4000");
    expect(proxy.changeOrigin).toBe(true);
  });

  it("injects the shared secret only on the server proxy request", () => {
    process.env.MEJIN_API_SECRET = "server-only-test-secret";
    const config = viteConfig({ mode: "test" });
    const proxy = config.server.proxy["/api/mejin"];
    const handlers = {};
    proxy.configure({ on: (event, callback) => { handlers[event] = callback; } });
    const setHeader = vi.fn();
    handlers.proxyReq({ setHeader });
    expect(setHeader).toHaveBeenCalledWith("x-mejin-secret", "server-only-test-secret");
  });

  it("honors a configured server-side upstream URL", () => {
    process.env.MEJIN_API_URL = "http://127.0.0.1:4400";
    const config = viteConfig({ mode: "test" });
    expect(config.server.proxy["/api/mejin"].target).toBe("http://127.0.0.1:4400");
  });

  it("does not create an authentication header when no server secret is configured", () => {
    const config = viteConfig({ mode: "test" });
    const handlers = {};
    config.server.proxy["/api/mejin"].configure({ on: (event, callback) => { handlers[event] = callback; } });
    const setHeader = vi.fn();
    handlers.proxyReq({ setHeader });
    expect(setHeader).not.toHaveBeenCalled();
  });
});
