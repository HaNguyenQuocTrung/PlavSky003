export const paths = [
  {
    id: "html-css",
    title: "HTML & CSS Fundamentals",
    domain: "Web Development",
    level: "Beginner",
    duration: "6 hours",
    color: "#1f9ee9",
    description:
      "Build thoughtful, responsive web pages with semantic HTML and modern CSS.",
    lessons: [
      {
        id: "html-foundations",
        title: "The structure of a webpage",
        time: "18 min",
        content:
          "HTML gives every webpage its meaning. Use semantic elements so people and browsers can understand the purpose of each part.",
        code: "<main>\n  <h1>Welcome to PlavSky</h1>\n  <p>Start your coding journey.</p>\n</main>",
        check: {
          question: "Which element represents the main content of a page?",
          choices: ["<main>", "<div>", "<span>"],
          answer: 0,
          explanation:
            "The main element identifies the dominant content of the document.",
        },
      },
      {
        id: "css-selectors",
        title: "CSS selectors and the cascade",
        time: "22 min",
        content:
          "CSS selectors target elements, while the cascade decides which rule wins. Keep selectors simple and styles easy to reason about.",
        code: ".card {\n  border-radius: 16px;\n  padding: 1.5rem;\n}",
        check: {
          question: "What does a class selector begin with?",
          choices: ["#", ".", ":"],
          answer: 1,
          explanation: "A period targets an HTML class.",
        },
      },
      {
        id: "layout-flexbox",
        title: "Layouts with Flexbox",
        time: "26 min",
        content:
          "Flexbox is ideal for arranging items along one direction. It makes spacing and alignment predictable without fragile positioning.",
        code: ".nav {\n  display: flex;\n  justify-content: space-between;\n  align-items: center;\n}",
        check: {
          question: "Which property distributes items across the main axis?",
          choices: ["align-items", "justify-content", "flex-wrap"],
          answer: 1,
          explanation: "justify-content controls main-axis distribution.",
        },
      },
      {
        id: "responsive-css",
        title: "Responsive design basics",
        time: "24 min",
        content:
          "Responsive interfaces adapt to the available space. Start with flexible layouts, then add media queries for meaningful layout changes.",
        code: "@media (max-width: 700px) {\n  .grid { grid-template-columns: 1fr; }\n}",
        check: {
          question: "What does a max-width media query target?",
          choices: [
            "Screens at or below a width",
            "Only large screens",
            "Print pages",
          ],
          answer: 0,
          explanation: "max-width applies up to the stated width.",
        },
      },
    ],
  },
  {
    id: "javascript",
    title: "JavaScript Fundamentals",
    domain: "Web Development",
    level: "Beginner",
    duration: "8 hours",
    color: "#5a7af5",
    description:
      "Learn the language of the web: values, decisions, functions, and the DOM.",
    lessons: [
      {
        id: "js-values",
        title: "Values and variables",
        time: "20 min",
        content:
          "Variables give names to values. Prefer const for values that do not change, and let for values that do.",
        code: 'const course = "JavaScript";\nlet completed = 0;\ncompleted += 1;',
        check: {
          question: "Which keyword prevents reassignment?",
          choices: ["var", "let", "const"],
          answer: 2,
          explanation: "const bindings cannot be reassigned.",
        },
      },
      {
        id: "js-conditions",
        title: "Making decisions",
        time: "21 min",
        content:
          "Conditionals let your program choose a path. Keep each condition clear and make the default case intentional.",
        code: 'if (score >= 80) {\n  message = "Great work!";\n} else {\n  message = "Keep practicing.";\n}',
        check: {
          question: "Which keyword handles an alternative branch?",
          choices: ["else", "case", "return"],
          answer: 0,
          explanation: "else runs when the if condition is false.",
        },
      },
      {
        id: "js-functions",
        title: "Reusable functions",
        time: "28 min",
        content:
          "Functions package a useful action. Good names and small inputs make them easier to reuse and test.",
        code: "function greet(name) {\n  return `Hello, ${name}!`;\n}",
        check: {
          question: "What does return do?",
          choices: [
            "Repeats a function",
            "Sends a value back",
            "Creates a variable",
          ],
          answer: 1,
          explanation: "return finishes the function and provides its result.",
        },
      },
      {
        id: "js-arrays",
        title: "Working with arrays",
        time: "30 min",
        content:
          "Arrays hold ordered collections. Array methods such as map and filter help transform data without changing the original.",
        code: 'const lessons = ["Values", "Functions"];\nconst labels = lessons.map(item => `Learn ${item}`);',
        check: {
          question: "Which method creates a transformed array?",
          choices: ["push", "map", "find"],
          answer: 1,
          explanation: "map returns a new array from each source item.",
        },
      },
    ],
  },
  {
    id: "python",
    title: "Python Fundamentals",
    domain: "General Programming",
    level: "Beginner",
    duration: "7 hours",
    color: "#526f9f",
    description:
      "Develop a solid foundation in Python syntax, data, functions, and practical problem solving.",
    lessons: [
      {
        id: "py-start",
        title: "Your first Python program",
        time: "15 min",
        content:
          "Python reads almost like plain language. Indentation is meaningful, so consistent spacing is part of the program structure.",
        code: 'name = "Ada"\nprint(f"Welcome, {name}!")',
        check: {
          question: "Which function writes text to the console?",
          choices: ["echo()", "print()", "show()"],
          answer: 1,
          explanation: "print() outputs a value.",
        },
      },
      {
        id: "py-data",
        title: "Data types",
        time: "20 min",
        content:
          "Strings, numbers, booleans, and lists are common Python types. Choose the type that best captures your information.",
        code: 'title = "PlavSky"\nlessons = 4\nready = True',
        check: {
          question: "Which value is a boolean?",
          choices: ['"True"', "1", "True"],
          answer: 2,
          explanation: "True without quotes is a boolean value.",
        },
      },
      {
        id: "py-loops",
        title: "Repeating work with loops",
        time: "25 min",
        content:
          "Loops repeat an action over a sequence. A for loop is concise when you know which collection you want to visit.",
        code: 'for lesson in ["Syntax", "Loops"]:\n    print(lesson)',
        check: {
          question: "What follows the for keyword?",
          choices: ["A sequence variable", "A CSS selector", "A database"],
          answer: 0,
          explanation: "for iterates over a sequence through a named variable.",
        },
      },
      {
        id: "py-functions",
        title: "Defining functions",
        time: "24 min",
        content:
          "Functions let you name a repeatable piece of logic. They can receive arguments and return a useful result.",
        code: "def square(number):\n    return number * number",
        check: {
          question: "Which keyword defines a Python function?",
          choices: ["func", "def", "function"],
          answer: 1,
          explanation: "Python uses def to begin a function definition.",
        },
      },
    ],
  },
  {
    id: "java",
    title: "Java Fundamentals",
    domain: "Web Development",
    level: "Beginner",
    duration: "8 hours",
    color: "#c45c26",
    description:
      "Learn Java’s clear structure: classes, types, control flow, and methods you can reuse.",
    lessons: [
      {
        id: "java-start",
        title: "Your first Java program",
        time: "18 min",
        content:
          "A Java program begins in a class. The main method is the entry point—the place the runtime starts running your instructions.",
        code: 'public class HelloPlavSky {\n  public static void main(String[] args) {\n    System.out.println("Welcome to Java");\n  }\n}',
        check: {
          question: "Which method is the starting point of a Java application?",
          choices: ["start()", "main()", "run()"],
          answer: 1,
          explanation:
            "The JVM looks for public static void main(String[] args).",
        },
      },
      {
        id: "java-types",
        title: "Variables and types",
        time: "22 min",
        content:
          "Java is statically typed. You declare a type so the compiler can catch mismatches early—int for whole numbers, boolean for true or false, String for text.",
        code: 'int lessons = 4;\nboolean ready = true;\nString title = "Java Fundamentals";',
        check: {
          question: "Which declaration stores a whole number?",
          choices: [
            'String count = "4";',
            "boolean count = true;",
            "int count = 4;",
          ],
          answer: 2,
          explanation: "int holds integer values.",
        },
      },
      {
        id: "java-control",
        title: "Decisions and loops",
        time: "24 min",
        content:
          "if statements choose a path. for and while loops repeat work. Keep conditions readable so the next reader can follow the flow.",
        code: 'for (int i = 1; i <= 3; i++) {\n  if (i == 2) {\n    System.out.println("Checkpoint");\n  }\n}',
        check: {
          question: "Which keyword repeats a block while a counter changes?",
          choices: ["for", "switch", "new"],
          answer: 0,
          explanation: "A for loop is a compact way to count through a range.",
        },
      },
      {
        id: "java-methods",
        title: "Methods that do one job",
        time: "26 min",
        content:
          "Methods group a useful action. Give them a clear name, pass in what they need, and return a result when the caller should receive a value.",
        code: "public static int square(int number) {\n  return number * number;\n}",
        check: {
          question: "What does return do in a Java method?",
          choices: [
            "Prints a value to the console",
            "Sends a value back to the caller",
            "Creates a new class",
          ],
          answer: 1,
          explanation: "return finishes the method and provides its result.",
        },
      },
    ],
  },
  {
    id: "cpp",
    title: "C++ for Game Development",
    domain: "Game Development",
    level: "Beginner",
    duration: "8 hours",
    color: "#2f6fed",
    description:
      "Build C++ foundations used in games: program structure, types, flow, and a simple update loop.",
    lessons: [
      {
        id: "cpp-start",
        title: "A C++ program’s shape",
        time: "18 min",
        content:
          "C++ programs typically include headers, then run from main. iostream gives you a simple way to write text while you learn the language.",
        code: '#include <iostream>\n\nint main() {\n  std::cout << "Ready, player one.\\n";\n  return 0;\n}',
        check: {
          question: "Where does a typical C++ program start running?",
          choices: ["iostream", "main()", "std::cout"],
          answer: 1,
          explanation: "Execution begins at main().",
        },
      },
      {
        id: "cpp-vars",
        title: "Numbers that describe a world",
        time: "20 min",
        content:
          "Games track values such as health, score, and position. C++ wants you to choose a type: int for counts, float or double for fractional positions.",
        code: "int health = 100;\nfloat speed = 4.5f;\nbool jumping = false;",
        check: {
          question: "Which type is a good fit for a whole-number score?",
          choices: ["bool", "int", "void"],
          answer: 1,
          explanation: "int stores whole numbers such as a score or health.",
        },
      },
      {
        id: "cpp-flow",
        title: "Rules of play with if and loops",
        time: "24 min",
        content:
          "Gameplay is a set of rules. Conditions decide what happens; loops keep the action going until a goal is met or the player stops.",
        code: 'if (health <= 0) {\n  std::cout << "Game over\\n";\n} else {\n  std::cout << "Keep going\\n";\n}',
        check: {
          question: "Which keyword starts an alternative branch?",
          choices: ["else", "include", "return"],
          answer: 0,
          explanation: "else runs when the if condition is false.",
        },
      },
      {
        id: "cpp-game-loop",
        title: "The idea of a game loop",
        time: "28 min",
        content:
          "Most games repeat three steps: read input, update the world, then present the result. A loop keeps those steps in motion until the session ends.",
        code: "bool running = true;\nwhile (running) {\n  // input -> update -> render\n  running = false; // end the demo loop\n}",
        check: {
          question: "What does a game loop repeat?",
          choices: [
            "Compiling the program",
            "Input, update, and render steps",
            "Only printing the score",
          ],
          answer: 1,
          explanation:
            "A game loop repeatedly handles input, updates state, and renders.",
        },
      },
    ],
  },
];

export const practiceQuestions = [
  {
    id: "p1",
    topic: "HTML",
    question: "Which tag creates a hyperlink?",
    choices: ["<a>", "<link>", "<href>"],
    answer: 0,
    explanation: "The anchor element, <a>, creates a hyperlink.",
  },
  {
    id: "p2",
    topic: "CSS",
    question: "Which CSS property changes text color?",
    choices: ["font-style", "color", "text-color"],
    answer: 1,
    explanation: "The color property controls text color.",
  },
  {
    id: "p3",
    topic: "JavaScript",
    question: 'What is the result of typeof "sky"?',
    choices: ["string", "text", "object"],
    answer: 0,
    explanation: "A quoted value is a string.",
  },
  {
    id: "p4",
    topic: "Python",
    question: "Which collection is ordered and mutable?",
    choices: ["tuple", "list", "set"],
    answer: 1,
    explanation: "Python lists are ordered and mutable.",
  },
  {
    id: "p5",
    topic: "Java",
    question: "Which keyword defines a class in Java?",
    choices: ["class", "struct", "object"],
    answer: 0,
    explanation: "Java types are declared with the class keyword.",
  },
  {
    id: "p6",
    topic: "C++",
    question: "Which header is commonly included for console output in C++?",
    choices: ["<stdio.h>", "<iostream>", "<console>"],
    answer: 1,
    explanation: "iostream provides std::cout for writing to the console.",
  },
];

export const PATH_DOMAINS = [
  "Web Development",
  "Game Development",
  "General Programming",
];

export const pathIcon = (id) => {
  if (id === "html-css") return "</>";
  if (id === "javascript") return "JS";
  if (id === "java") return "Jv";
  if (id === "cpp") return "C+";
  if (id === "python") return "Py";
  return (id || "?").slice(0, 2);
};

export const quizzes = paths.map((path, index) => ({
  id: `${path.id}-quiz`,
  pathId: path.id,
  title: `${path.title} Checkpoint`,
  difficulty: "Beginner",
  questions: path.lessons.slice(0, 3).map((lesson, i) => ({
    id: `q${index}${i}`,
    question: lesson.check.question,
    choices: lesson.check.choices,
    answer: lesson.check.answer,
    explanation: lesson.check.explanation,
  })),
}));
export const findPath = (id) => paths.find((p) => p.id === id);
export const findLesson = (pathId, lessonId) =>
  findPath(pathId)?.lessons.find((l) => l.id === lessonId);
