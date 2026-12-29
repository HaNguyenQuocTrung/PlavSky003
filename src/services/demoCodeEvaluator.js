// Demo-only structural exercise evaluator. AWS mode validates in the learning API.
const test = (id, label, message, predicate, labelVi, messageVi) => ({ id, label, message, predicate, labelVi, messageVi });

export function evaluateCodeExercise({ language = "javascript", code = "", html = "", css = "", testCases = [] } = {}) {
  const source = String(code);
  const normalized = source.toLowerCase();
  const cases = testCases.length ? testCases : defaultCases[language] || defaultCases.javascript;
  return cases.map((item) => {
    let passed = false;
    try { passed = Boolean(item.predicate({ code: source, normalized, html: String(html), css: String(css) })); }
    catch { passed = false; }
    return { id: item.id, label: item.label, labelVi: item.labelVi || item.label, message: passed ? item.passMessage || "Requirement satisfied." : item.message, messageVi: item.messageVi || item.message, passed };
  });
}

const defaultCases = {
  html: [test("semantic", "Semantic structure", "Add a main element.", ({ normalized }) => /<main\b/.test(normalized), "Cấu trúc ngữ nghĩa", "Thêm phần tử main."), test("heading", "Page heading", "Add an h1 heading.", ({ normalized }) => /<h1\b/.test(normalized), "Tiêu đề trang", "Thêm tiêu đề h1."), test("paragraph", "Supporting text", "Add a paragraph.", ({ normalized }) => /<p\b/.test(normalized), "Nội dung hỗ trợ", "Thêm một đoạn văn." )],
  css: [test("selector", "Card selector", "Create a .card selector.", ({ normalized }) => /\.card\s*\{/.test(normalized), "Bộ chọn thẻ", "Tạo bộ chọn .card."), test("spacing", "Card spacing", "Set padding on the card.", ({ normalized }) => /padding\s*:/.test(normalized), "Khoảng cách thẻ", "Đặt padding cho thẻ."), test("radius", "Rounded corners", "Set border-radius on the card.", ({ normalized }) => /border-radius\s*:/.test(normalized), "Góc bo tròn", "Đặt border-radius cho thẻ.")],
  javascript: [test("function", "Function declaration", "Declare a greet function.", ({ normalized }) => /function\s+greet\s*\(/.test(normalized) || /const\s+greet\s*=/.test(normalized), "Khai báo hàm", "Khai báo hàm greet."), test("parameter", "Name parameter", "Use the name parameter.", ({ normalized }) => /greet\s*\(\s*name\s*\)/.test(normalized), "Tham số name", "Sử dụng tham số name."), test("return", "Return a greeting", "Return a greeting value.", ({ normalized }) => /return\s+/.test(normalized) && /hello/.test(normalized), "Trả về lời chào", "Trả về một giá trị lời chào.")],
  python: [test("function", "Function definition", "Define greet(name).", ({ normalized }) => /def\s+greet\s*\(\s*name\s*\)/.test(normalized), "Định nghĩa hàm", "Định nghĩa greet(name)."), test("return", "Return a value", "Return a greeting from the function.", ({ normalized }) => /return\s+/.test(normalized), "Trả về giá trị", "Trả về lời chào từ hàm."), test("greeting", "Greeting text", "Include the word Hello in the greeting.", ({ normalized }) => /hello/.test(normalized), "Nội dung lời chào", "Thêm từ Hello vào lời chào.")],
  logic: [test("input", "Read input", "Describe an INPUT step.", ({ normalized }) => /input\b/.test(normalized), "Đọc dữ liệu", "Mô tả bước INPUT."), test("decision", "Make a decision", "Add an IF condition.", ({ normalized }) => /if\b/.test(normalized), "Đưa ra quyết định", "Thêm điều kiện IF."), test("output", "Produce output", "Describe an OUTPUT step.", ({ normalized }) => /output\b/.test(normalized), "Xuất kết quả", "Mô tả bước OUTPUT.")],
};

export const defaultCodeTestCases = defaultCases;
