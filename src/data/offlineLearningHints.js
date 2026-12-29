const lessons = {
  javascript:
    "In JavaScript, start by identifying the values you have and the result you want. Then choose a small function or conditional that connects them.",
  python:
    "In Python, indentation communicates structure. Read each indented block as one grouped instruction, then follow it from top to bottom.",
  html: "HTML describes the meaning of a page. Begin with the element that best communicates the content’s purpose, then add CSS for presentation.",
  css: "CSS works best when layout and styling are separated in your mind: first choose the layout model, then refine spacing, type, and color.",
};

export function createOfflineLearningHint(message, context = {}, language = "EN") {
  const text = message.trim().toLowerCase();
  const subject = Object.keys(lessons).find((key) => text.includes(key));
  if (language === "VI") {
    const lessonNote = context.lessonTitle
      ? ` Vì bạn đang học “${context.lessonTitle}”, hãy thử liên hệ nội dung này với ví dụ trong bài.`
      : "";
    if (text.includes("error") || text.includes("bug"))
      return `Hãy cùng tìm nguyên nhân nhé. Đọc chính xác thông báo lỗi, xác định tệp và dòng được nhắc đến, sau đó kiểm tra giá trị và cú pháp xung quanh dòng đó. Nếu bạn chia sẻ một đoạn mã ngắn, mình có thể giúp bạn phân tích từng bước.${lessonNote}`;
    if (text.includes("quiz") || text.includes("test me"))
      return `Hãy tự kiểm tra nhẹ nhàng: giải thích khái niệm bằng một câu, nêu một tình huống có thể áp dụng và dự đoán kết quả của một ví dụ nhỏ. Sau đó đối chiếu câu trả lời với bài học trước khi tiếp tục.${lessonNote}`;
    if (text.includes("example") || text.includes("code"))
      return subject
        ? `${({ javascript: "Với JavaScript, hãy xác định các giá trị đầu vào và kết quả mong muốn, rồi chọn một hàm nhỏ hoặc câu điều kiện để kết nối chúng.", python: "Trong Python, thụt lề thể hiện cấu trúc. Hãy đọc mỗi khối thụt lề như một nhóm lệnh và theo dõi từ trên xuống dưới.", html: "HTML mô tả ý nghĩa của trang. Hãy bắt đầu bằng phần tử thể hiện đúng mục đích nội dung, sau đó dùng CSS để trình bày.", css: "Với CSS, hãy tách tư duy bố cục khỏi tạo kiểu: chọn mô hình bố cục trước, rồi điều chỉnh khoảng cách, kiểu chữ và màu sắc."})[subject]} Bước tiếp theo hữu ích là tự viết ví dụ từ ba đến năm dòng và thay đổi một giá trị để quan sát kết quả.`
        : `Một ví dụ lập trình tốt nên bắt đầu thật nhỏ: xác định một đầu vào, viết một thao tác rõ ràng và quan sát kết quả. Hãy thay đổi từng phần một để hiểu vai trò của mỗi dòng mã.`;
    if (text.includes("explain") || text.includes("simple") || text.includes("understand"))
      return subject
        ? `${({ javascript: "Với JavaScript, hãy xác định các giá trị hiện có và kết quả mong muốn, rồi chọn một hàm nhỏ hoặc câu điều kiện để kết nối chúng.", python: "Trong Python, thụt lề thể hiện cấu trúc. Hãy đọc mỗi khối thụt lề như một nhóm lệnh và theo dõi từ trên xuống dưới.", html: "HTML mô tả ý nghĩa của trang. Hãy bắt đầu bằng phần tử thể hiện đúng mục đích nội dung, sau đó dùng CSS để trình bày.", css: "Với CSS, hãy tách tư duy bố cục khỏi tạo kiểu: chọn mô hình bố cục trước, rồi điều chỉnh khoảng cách, kiểu chữ và màu sắc."})[subject]} Hãy xem nó như một công cụ có một nhiệm vụ; khi hiểu rõ nhiệm vụ đó, cú pháp sẽ dễ nhớ hơn.`
        : `Hãy hiểu đơn giản theo ba câu hỏi: khái niệm này dùng để làm gì, dữ liệu nào được đưa vào và kết quả nào được tạo ra. Một ví dụ nhỏ thường hữu ích hơn việc ghi nhớ định nghĩa dài.`;
    return `Đó là một câu hỏi hay. Hãy bắt đầu từ phần nhỏ nhất bạn chưa rõ, mô tả điều bạn mong đợi sẽ xảy ra rồi so sánh với kết quả thực tế. Mình có thể cùng bạn tìm ra điểm khác biệt từng bước.${lessonNote}`;
  }
  const lessonNote = context.lessonTitle
    ? ` Since you’re working on “${context.lessonTitle},” try relating it to the example in that lesson.`
    : "";
  if (text.includes("error") || text.includes("bug"))
    return `Let’s narrow it down. Read the exact error, identify the file and line it names, then check the values and syntax immediately around that line. If you share a small code sample, I can help you reason through it.${lessonNote}`;
  if (text.includes("quiz") || text.includes("test me"))
    return `Here’s a gentle self-check: explain the concept in one sentence, name one situation where you would use it, and predict what a tiny example would do. Then compare your answer with the lesson before moving on.${lessonNote}`;
  if (text.includes("example") || text.includes("code"))
    return subject
      ? `${lessons[subject]} For a useful next step, write a three-to-five line example of your own and change one value to see what changes.`
      : `A good coding example starts small: name one input, write one clear action, and inspect the result. Try changing one part at a time so you can see what each line contributes.`;
  if (
    text.includes("explain") ||
    text.includes("simple") ||
    text.includes("understand")
  )
    return subject
      ? `${lessons[subject]} Think of it as a tool with one job; once that job is clear, the syntax becomes much easier to remember.`
      : `Let’s make it simple: identify what the concept is for, what goes into it, and what comes out. A tiny example is usually more useful than memorizing a long definition.`;
  return `That’s a thoughtful question. Start with the smallest part that feels unclear, describe what you expect to happen, and compare it with what actually happens. I can help you work through the gap step by step.${lessonNote}`;
}
