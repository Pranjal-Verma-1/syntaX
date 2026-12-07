import { fixedSymbolExample, missingSymbolExample } from "./java-examples.js";

const typo = `<code>${missingSymbolExample.identifier}</code>`;
const name = `<code>${fixedSymbolExample.identifier}</code>`;
const output = fixedSymbolExample.output;

export const compilerExplanations = {
  en: {
    original: "Java can’t find the variable the program tries to print on line 4.",
    typo: `Line 4 uses ${typo}. The declared variable is named ${name}.`,
    fixed: `The variable names now match, so the program prints ${output}.`,
  },
  hinglish: {
    original: "Java ko line 4 par print kiya gaya variable nahi milta.",
    typo: `Line 4 par ${typo} likha hai. Declare kiye gaye variable ka naam ${name} hai.`,
    fixed: `Ab variable ke naam match karte hain, isliye program ${output} print karta hai.`,
  },
};
