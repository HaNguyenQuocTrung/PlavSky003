const codingPaths = [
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
    id: "programming-logic",
    title: "Programming Logic & Problem Solving",
    domain: "General Programming",
    level: "Beginner",
    duration: "3 hours",
    color: "#0f9f91",
    description: "Build the problem-solving habits behind every programming language: algorithms, conditions, loops, and decomposition.",
    lessons: [
      {
        id: "logic-algorithms",
        title: "Think in algorithms",
        time: "20 min",
        content: "An algorithm is a finite sequence of clear steps that solves a problem. Describe the input, the work, and the expected output before writing code.",
        code: "1. Read the two numbers\n2. Add them\n3. Display the sum",
        check: {
          question: "What should you identify before designing an algorithm?",
          choices: ["Input and expected output", "The editor theme", "The file extension"],
          answer: 0,
          explanation: "Knowing the input and expected output defines the problem you need to solve.",
        },
      },
      {
        id: "logic-pseudocode",
        title: "Write pseudocode",
        time: "22 min",
        content: "Pseudocode explains program steps in plain language. It helps you check the logic before committing to a specific programming language.",
        code: "INPUT score\nIF score >= 50\n  OUTPUT \"Pass\"\nELSE\n  OUTPUT \"Try again\"",
        check: {
          question: "Why use pseudocode?",
          choices: ["To replace all source code", "To plan logic without language syntax", "To make a program run faster"],
          answer: 1,
          explanation: "Pseudocode focuses on the steps and decisions rather than a language's exact syntax.",
        },
      },
      {
        id: "logic-conditions",
        title: "Make decisions with conditions",
        time: "25 min",
        content: "A condition evaluates to true or false. Use if and else branches to choose which action your program should take.",
        code: "const isMember = true;\nif (isMember) {\n  console.log(\"Welcome back\");\n} else {\n  console.log(\"Join us\");\n}",
        check: {
          question: "Which value can an if condition evaluate to?",
          choices: ["true or false", "Only text", "Only arrays"],
          answer: 0,
          explanation: "A condition is evaluated as a Boolean: true or false.",
        },
      },
      {
        id: "logic-loops",
        title: "Repeat work with loops",
        time: "25 min",
        content: "Loops repeat a block of instructions. Choose a loop when the same operation needs to run for a collection or until a condition changes.",
        code: "for (let step = 1; step <= 3; step += 1) {\n  console.log(`Step ${step}`);\n}",
        check: {
          question: "What controls when a while loop stops?",
          choices: ["Its condition becomes false", "The variable name", "The file closes"],
          answer: 0,
          explanation: "A while loop continues while its condition is true and stops when it becomes false.",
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
    id: "csharp",
    title: "C# for Game Development",
    domain: "Game Development",
    level: "Beginner",
    duration: "8 hours",
    color: "#2f6fed",
    description:
      "Build C# foundations used in games: program structure, types, flow, and a simple update loop.",
    lessons: [
      {
        id: "csharp-start",
        title: "Creating a player character",
        time: "18 min",
        content:
          "In game development, classes are used to represent objects such as players, enemies, and items. A class defines the properties and behaviors that an object can have.",
        code: 'using System;\n\nclass Player \n{\n    public string Name = "Hero";\n    public int Health = 100;\n}\nclass Program \n{\n    static void Main() \n    {\n        Console.WriteLine("Ready, player one.");\n    }\n}',
        check: {
          question: "Where does a typical C# program start running?",
          choices: ["Console.WriteLine", "Main()", "using System"],
          answer: 1,
          explanation: "Execution begins at Main().",
        },
      },
      {
        id: "csharp-vars",
        title: "Numbers that describe a world",
        time: "20 min",
        content:
          "Games track values such as health, score, and position. C# wants you to choose a type: int for counts, float or double for fractional positions.",
        code: "int health = 100;\nfloat speed = 4.5f;\nbool jumping = false;",
        check: {
          question: "Which type is a good fit for a whole-number score?",
          choices: ["bool", "int", "void"],
          answer: 1,
          explanation: "int stores whole numbers such as a score or health.",
        },
      },
      {
        id: "csharp-flow",
        title: "Rules of play with if and loops",
        time: "24 min",
        content:
          "Gameplay is a set of rules. Conditions decide what happens; loops keep the action going until a goal is met or the player stops.",
        code: 'if (health <= 0) {\n  Console.WriteLine("Game over");\n} else {\n  Console.WriteLine("Keep going");\n}',
        check: {
          question: "Which keyword starts an alternative branch?",
          choices: ["else", "using", "return"],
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
  {
    id: "csharp-gameplay",
    title: "C# Gameplay Basics",
    domain: "Game Development",
    level: "Beginner",
    duration: "2 hours",
    color: "#2f6fed",
    description:
      "Practice the C# classes, health, conditions, and methods used to build simple game mechanics.",
    quizQuestionCount: 4,
    lessons: [
      {
        id: "csharp-player-character",
        title: "Creating a player character",
        time: "18 min",
        content:
          "In game development, classes are used to represent objects such as players, enemies, and items. A class defines the properties and behaviors that an object can have.",
        code: 'using System;\n\nclass Player\n{\n    public string Name = "Hero";\n    public int Health = 100;\n}\n\nclass Program\n{\n    static void Main()\n    {\n        Player player = new Player();\n\n        Console.WriteLine(player.Name);\n        Console.WriteLine(player.Health);\n    }\n}',
        check: {
          question: "What does new Player() do in this program?",
          choices: [
            "Creates a new Player object",
            "Deletes the Player class",
            "Changes the player's health to zero",
          ],
          answer: 0,
          explanation:
            "The new keyword creates a new instance (object) of the Player class. The object contains the properties defined in the class, including Name and Health.",
        },
      },
      {
        id: "csharp-player-health",
        title: "Updating player health",
        time: "18 min",
        content:
          "In games, players can take damage when attacked by enemies. C# allows you to update a character's health using arithmetic operators.",
        code: 'using System;\n\nclass Program\n{\n    static void Main()\n    {\n        int playerHealth = 100;\n\n        playerHealth -= 25;\n\n        Console.WriteLine($"Player HP: {playerHealth}");\n    }\n}',
        check: {
          question: "What is the player's health after taking damage?",
          choices: ["100", "75", "125"],
          answer: 1,
          explanation:
            "The -= operator subtracts a value from the current variable. The player's health starts at 100, and taking 25 damage reduces it to 75.",
        },
      },
      {
        id: "csharp-game-over",
        title: "Detecting game over",
        time: "18 min",
        content:
          "Games often use conditional statements to check whether a player has lost all their health. An if-else statement allows the game to respond to different situations.",
        code: 'using System;\n\nclass Program\n{\n    static void Main()\n    {\n        int playerHealth = 0;\n\n        if (playerHealth <= 0)\n        {\n            Console.WriteLine("Game Over");\n        }\n        else\n        {\n            Console.WriteLine("Game Running");\n        }\n    }\n}',
        check: {
          question: "What will the program display?",
          choices: ["Game Running", "Player Alive", "Game Over"],
          answer: 2,
          explanation:
            "The condition playerHealth <= 0 checks whether the player's health is zero or lower. Since the initial health is 0, the condition is true, so the program displays \"Game Over\".",
        },
      },
      {
        id: "csharp-player-movement",
        title: "Moving a player with methods",
        time: "18 min",
        content:
          "Methods allow developers to organize reusable actions in a game. For example, a MoveRight() method can update the player's horizontal position.",
        code: 'using System;\n\nclass Player\n{\n    public int PositionX = 5;\n\n    public void MoveRight()\n    {\n        PositionX += 1;\n    }\n}\n\nclass Program\n{\n    static void Main()\n    {\n        Player player = new Player();\n\n        player.MoveRight();\n\n        Console.WriteLine(player.PositionX);\n    }\n}',
        check: {
          question:
            "What is the player's final X position after calling MoveRight()?",
          choices: ["4", "5", "6"],
          answer: 2,
          explanation:
            "The MoveRight() method increases PositionX by one. The initial position is 5, so after calling the method, the player's new X position becomes 6.",
        },
      },
    ],
  },
  {
    id: "typescript",
    title: "TypeScript Fundamentals",
    domain: "Web Development",
    level: "Beginner",
    duration: "7 hours",
    color: "#3178c6",
    description:
      "Add dependable types to JavaScript with annotations, interfaces, unions, and safe narrowing.",
    lessons: [
      {
        id: "ts-first-types",
        title: "Annotating values",
        time: "20 min",
        content:
          "Type annotations describe the values a variable or function can use. TypeScript checks those descriptions before JavaScript runs.",
        code: 'const course: string = "TypeScript";\nlet lessons: number = 4;\nconst ready: boolean = true;',
        check: {
          question: "Which type describes a whole-number lesson count?",
          choices: ["string", "number", "boolean"],
          answer: 1,
          explanation: "TypeScript uses number for numeric values.",
        },
      },
      {
        id: "ts-functions",
        title: "Typing function inputs and outputs",
        time: "24 min",
        content:
          "Annotate parameters to document what a function accepts. A return type makes its result clear to callers.",
        code: "function double(value: number): number {\n  return value * 2;\n}",
        check: {
          question: "Where does a parameter type annotation go?",
          choices: ["After the parameter name", "Before the function name", "After return"],
          answer: 0,
          explanation: "Write the parameter name followed by a colon and its type.",
        },
      },
      {
        id: "ts-interfaces",
        title: "Describing object shapes",
        time: "25 min",
        content:
          "Interfaces give names to object shapes. They help keep related data consistent as it passes between functions.",
        code: 'interface Lesson {\n  title: string;\n  minutes: number;\n}\nconst first: Lesson = { title: "Types", minutes: 20 };',
        check: {
          question: "What does an interface describe?",
          choices: ["An object shape", "A runtime loop", "A CSS rule"],
          answer: 0,
          explanation: "An interface describes the properties and types an object should have.",
        },
      },
      {
        id: "ts-unions",
        title: "Unions and safe narrowing",
        time: "28 min",
        content:
          "Union types allow a value to have a small set of possible types. Check which case you have before using type-specific operations.",
        code: 'function label(value: string | number) {\n  if (typeof value === "number") return value.toFixed(0);\n  return value.toUpperCase();\n}',
        check: {
          question: "Which operator separates alternatives in a union type?",
          choices: ["&", "|", "=>"],
          answer: 1,
          explanation: "The vertical bar combines alternative types.",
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
        title: "Player health and variables",
        time: "18 min",
        content:
          "Variables let you store information about a game character. In this example, playerHealth stores the player's current health points.",
        code: '#include <iostream>;\n\nint main() {\n  int playerHealth = 100;\n\n  std::cout << "Player HP: " << playerHealth <<;\n  return 0;\n}',
        check: {
          question: "What does playerHealth store?",
          choices: ["The player's health points", "The player's movement speed", "The player's level"],
          answer: 0,
          explanation: "playerHealth is an integer variable initialized with the value 100. It represents the amount of health the player currently has in the game.",
        },
      },
      {
        id: "cpp-vars",
        title: "Increasing the player score",
        time: "20 min",
        content:
          "In games, players often earn points by completing tasks or defeating enemies. The += operator makes it easy to increase a score.",
        code: "#include <iostream>\n\nint main() {\n  int score = 0;\n\n  score += 10;\n\n  std::cout << \"Score: \" << score <<;\n  return 0;\n}",
        check: {
          question: "What is the player's final score?",
          choices: ["0", "10", "100"],
          answer: 1,
          explanation: "The += operator adds the specified value to the variable.",
        },
      },
      {
        id: "cpp-flow",
        title: "Checking the game state",
        time: "24 min",
        content:
          "Games need to track whether they are running or finished. A Boolean variable stores either true or false to represent these states.",
        code: '#include <iostream>\n\nint main() {\n  bool isGameOver = false;\n\n  if (isGameOver) {\n      std::cout << "Game over" <<;\n  } else {\n      std::cout << "Game Running" <<;\n  }\n\n  return 0;\n}',
        check: {
          question: "What will the program display?",
          choices: ["Game over", "Game Running", "Nothing"],
          answer: 1,
          explanation: "isGameOver is initialized as false. Therefore, the if condition is not satisfied, and the program executes the else block, displaying \"Game Running\"",
        },
      },
      {
        id: "cpp-character-movement",
        title: "Moving a game character",
        time: "28 min",
        content:
          "A game character's position can be represented using variables. Increasing the X coordinate by one simulates moving the character one unit to the right.",
        code: "#include <iostream>\n\nint main() {\n  int playerX = 5;\n\n  playerX += 1;\n\n  std::cout << \"Player Position: \" << playerX;\n  return 0;\n}",
        check: {
          question: "What happens to playerX after executing playerX += 1?",
          choices: [
            "It decreases by 1",
            "It increases by 1",
            "It remains unchanged",
          ],
          answer: 1,
          explanation:
            "The += 1 operation increases the current value of playerX by one. Since the initial position is 5, the new position becomes 6.",
        },
      },
    ],
  },
  {
    id: "c",
    title: "C Programming Fundamentals",
    domain: "General Programming",
    level: "Beginner",
    duration: "8 hours",
    color: "#536878",
    description:
      "Learn C program structure, explicit data types, control flow, and reusable functions.",
    lessons: [
      {
        id: "c-program-structure",
        title: "The shape of a C program",
        time: "20 min",
        content:
          "A C program includes declarations and functions. Execution begins in main, which returns a status code to the operating system.",
        code: '#include <stdio.h>\n\nint main(void) {\n  printf("Hello, C!\\n");\n  return 0;\n}',
        check: {
          question: "Which function is the usual entry point of a C program?",
          choices: ["start()", "main()", "printf()"],
          answer: 1,
          explanation: "A hosted C program begins execution in main.",
        },
      },
      {
        id: "c-data-types",
        title: "Variables and data types",
        time: "22 min",
        content:
          "C asks you to choose a type for each variable. Types help determine how values are stored and which operations make sense.",
        code: 'int score = 12;\nchar initial = \'A\';\ndouble ratio = 0.75;',
        check: {
          question: "Which type is commonly used for a whole-number score?",
          choices: ["int", "char", "void"],
          answer: 0,
          explanation: "int represents integer values.",
        },
      },
      {
        id: "c-control-flow",
        title: "Conditions and loops",
        time: "25 min",
        content:
          "Conditions choose between actions, and loops repeat work. Braces make the boundaries of each control-flow block explicit.",
        code: 'for (int i = 0; i < 3; i++) {\n  if (i == 1) {\n    puts("middle");\n  }\n}',
        check: {
          question: "Which keyword begins a conditional branch in C?",
          choices: ["if", "when", "choose"],
          answer: 0,
          explanation: "C uses if to evaluate a condition.",
        },
      },
      {
        id: "c-functions-arrays",
        title: "Functions and arrays",
        time: "28 min",
        content:
          "Functions package work behind a clear signature. Arrays store sequences of one type, and their indexes begin at zero.",
        code: "int sum_first_two(const int values[2]) {\n  return values[0] + values[1];\n}",
        check: {
          question: "What is the index of the first element in a C array?",
          choices: ["0", "1", "-1"],
          answer: 0,
          explanation: "C arrays use zero-based indexing.",
        },
      },
    ],
  },
  {
    id: "csharp-fundamentals",
    title: "C# Fundamentals",
    domain: "Game Development",
    level: "Beginner",
    duration: "8 hours",
    color: "#7952b3",
    description:
      "Build a foundation in C# types, methods, classes, and collections for modern applications and games.",
    lessons: [
      {
        id: "csharp-values",
        title: "Values and variables",
        time: "20 min",
        content:
          "C# is statically typed, so variables have declared types. Use var when the initializer makes the type clear without hiding intent.",
        code: 'string course = "C#";\nint lessons = 4;\nbool ready = true;',
        check: {
          question: "Which type represents true or false?",
          choices: ["string", "bool", "int"],
          answer: 1,
          explanation: "bool stores Boolean values.",
        },
      },
      {
        id: "csharp-methods",
        title: "Methods and parameters",
        time: "24 min",
        content:
          "Methods name reusable behavior. Parameters make inputs explicit, while the return type tells callers what result to expect.",
        code: "static int Square(int number)\n{\n    return number * number;\n}",
        check: {
          question: "What does a method's return type describe?",
          choices: ["Its result", "Its file name", "Its access key"],
          answer: 0,
          explanation: "The return type specifies the value a method returns.",
        },
      },
      {
        id: "csharp-classes",
        title: "Classes and objects",
        time: "27 min",
        content:
          "A class groups data and behavior into a reusable type. Objects are instances of that type with their own values.",
        code: 'class Player\n{\n    public string Name { get; set; } = "Ari";\n}\nvar player = new Player();',
        check: {
          question: "What is an object created from a class?",
          choices: ["An instance", "A namespace", "A compiler"],
          answer: 0,
          explanation: "An object is an instance of a class.",
        },
      },
      {
        id: "csharp-collections",
        title: "Working with collections",
        time: "28 min",
        content:
          "Generic collections such as List<T> keep related values together while preserving type information.",
        code: 'var scores = new List<int> { 8, 10, 7 };\nscores.Add(9);\nint firstScore = scores[0];',
        check: {
          question: "What type of values can List<int> hold?",
          choices: ["Strings", "Integers", "Any object without a type"],
          answer: 1,
          explanation: "The int type argument makes this a list of integers.",
        },
      },
    ],
  },
  {
    id: "php",
    title: "PHP Fundamentals",
    domain: "Web Development",
    level: "Beginner",
    duration: "7 hours",
    color: "#777bb4",
    description:
      "Explore PHP syntax, arrays, functions, and the basics of rendering dynamic web content.",
    lessons: [
      {
        id: "php-first-script",
        title: "Your first PHP script",
        time: "18 min",
        content:
          "PHP code can be embedded in a web document. Variables begin with a dollar sign, and statements end with semicolons.",
        code: '<?php\n$name = "Ada";\necho "Hello, " . $name;\n?>',
        check: {
          question: "Which character begins a PHP variable name?",
          choices: ["$", "#", "@"],
          answer: 0,
          explanation: "PHP variables begin with the dollar sign.",
        },
      },
      {
        id: "php-arrays",
        title: "Arrays and key-value data",
        time: "22 min",
        content:
          "PHP arrays can hold ordered values or named key-value pairs. Choose the form that best matches the data you need to access.",
        code: "<?php\n$lesson = [\"title\" => \"Arrays\", \"minutes\" => 22];\necho $lesson[\"title\"];\n?>",
        check: {
          question: "How do you read the title in this associative array?",
          choices: ['$lesson["title"]', "$lesson.title", "$lesson->title"],
          answer: 0,
          explanation: "Use the key inside square brackets to read an array value.",
        },
      },
      {
        id: "php-functions",
        title: "Functions and return values",
        time: "25 min",
        content:
          "Functions gather reusable logic. Pass values as parameters and return a result when another part of the program needs it.",
        code: "<?php\nfunction doubleValue(int $value): int {\n    return $value * 2;\n}\n?>",
        check: {
          question: "Which keyword sends a function result back?",
          choices: ["echo", "return", "global"],
          answer: 1,
          explanation: "return provides the function result to its caller.",
        },
      },
      {
        id: "php-templates",
        title: "Rendering dynamic HTML",
        time: "27 min",
        content:
          "PHP can place computed values into HTML. Escape output that may contain user-provided text before rendering it into a page.",
        code: '<?php\n$title = "Learning paths";\necho "<h1>" . htmlspecialchars($title, ENT_QUOTES, "UTF-8") . "</h1>";\n?>',
        check: {
          question: "Why escape text before placing it in HTML?",
          choices: [
            "To safely render special characters",
            "To change the PHP variable type",
            "To load a stylesheet",
          ],
          answer: 0,
          explanation: "HTML escaping prevents special characters from being interpreted as markup.",
        },
      },
    ],
  },
  {
    id: "go",
    title: "Go Fundamentals",
    domain: "General Programming",
    level: "Beginner",
    duration: "7 hours",
    color: "#00add8",
    description:
      "Learn Go program structure, explicit values, functions, and the building blocks of structured data.",
    lessons: [
      {
        id: "go-program",
        title: "Packages and program entry",
        time: "18 min",
        content:
          "Every Go source file belongs to a package. An executable program uses package main and starts in its main function.",
        code: 'package main\n\nimport "fmt"\n\nfunc main() {\n    fmt.Println("Hello, Go!")\n}',
        check: {
          question: "Which package name is used by an executable Go program?",
          choices: ["main", "start", "console"],
          answer: 0,
          explanation: "Executable Go programs use package main.",
        },
      },
      {
        id: "go-types",
        title: "Variables and types",
        time: "22 min",
        content:
          "Go uses explicit static types, with short declarations available inside functions. A value's type guides which operations are valid.",
        code: 'course := "Go"\nlessons := 4\nready := true',
        check: {
          question: "Which operator is used for a short variable declaration?",
          choices: [":=", "->", "=="],
          answer: 0,
          explanation: "Go uses := to declare and initialize a local variable.",
        },
      },
      {
        id: "go-functions",
        title: "Functions and multiple results",
        time: "25 min",
        content:
          "Functions make behavior reusable. Go functions can return more than one value, often pairing a result with an error.",
        code: 'func divide(a, b float64) (float64, bool) {\n    if b == 0 {\n        return 0, false\n    }\n    return a / b, true\n}',
        check: {
          question: "Can a Go function return multiple values?",
          choices: ["Yes", "No", "Only from main"],
          answer: 0,
          explanation: "A Go function can declare and return multiple results.",
        },
      },
      {
        id: "go-structs",
        title: "Structs and methods",
        time: "28 min",
        content:
          "Structs group related fields into a data type. Methods attach behavior to a type through a receiver.",
        code: 'type Lesson struct {\n    Title string\n    Minutes int\n}\n\nfunc (l Lesson) Label() string {\n    return l.Title\n}',
        check: {
          question: "What does a struct group together?",
          choices: ["Related fields", "Only package imports", "Loop conditions"],
          answer: 0,
          explanation: "A struct combines named fields into one composite value.",
        },
      },
    ],
  },
  {
    id: "ruby",
    title: "Ruby Fundamentals",
    domain: "General Programming",
    level: "Beginner",
    duration: "7 hours",
    color: "#cc342d",
    description:
      "Get comfortable with Ruby values, collections, methods, and expressive blocks.",
    lessons: [
      {
        id: "ruby-values",
        title: "Values and variables",
        time: "18 min",
        content:
          "Ruby lets you work directly with objects and keeps basic assignments concise. Use clear names to make a small script easy to read.",
        code: 'course = "Ruby"\nlessons = 4\nready = true\nputs "Welcome to #{course}"',
        check: {
          question: "Which keyword displays a line of text in Ruby?",
          choices: ["puts", "echo", "printline"],
          answer: 0,
          explanation: "puts writes a value followed by a newline.",
        },
      },
      {
        id: "ruby-collections",
        title: "Arrays and hashes",
        time: "22 min",
        content:
          "Arrays hold ordered values, while hashes map keys to values. Use the collection that fits how you want to find information.",
        code: 'lessons = ["Values", "Methods"]\ncourse = { title: "Ruby", count: lessons.length }\nputs course[:title]',
        check: {
          question: "Which collection maps keys to values?",
          choices: ["Array", "Hash", "Range"],
          answer: 1,
          explanation: "A Hash stores values associated with keys.",
        },
      },
      {
        id: "ruby-methods",
        title: "Methods and arguments",
        time: "25 min",
        content:
          "Methods name reusable behavior. Arguments let a caller provide the values a method needs to do its work.",
        code: "def greet(name)\n  \"Hello, #{name}!\"\nend\n\nputs greet(\"Ada\")",
        check: {
          question: "Which keyword begins a Ruby method definition?",
          choices: ["def", "function", "method"],
          answer: 0,
          explanation: "Ruby uses def to define a method.",
        },
      },
      {
        id: "ruby-blocks",
        title: "Blocks and iteration",
        time: "27 min",
        content:
          "Blocks pass a piece of behavior to a method. Enumerable methods such as each apply that behavior to collection items.",
        code: 'lessons = ["Values", "Methods"]\nlessons.each do |lesson|\n  puts lesson\nend',
        check: {
          question: "What does each do for an array?",
          choices: [
            "Visits its elements",
            "Sorts the source file",
            "Changes every value into a class",
          ],
          answer: 0,
          explanation: "each invokes its block for every element in the collection.",
        },
      },
    ],
  },
  {
    id: "swift",
    title: "Swift Fundamentals",
    domain: "Mobile Development",
    level: "Beginner",
    duration: "8 hours",
    color: "#f05138",
    description:
      "Learn Swift values, optionals, structured data, and collections used across Apple platforms.",
    lessons: [
      {
        id: "swift-values",
        title: "Constants, variables, and types",
        time: "20 min",
        content:
          "Swift uses let for values that do not change and var for values that do. Type inference keeps simple declarations concise.",
        code: 'let course = "Swift"\nvar lessons = 4\nlessons += 1',
        check: {
          question: "Which keyword declares a value that cannot be reassigned?",
          choices: ["var", "let", "func"],
          answer: 1,
          explanation: "Use let for a constant binding.",
        },
      },
      {
        id: "swift-optionals",
        title: "Understanding optionals",
        time: "24 min",
        content:
          "An optional represents either a value or no value. Safely unwrap it with conditional binding before using the contained value.",
        code: 'let nickname: String? = "Ari"\nif let name = nickname {\n    print("Hello, \\(name)")\n}',
        check: {
          question: "What does the question mark mean in String??",
          choices: [
            "The value is optional",
            "The value is a Boolean",
            "The value is immutable",
          ],
          answer: 0,
          explanation: "String? is an optional String that may contain no value.",
        },
      },
      {
        id: "swift-structs",
        title: "Structs and properties",
        time: "26 min",
        content:
          "Structs define custom value types. Properties describe their data, and an initializer can provide starting values.",
        code: 'struct Lesson {\n    let title: String\n    let minutes: Int\n}\nlet first = Lesson(title: "Types", minutes: 20)',
        check: {
          question: "What do properties describe on a struct?",
          choices: ["Its stored data", "Its import path", "Its compiler version"],
          answer: 0,
          explanation: "Properties store or compute information associated with a value.",
        },
      },
      {
        id: "swift-collections",
        title: "Arrays and iteration",
        time: "28 min",
        content:
          "Swift arrays store ordered values of one type. Iterate through them to work with each element in a readable way.",
        code: 'let topics = ["Values", "Optionals"]\nfor topic in topics {\n    print(topic)\n}',
        check: {
          question: "What kind of order does an array preserve?",
          choices: ["Insertion order", "Alphabetical order only", "No order"],
          answer: 0,
          explanation: "An array preserves the order of its elements.",
        },
      },
    ],
  },
  {
    id: "terminal",
    title: "Terminal & Git Essentials",
    domain: "General Programming",
    level: "Beginner",
    duration: "2 hours",
    color: "#263238",
    description:
      "Learn essential command-line navigation and file operations in a safe, interactive simulated terminal.",
    lessons: [
      {
        id: "terminal-navigation",
        title: "Your terminal and current location",
        time: "25 min",
        content:
          "A terminal accepts commands as text. pwd prints your current directory, while ls lists the files and folders there. This practice terminal uses a virtual workspace and never accesses your device.",
        code: "pwd\nls",
        terminalExercises: [
          {
            id: "print-location",
            prompt: "Print your current directory with pwd.",
            command: "pwd",
            expected: "/home/learner",
            verify: "output",
            success: "Correct. pwd shows the current directory.",
          },
          {
            id: "list-workspace",
            prompt: "List the contents of your workspace with ls.",
            command: "ls",
            expected: "projects/\nREADME.txt",
            verify: "output",
            success: "Correct. ls lists the workspace entries.",
          },
        ],
        check: {
          question: "Which command prints your current directory?",
          choices: ["pwd", "ls", "cat"],
          answer: 0,
          explanation: "pwd prints the current working directory.",
        },
      },
      {
        id: "terminal-directories",
        title: "Move between directories",
        time: "30 min",
        content:
          "Use cd followed by a directory name to move into it. Use cd .. to move up one level. Confirm each location with pwd.",
        code: "cd projects\npwd\ncd ..",
        terminalExercises: [
          {
            id: "enter-projects",
            prompt: "Move into the projects directory.",
            command: "cd projects",
            expected: "/home/learner/projects",
            verify: "cwd",
            success: "Correct. You are now in the projects directory.",
          },
          {
            id: "move-up",
            prompt: "Return to your home directory with cd ..",
            command: "cd ..",
            expected: "/home/learner",
            verify: "cwd",
            success: "Correct. cd .. moved up one directory.",
          },
        ],
        check: {
          question: "Which command moves up one directory?",
          choices: ["cd ..", "pwd ..", "ls .."],
          answer: 0,
          explanation: "cd .. changes the current directory to its parent.",
        },
      },
      {
        id: "terminal-create-files",
        title: "Create directories and files",
        time: "30 min",
        content:
          "mkdir creates a directory, and touch creates an empty file. In this simulator, the parent directory must already exist.",
        code: "mkdir practice\ntouch practice/notes.txt\nls practice",
        terminalExercises: [
          {
            id: "make-practice-folder",
            prompt: "Create a directory named practice.",
            command: "mkdir practice",
            expected: "/home/learner/practice",
            verify: "directory",
            success: "Correct. The practice directory now exists.",
          },
          {
            id: "make-notes-file",
            prompt: "Create practice/notes.txt with touch.",
            command: "touch practice/notes.txt",
            expected: "/home/learner/practice/notes.txt",
            verify: "file",
            success: "Correct. notes.txt now exists in practice.",
          },
        ],
        check: {
          question: "Which command creates a new directory?",
          choices: ["touch", "mkdir", "cat"],
          answer: 1,
          explanation: "mkdir creates a directory in the virtual workspace.",
        },
      },
      {
        id: "terminal-read-remove",
        title: "Read and remove files",
        time: "35 min",
        content:
          "cat displays a file's contents. rm removes a file from the virtual workspace. This simulator only permits removing files, not directories.",
        code: "cat README.txt\nrm projects/draft.txt\nls projects",
        terminalExercises: [
          {
            id: "read-readme",
            prompt: "Read README.txt with cat.",
            command: "cat README.txt",
            expected: "Welcome to your virtual workspace.",
            verify: "output",
            success: "Correct. cat displayed the file contents.",
          },
          {
            id: "remove-draft",
            prompt: "Remove projects/draft.txt with rm.",
            command: "rm projects/draft.txt",
            expected: "/home/learner/projects/draft.txt",
            verify: "missing-file",
            success: "Correct. The draft file was removed from the virtual workspace.",
          },
        ],
        check: {
          question: "Which command displays the contents of a file?",
          choices: ["rm", "cd", "cat"],
          answer: 2,
          explanation: "cat prints a file's contents to the terminal.",
        },
      },
      {
        id: "git-first-commit",
        title: "Track your work with Git",
        time: "30 min",
        content: "Git records project changes as commits. Start a repository, inspect changed files, stage the work you want to save, then create a commit with a clear message.",
        code: "git init\ngit status\ngit add README.md\ngit commit -m \"Add project notes\"",
        check: {
          question: "Which command records staged changes in the repository history?",
          choices: ["git status", "git commit", "git init"],
          answer: 1,
          explanation: "git commit creates a snapshot from the changes currently staged in the index.",
        },
      },
    ],
  },
];

const vietnameseLessonNotes = {
  "html-foundations": "HTML tạo cấu trúc và ý nghĩa cho trang web. Hãy dùng các thẻ ngữ nghĩa để trình duyệt và người đọc hiểu vai trò của từng phần.",
  "css-selectors": "Bộ chọn CSS xác định phần tử cần tạo kiểu. Cascade quyết định quy tắc nào được áp dụng khi nhiều quy tắc cùng khớp.",
  "layout-flexbox": "Flexbox sắp xếp các phần tử theo một trục. Thuộc tính justify-content căn chỉnh theo trục chính, còn align-items căn chỉnh theo trục phụ.",
  "responsive-css": "Thiết kế responsive giúp giao diện thích nghi với nhiều kích thước màn hình. Hãy ưu tiên bố cục linh hoạt rồi bổ sung media query khi cần.",
  "js-values": "Biến đặt tên cho dữ liệu. Dùng const khi không cần gán lại biến và let khi giá trị sẽ thay đổi.",
  "js-conditions": "Câu lệnh điều kiện cho phép chương trình chọn hướng xử lý. if chạy khi điều kiện đúng và else xử lý trường hợp còn lại.",
  "js-functions": "Hàm gom một thao tác thành phần có thể tái sử dụng. Tham số nhận dữ liệu đầu vào và return trả kết quả cho nơi gọi hàm.",
  "js-arrays": "Mảng lưu nhiều giá trị theo thứ tự. map tạo mảng mới bằng cách biến đổi từng phần tử của mảng ban đầu.",
  "logic-algorithms": "Thuật toán là chuỗi bước hữu hạn, rõ ràng để giải quyết một vấn đề. Trước khi viết code, hãy xác định dữ liệu đầu vào, cách xử lý và kết quả mong đợi.",
  "logic-pseudocode": "Mã giả mô tả các bước bằng ngôn ngữ gần gũi, không phụ thuộc cú pháp của một ngôn ngữ lập trình cụ thể.",
  "logic-conditions": "Điều kiện cho kết quả đúng hoặc sai. Dùng if và else để chương trình thực hiện hành động phù hợp với kết quả đó.",
  "logic-loops": "Vòng lặp thực hiện lại một nhóm lệnh. Chọn vòng lặp khi cần xử lý từng phần tử hoặc lặp cho đến khi điều kiện thay đổi.",
  "terminal-navigation": "Terminal nhận lệnh dưới dạng văn bản. pwd hiển thị thư mục hiện tại, còn ls liệt kê tệp và thư mục. Bài thực hành sử dụng môi trường mô phỏng an toàn.",
  "terminal-directories": "Dùng cd kèm tên thư mục để di chuyển vào bên trong. Lệnh cd .. quay lại thư mục cha; dùng pwd để kiểm tra vị trí hiện tại.",
  "terminal-create-files": "mkdir tạo thư mục mới, còn touch tạo tệp rỗng. Trong môi trường mô phỏng, thư mục cha phải tồn tại trước.",
  "terminal-read-remove": "cat hiển thị nội dung tệp. rm xóa tệp trong môi trường mô phỏng; bài thực hành này không cho phép xóa thư mục.",
  "git-first-commit": "Git lưu lại lịch sử thay đổi của dự án. Hãy khởi tạo repository, kiểm tra trạng thái, đưa tệp vào staging rồi tạo commit với thông điệp rõ ràng.",
};

const practiceQuestionBank = [
  { id: "p1", topic: "HTML", question: "Which tag creates a hyperlink?", choices: ["<a>", "<link>", "<href>"], answer: 0, explanation: "The anchor element, <a>, creates a hyperlink." },
  { id: "p2", topic: "CSS", question: "Which CSS property changes text color?", choices: ["font-style", "color", "text-color"], answer: 1, explanation: "The color property controls text color." },
  { id: "p3", topic: "JavaScript", question: 'What is the result of typeof "sky"?', choices: ["string", "text", "object"], answer: 0, explanation: "A quoted value is a string." },
  { id: "p4", topic: "Python", question: "Which collection is ordered and mutable?", choices: ["tuple", "list", "set"], answer: 1, explanation: "Python lists are ordered and mutable." },
  { id: "p5", topic: "Java", question: "Which keyword defines a class in Java?", choices: ["class", "struct", "object"], answer: 0, explanation: "Java types are declared with the class keyword." },
  { id: "p6", topic: "C#", question: "Which namespace is commonly included for console output in C#?", choices: ["System.IO", "System.Console", "System.Text"], answer: 1, explanation: "System.Console provides Console.WriteLine for writing to the console." },
];

const pathDomains = [
  ...new Set(codingPaths.map((path) => path.domain)),
];

const ensureFourDistinctChoices = (choices) => {
  const result = [...new Set(choices)];
  for (const fallback of ["None of the above", "All of the above", "Not enough information"]) {
    if (result.length >= 4) break;
    if (!result.includes(fallback)) result.push(fallback);
  }
  return result;
};

const paths = codingPaths.map((path) => ({
  ...path,
  lessons: path.lessons.map((lesson) => ({
    ...lesson,
    contentVi: vietnameseLessonNotes[lesson.id] || "",
    check: {
      ...lesson.check,
      choices: ensureFourDistinctChoices(lesson.check.choices),
      choicesVi: ensureFourDistinctChoices(lesson.check.choicesVi || lesson.check.choices),
    },
  })),
}));
const practiceQuestions = practiceQuestionBank.map((question) => ({
  ...question,
  choices: ensureFourDistinctChoices(question.choices),
}));
const PATH_DOMAINS = pathDomains;

export const pathIcon = (id) => {
  if (id === "html-css") return "</>";
  if (id === "terminal") return ">_";
  if (id === "javascript") return "JS";
  if (id === "java") return "Jv";
  if (id === "csharp") return "CS";
  if (id === "cpp") return "C+";
  if (id === "python") return "Py";
  return (id || "?").slice(0, 2);
};

export { paths, practiceQuestions, PATH_DOMAINS };

export const quizzes = paths.map((path, index) => ({
  id: `${path.id}-quiz`,
  pathId: path.id,
  title: `${path.title} Checkpoint`,
  difficulty: "Beginner",
  questions: path.lessons
    .slice(0, path.quizQuestionCount ?? 3)
    .map((lesson, i) => ({
      id: `q${index}${i}`,
      lessonId: lesson.id,
      question: lesson.check.question,
      choices: lesson.check.choices,
      answer: lesson.check.answer,
      explanation: lesson.check.explanation,
    })),
}));
export const findPath = (id) =>
  paths.find((p) => p.id === id);
export const findLesson = (pathId, lessonId) =>
  findPath(pathId)?.lessons.find((l) => l.id === lessonId);
