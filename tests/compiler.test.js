import test from "node:test";
import assert from "node:assert/strict";
import {
  LatexInputError,
  MAX_SOURCE_BYTES,
  summarizeLatexLog,
  validateLatexSource,
  validateMarkdownSource,
} from "../src/compiler.js";

const validSource = "\\documentclass{beamer}\\begin{document}Hello\\end{document}";

test("accepts a complete LaTeX document", () => {
  assert.doesNotThrow(() => validateLatexSource(validSource));
});

test("accepts document class options", () => {
  assert.doesNotThrow(() => validateLatexSource(validSource.replace("{beamer}", "[aspectratio=169]{beamer}")));
});

test("accepts GitHub Flavored Markdown without requiring LaTeX markup", () => {
  assert.doesNotThrow(() => validateMarkdownSource("# Results\n\n| A | B |\n| - | - |\n| 1 | 2 |"));
});

test("rejects empty or non-string source documents", () => {
  assert.throws(() => validateLatexSource(""), LatexInputError);
  assert.throws(() => validateLatexSource(null), LatexInputError);
  assert.throws(() => validateMarkdownSource(""), LatexInputError);
  assert.throws(() => validateMarkdownSource(null), LatexInputError);
});

test("rejects an incomplete document", () => {
  assert.throws(() => validateLatexSource("Hello"), /documentclass/);
  assert.throws(() => validateLatexSource("\\documentclass{beamer}"), /begin\{document\}/);
});

test("rejects sources above the byte limit", () => {
  const source = validSource.replace("Hello", "a".repeat(MAX_SOURCE_BYTES));
  assert.throws(() => validateLatexSource(source), /256 KB/);
});

test("extracts useful errors from a TeX log", () => {
  const log = "some output\n./main.tex:18: Undefined control sequence.\nl.18 \\badcommand\n! Emergency stop.\nsome output";
  const summary = summarizeLatexLog(log);
  assert.match(summary, /main\.tex:18/);
  assert.match(summary, /Emergency stop/);
  assert.doesNotMatch(summary, /some output/);
});

test("extracts package errors from a theme file", () => {
  const summary = summarizeLatexLog("output\n./ibmdeck.sty:186: LaTeX Error: Command already defined.\nl.186 example");
  assert.match(summary, /ibmdeck\.sty:186/);
});

test("falls back to the final log lines", () => {
  assert.equal(summarizeLatexLog("first\nlast"), "first\nlast");
});
