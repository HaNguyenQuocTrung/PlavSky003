const templates = {
  html: '<main class="card">\n  <h1>My first page</h1>\n  <p>Learning by building.</p>\n</main>',
  css: '.card {\n  padding: 1rem;\n  border-radius: 8px;\n}',
  javascript: 'function greet(name) {\n  return `Hello, ${name}!`;\n}',
  python: 'def greet(name):\n    return f"Hello, {name}!"',
  logic: 'INPUT name\nIF name is not empty\n  OUTPUT "Hello, " + name\nELSE\n  OUTPUT "Hello, learner"',
};

export const getStarterTemplate = (language = "javascript") => templates[language] || templates.javascript;

export const getExerciseHint = (language = "javascript") => ({
  html: ["Think about semantic structure: which element should contain the page's primary content?", "Hãy nghĩ về cấu trúc ngữ nghĩa: phần tử nào nên chứa nội dung chính của trang?"],
  css: ["Check the selector first, then confirm each declaration is inside its rule block.", "Hãy kiểm tra bộ chọn trước, sau đó xác nhận từng khai báo nằm trong khối quy tắc."],
  javascript: ["Check the function signature and parameter name before looking at the return value.", "Hãy kiểm tra khai báo hàm và tên tham số trước khi xem giá trị trả về."],
  python: ["Check the def line, indentation, and whether the function returns a value.", "Hãy kiểm tra dòng def, thụt lề và việc hàm có trả về giá trị hay không."],
  logic: ["Trace the input, decision, and output in order. Test both sides of the condition.", "Hãy lần lượt theo dõi đầu vào, quyết định và đầu ra. Kiểm tra cả hai nhánh điều kiện."],
})[language] || ["Break the requirement into one small step and verify that step first.", "Chia yêu cầu thành từng bước nhỏ và kiểm tra bước đầu tiên trước."];

export function createCodeHelpPayload({ prompt, code, language, results = [], failingOutput = "" }) {
  const failures = results.filter((result) => !result.passed);
  const output = failingOutput || failures.map((item) => `${item.label}: ${item.message}`).join("\n");
  return [
    "Help me debug my current exercise. Do not provide the complete solution or rewrite the whole program. Start with one focused hint, explain the relevant concept, and ask me to try the next step.",
    `Exercise: ${String(prompt || "").slice(0, 600)}`,
    `Language: ${language || "javascript"}`,
    `My current code:\n${String(code || "").slice(0, 1800)}`,
    `Failing test output:\n${String(output || "No failing test output yet.").slice(0, 900)}`,
  ].join("\n\n");
}

import { APP_DATA_MODE } from "../config/appMode";

const IS_DEMO_BUILD = typeof __PLAVSKY_DEMO_MODE__ === "undefined"
  ? APP_DATA_MODE === "demo"
  : __PLAVSKY_DEMO_MODE__;

export async function loadDemoCodeEvaluator() {
  if (!IS_DEMO_BUILD) return null;
  return import("./demoCodeEvaluator.js");
}
