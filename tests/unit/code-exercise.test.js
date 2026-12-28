import { describe, expect, it } from "vitest";
import { createCodeHelpPayload, getStarterTemplate } from "../../src/services/codeExercise.js";
import { evaluateCodeExercise } from "../../src/services/demoCodeEvaluator.js";

describe("code exercise validation", () => {
  it("evaluates JavaScript requirements independently with actionable failures", () => {
    const result = evaluateCodeExercise({ language: "javascript", code: "function greet(name) { return `Hello, ${name}`; }" });
    expect(result).toHaveLength(3);
    expect(result.every((item) => item.passed)).toBe(true);
    const partial = evaluateCodeExercise({ language: "javascript", code: "function greet() { return 1; }" });
    expect(partial.map((item) => item.passed)).toEqual([true, false, false]);
    expect(partial[1].message).toMatch(/name parameter/i);
  });

  it("checks HTML, CSS, Python and logic requirements", () => {
    expect(evaluateCodeExercise({ language: "html", code: "<main><h1>Hello</h1><p>World</p></main>" }).every((item) => item.passed)).toBe(true);
    expect(evaluateCodeExercise({ language: "css", code: ".card { padding: 1rem; border-radius: 8px; }" }).every((item) => item.passed)).toBe(true);
    expect(evaluateCodeExercise({ language: "python", code: "def greet(name):\n return f'Hello {name}'" }).every((item) => item.passed)).toBe(true);
    expect(evaluateCodeExercise({ language: "logic", code: "INPUT name\nIF name\n OUTPUT name" }).every((item) => item.passed)).toBe(true);
  });

  it("provides a starter template for each supported language", () => {
    for (const language of ["html", "css", "javascript", "python", "logic"]) expect(getStarterTemplate(language)).toBeTruthy();
  });
});

describe("PlavSky AI code-help context", () => {
  it("includes the exercise, current code and failed test output without requesting a full solution", () => {
    const payload = createCodeHelpPayload({
      prompt: "Write a greet function",
      language: "javascript",
      code: "function greet() { return 1; }",
      results: [{ label: "Name parameter", passed: false, message: "Use the name parameter." }],
    });
    expect(payload).toContain("Write a greet function");
    expect(payload).toContain("function greet() { return 1; }");
    expect(payload).toContain("Use the name parameter.");
    expect(payload).toMatch(/Do not provide the complete solution/i);
    expect(payload.length).toBeLessThanOrEqual(4000);
  });
});
