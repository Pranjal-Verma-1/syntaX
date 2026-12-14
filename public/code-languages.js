export const codeLanguages = {
  java: { label: "Java", extension: ".java", defaultName: "Main.java" },
  python: { label: "Python", extension: ".py", defaultName: "main.py" },
};

export function languageForFilename(name) {
  return /\.py$/i.test(name) ? "python" : "java";
}

export const earlyReturnExample = {
  id: "early-return",
  filename: "total.py",
  action: "suggest-fix",
  source: `def sum_values(values):
    total = 0
    for value in values:
        total += value
        return total


print(sum_values([10, 20, 30]))
`,
};
