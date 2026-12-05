function loopExample(id, operator, action) {
  return {
    id,
    operator,
    action,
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
export const javaLoopExamples = new Map([
  [buggyLoop.id, buggyLoop],
  [fixedLoop.id, fixedLoop],
]);
