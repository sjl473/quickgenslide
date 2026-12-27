import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { compileLatex, LatexCompileError, LatexInputError } from "./compiler.js";

const inputArgs = process.argv.slice(2);
const formatArg = inputArgs.find((arg) => arg.startsWith("--format="));
const positionalArgs = inputArgs.filter((arg) => arg !== formatArg);
const inputPath = resolve(positionalArgs[0] || "templates/main.md");
const outputPath = resolve(positionalArgs[1] || "output/slides.pdf");
const format = formatArg?.slice("--format=".length) || (/\.(md|markdown)$/i.test(inputPath) ? "markdown" : "latex");

if (!outputPath.toLowerCase().endsWith(".pdf")) {
  console.error("Output path must end in .pdf. PowerPoint output is not supported.");
  process.exitCode = 1;
} else {
  try {
    const [source, configText] = await Promise.all([
      readFile(inputPath, "utf8"),
      readFile(resolve("config.json"), "utf8").catch(() => JSON.stringify({ theme: "dark" })),
    ]);
    const config = JSON.parse(configText);
    const theme = process.env.THEME || (format === "resume" ? config.resumeTheme || "light" : config.theme || "dark");
    const startedAt = performance.now();
    const { pdf } = await compileLatex(source, { format, theme });
    await mkdir(dirname(outputPath), { recursive: true });
    await writeFile(outputPath, pdf);
    console.log(`PDF written to ${outputPath} (${pdf.length} bytes, ${Math.round(performance.now() - startedAt)} ms, format: ${format})`);
  } catch (error) {
    if (error instanceof LatexCompileError) {
      console.error(process.env.DEBUG ? (error.log || error.summary) : error.summary);
    } else if (error instanceof LatexInputError) {
      console.error(error.message);
    } else {
      console.error(error);
    }
    process.exitCode = 1;
  }
}
