import { buggyLoop, fixedLoop } from "./java-examples.js";

export const traceNames = buggyLoop.names;
export const traceException = "ArrayIndexOutOfBoundsException";
export const traceIterations = ["first", "second", "crash"];
export const lastTraceStep = traceNames.length;
export const traceStates = {
  ...Object.fromEntries(traceIterations.map((id, step) => [id, { mode: "trace", step }])),
  bug: { mode: "bug", step: lastTraceStep },
  fix: { mode: "fix", step: lastTraceStep },
};

export function traceView(mode, step) {
  const findingBug = mode === "bug";
  const fixed = mode === "fix";
  const ended = step === lastTraceStep;
  const crashed = ended && !fixed;
  return {
    mode, step, findingBug, fixed, ended, crashed,
    cellState: ended ? (crashed ? "error" : "stopped") : "reading",
    example: fixed ? fixedLoop : buggyLoop,
    output: traceNames.slice(0, step + 1).join("\n"),
  };
}

export function traceExplanation({ step, findingBug, fixed, ended, crashed }, language) {
  const length = lastTraceStep;
  const name = traceNames[step];
  const hinglish = language === "hinglish";
  if (findingBug) {
    return hinglish ? {
      context: `Off-by-one error · i = ${step}`,
      title: "Loop ek baar zyada chalta hai",
      text: `Array ki length ${length} hai, toh valid indices 0 aur 1 hain. <= ki wajah se i = ${step} par condition true hai. Exception tab aata hai jab Java names[${step}] padhta hai.`,
    } : {
      context: `Off-by-one error · i = ${step}`,
      title: "The loop goes one step too far",
      text: `An array of length ${length} has valid indices 0 and 1. The <= condition allows i = ${step}. The exception occurs when Java reads names[${step}].`,
    };
  }
  if (fixed && ended) {
    return hinglish ? {
      context: `Sahi condition · i = ${step}`,
      title: `${step} < ${length} false hai. Loop ruk jaata hai.`,
      text: `Dono naam pehle hi print ho chuke hain. Condition ${step} < ${length} false hai, isliye Java names[${step}] kabhi nahi padhta.`,
    } : {
      context: `Corrected condition · i = ${step}`,
      title: `${step} < ${length} is false. Loop ends.`,
      text: `Both names printed successfully. Since ${step} < ${length} is false, Java never reads names[${step}].`,
    };
  }
  const condition = `${step} ${fixed ? fixedLoop.operator : buggyLoop.operator} ${length}`;
  return hinglish ? {
    context: `Iteration ${step + 1} · i = ${step}`,
    title: crashed ? "Array access par exception aata hai" : `${name} print hota hai`,
    text: crashed
      ? `i ki value ${step} hai. Condition ${condition} abhi bhi true hai, lekin names[${step}] padhte hi ${traceException} aata hai.`
      : `Condition ${condition} true hai. Phir Java names[${step}] padhta hai aur ${name} print karta hai.`,
  } : {
    context: `Iteration ${step + 1} · i = ${step}`,
    title: crashed ? "The array access throws" : `Printing ${name}`,
    text: crashed
      ? `The condition ${condition} is still true. Reading names[${step}] then throws ${traceException} before a third name can print.`
      : `The condition ${condition} is true. Java then reads names[${step}] and prints ${name}.`,
  };
}
