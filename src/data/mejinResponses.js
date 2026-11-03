const lessons = {
  javascript:
    "In JavaScript, start by identifying the values you have and the result you want. Then choose a small function or conditional that connects them.",
  python:
    "In Python, indentation communicates structure. Read each indented block as one grouped instruction, then follow it from top to bottom.",
  html: "HTML describes the meaning of a page. Begin with the element that best communicates the content’s purpose, then add CSS for presentation.",
  css: "CSS works best when layout and styling are separated in your mind: first choose the layout model, then refine spacing, type, and color.",
};

export function createMejinResponse(message, context = {}) {
  const text = message.trim().toLowerCase();
  const subject = Object.keys(lessons).find((key) => text.includes(key));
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
