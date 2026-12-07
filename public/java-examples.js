const greetingNames = ["Ada", "Linus"];
const greetingPrefix = "Hello, ";

export const greetingExample = {
  names: greetingNames,
  prefix: greetingPrefix,
  source: `public class Main {
  public static void main(String[] args) {
    String[] names = {${greetingNames.map((name) => JSON.stringify(name)).join(", ")}};

    for (String name : names) {
      System.out.println(${JSON.stringify(greetingPrefix)} + name);
    }
  }
}`,
};

function loopExample(id, operator, action) {
  return {
    id,
    operator,
    action,
    filename: "Main.java",
    source: `public class Main {
  public static void main(String[] args) {
    String[] names = {"Ada", "Linus"};
    for (int i = 0;
         i ${operator} names.length; i++) {
      System.out.println(names[i]);
    }
  }
}`,
  };
}

export const buggyLoop = loopExample("loop-bug", "<=", "find-bug");
export const fixedLoop = loopExample("loop-fix", "<", "explain");
function marksExample(id, action, fixed) {
  const totalMarks = 17;
  const subjects = 2;
  const statements = [
    `int totalMarks = ${totalMarks};`,
    `int subjects = ${subjects};`,
    `double average = ${fixed ? "(double) " : ""}totalMarks / subjects;`,
    "System.out.println(average);",
  ];
  const value = fixed ? totalMarks / subjects : Math.trunc(totalMarks / subjects);
  return {
    id,
    action,
    filename: "Marks.java",
    statements,
    output: value.toFixed(1),
    source: `public class Marks {
  public static void main(String[] args) {
${statements.map((line) => "    " + line).join("\n")}
  }
}`,
  };
}

export const originalMarks = marksExample("marks-bug", "suggest-fix", false);
export const fixedMarks = marksExample("marks-fix", "explain", true);

const markValue = 17;
const declaredMark = "totalMarks";
const undeclaredMark = "totalMark";

function symbolSource(identifier) {
  return `public class Marks {
  public static void main(String[] args) {
    int ${declaredMark} = ${markValue};
    System.out.println(${identifier});
  }
}
`;
}

export const missingSymbolExample = {
  id: "missing-symbol",
  action: "suggest-fix",
  filename: "Marks.java",
  identifier: undeclaredMark,
  description: "Java can’t find the variable this program tries to print.",
  source: symbolSource(undeclaredMark),
  // Captured from OpenJDK javac with Marks.java as a relative input.
  diagnostic: `Marks.java:4: error: cannot find symbol
    System.out.println(${undeclaredMark});
                       ^
  symbol:   variable ${undeclaredMark}
  location: class Marks
1 error
`,
};

export const fixedSymbolExample = {
  id: "missing-symbol-fix",
  action: "explain",
  filename: missingSymbolExample.filename,
  identifier: declaredMark,
  description: "Correcting the variable name lets Java print its value.",
  source: symbolSource(declaredMark),
  output: String(markValue),
};

export const javaExamples = new Map(
  [buggyLoop, fixedLoop, originalMarks, fixedMarks, missingSymbolExample, fixedSymbolExample]
    .map((example) => [example.id, example]),
);
