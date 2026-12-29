import { describe, expect, it } from "vitest";
import viteConfig from "../../vite.config.js";

describe("Mejin local development routing", () => {
  it("does not proxy tutor requests to a standalone service", () => {
    const config = viteConfig({ mode: "test" });
    expect(config.server.proxy["/api/mejin"]).toBeUndefined();
    expect(config.server.proxy["/api/auth"].target).toBe("http://127.0.0.1:3001");
  });
});
