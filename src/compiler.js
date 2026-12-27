import { spawn } from "node:child_process";
import { cp, copyFile, mkdtemp, mkdir, open, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { convertMarkdownToLatex } from "./markdown.js";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

export const MAX_SOURCE_BYTES = 256 * 1024;
export const MAX_PDF_BYTES = 25 * 1024 * 1024;
const MAX_LOG_TAIL_BYTES = 1024 * 1024;
const MAX_PROCESS_OUTPUT_BYTES = 3 * 1024 * 1024;

export class LatexInputError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.name = "LatexInputError";
    this.statusCode = statusCode;
  }
}

export class LatexCompileError extends Error {
  constructor(log) {
    super("LaTeX compilation failed");
    this.name = "LatexCompileError";
    this.statusCode = 422;
    this.log = log.slice(-30000);
    this.summary = summarizeLatexLog(log);
  }
}

export function validateLatexSource(source) {
  if (typeof source !== "string" || source.trim().length === 0) {
    throw new LatexInputError("The LaTeX source must be a non-empty string.");
  }
  if (Buffer.byteLength(source, "utf8") > MAX_SOURCE_BYTES) {
    throw new LatexInputError("The LaTeX source exceeds the 256 KB limit.", 413);
  }
  if (!/\\documentclass(?:\s*\[[^\]]*\])?\s*\{[^}]+\}/.test(source)) {
    throw new LatexInputError("Missing a valid \\documentclass declaration.");
  }
  if (!/\\begin\s*\{document\}/.test(source) || !/\\end\s*\{document\}/.test(source)) {
    throw new LatexInputError("The source must contain \\begin{document} and \\end{document}.");
  }
}

export function validateMarkdownSource(source) {
  if (typeof source !== "string" || source.trim().length === 0) {
    throw new LatexInputError("The Markdown source must be a non-empty string.");
  }
  if (Buffer.byteLength(source, "utf8") > MAX_SOURCE_BYTES) {
    throw new LatexInputError("The Markdown source exceeds the 256 KB limit.", 413);
  }
}

export function summarizeLatexLog(log) {
  const lines = log.replace(/\r/g, "").split("\n");
  const matches = lines.filter((line) =>
    /^!/.test(line) ||
    /^(?:\.\/)?[\w.-]+\.(?:tex|sty|cls):\d+:/.test(line) ||
    /(?:Emergency stop|Fatal error|Undefined control sequence)/.test(line)
  );

  if (matches.length === 0) {
    return lines.filter(Boolean).slice(-8).join("\n") || "Unknown LaTeX error.";
  }
  return [...new Set(matches)].slice(0, 12).join("\n");
}

function appendOutput(current, chunk) {
  return `${current}${chunk.toString("utf8")}`.slice(-MAX_PROCESS_OUTPUT_BYTES);
}

function runLatexmk(workdir, outputDir, timeoutMs) {
  const latexmkArgs = [
    "-xelatex",
    "-interaction=nonstopmode",
    "-halt-on-error",
    "-file-line-error",
    "-no-shell-escape",
    `-outdir=${outputDir}`,
    "main.tex",
  ];
  const useResourceLimits = process.platform === "linux";
  const command = useResourceLimits ? "prlimit" : "latexmk";
  const args = useResourceLimits
    ? [
        "--as=1073741824",
        "--fsize=52428800",
        `--cpu=${Math.ceil(timeoutMs / 1000) + 5}`,
        "--",
        "latexmk",
        ...latexmkArgs,
      ]
    : latexmkArgs;

  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: workdir,
      detached: process.platform !== "win32",
      stdio: ["ignore", "pipe", "pipe"],
      env: {
        ...process.env,
        HOME: workdir,
        TEXMFVAR: join(workdir, "texmf-var"),
        TEXMFCONFIG: join(workdir, "texmf-config"),
        openin_any: "p",
        openout_any: "p",
        max_print_line: "180",
      },
    });

    let stdout = "";
    let stderr = "";
    let outputBytes = 0;
    let timedOut = false;
    let outputLimited = false;
    let settled = false;

    const killProcessGroup = () => {
      if (!child.pid) return;
      try {
        if (process.platform === "win32") {
          child.kill("SIGKILL");
        } else {
          process.kill(-child.pid, "SIGKILL");
        }
      } catch (error) {
        if (error.code !== "ESRCH") console.error("Could not stop the LaTeX process group:", error.message);
      }
    };

    const timer = setTimeout(() => {
      timedOut = true;
      killProcessGroup();
    }, timeoutMs);

    const finish = (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (error) {
        error.stdout = stdout;
        error.stderr = stderr;
        reject(error);
      } else {
        resolve({ stdout, stderr });
      }
    };

    const capture = (stream) => {
      stream.on("data", (chunk) => {
        outputBytes += chunk.length;
        if (stream === child.stdout) stdout = appendOutput(stdout, chunk);
        else stderr = appendOutput(stderr, chunk);
        if (outputBytes > MAX_PROCESS_OUTPUT_BYTES && !outputLimited) {
          outputLimited = true;
          killProcessGroup();
        }
      });
    };
    capture(child.stdout);
    capture(child.stderr);

    child.once("error", finish);
    child.once("close", (code, signal) => {
      if (timedOut) {
        const error = new Error(`Compilation timed out after ${Math.round(timeoutMs / 1000)} seconds.`);
        error.killed = true;
        finish(error);
      } else if (outputLimited) {
        const error = new Error("Compiler output exceeded the 3 MB log limit.");
        error.outputLimited = true;
        finish(error);
      } else if (code !== 0) {
        const error = new Error(`LaTeX compiler exited with code ${code ?? "unknown"}.`);
        error.code = code;
        error.signal = signal;
        finish(error);
      } else {
        finish();
      }
    });
  });
}

async function readFileTail(path) {
  const handle = await open(path, "r");
  try {
    const { size } = await handle.stat();
    const length = Math.min(size, MAX_LOG_TAIL_BYTES);
    const buffer = Buffer.alloc(length);
    await handle.read(buffer, 0, length, Math.max(0, size - length));
    return buffer.toString("utf8");
  } finally {
    await handle.close();
  }
}

export async function compileLatex(source, { timeoutMs = 120000, format = "latex", theme } = {}) {
  const isMarkdown = format === "markdown" || format === "resume";
  if (format === "latex") validateLatexSource(source);
  else if (isMarkdown) validateMarkdownSource(source);
  else throw new LatexInputError("Source format must be markdown, latex or resume.");

  const selectedTheme = theme || (format === "resume" ? "light" : "dark");
  if (!["dark", "light"].includes(selectedTheme)) throw new LatexInputError("Theme must be dark or light.");
  const themeFilename = format === "resume" ? "ibmresume.sty" : "ibmdeck.sty";

  const workdir = await mkdtemp(join(tmpdir(), "slide-studio-"));
  const outputDir = join(workdir, "build");
  let capturedLog = "";

  try {
    await mkdir(outputDir, { recursive: true });
    await mkdir(join(workdir, "images"), { recursive: true });
    await Promise.all([
      writeFile(
        join(workdir, isMarkdown ? "main.md" : "main.tex"),
        format === "latex" && selectedTheme === "light" ? `\\PassOptionsToPackage{light}{ibmdeck}\n${source}` : source,
        "utf8",
      ),
      copyFile(join(ROOT, "templates", themeFilename), join(workdir, themeFilename)),
      copyFile(join(ROOT, "templates", "pandoc-highlighting.sty"), join(workdir, "pandoc-highlighting.sty")),
      copyFile(join(ROOT, "templates", "logo-dark.png"), join(workdir, "logo-dark.png")),
      copyFile(join(ROOT, "templates", "logo-light.png"), join(workdir, "logo-light.png")),
      cp(join(ROOT, "templates", "images"), join(workdir, "images"), { recursive: true }),
      mkdir(join(workdir, "texmf-var"), { recursive: true }),
      mkdir(join(workdir, "texmf-config"), { recursive: true }),
    ]);
    try {
      if (isMarkdown) {
        try {
          await convertMarkdownToLatex(workdir, selectedTheme, format);
        } catch (error) {
          error.markdownConversion = true;
          throw error;
        }
      }
      const { stdout, stderr } = await runLatexmk(workdir, outputDir, timeoutMs);
      capturedLog = `${stdout}\n${stderr}`.trim();
    } catch (error) {
      capturedLog = `${error.stdout || ""}\n${error.stderr || ""}`.trim();
      try {
        capturedLog += `\n${await readFileTail(join(outputDir, "main.log"))}`;
      } catch {
        // The process can fail before TeX creates a log file.
      }
      if (error.markdownConversion) {
        throw new LatexCompileError(`Markdown to LaTeX conversion failed.\n${capturedLog || error.message}`);
      }
      if (error.code === "ENOENT") {
        throw new LatexCompileError("The compiler could not be started. Use the provided Docker image or install Pandoc, XeLaTeX, latexmk and prlimit locally.");
      }
      if (error.killed) {
        throw new LatexCompileError(`Compilation timed out after ${Math.round(timeoutMs / 1000)} seconds.\n${capturedLog}`);
      }
      if (error.outputLimited) {
        throw new LatexCompileError(`Compiler output exceeded the 3 MB log limit.\n${capturedLog}`);
      }
      throw new LatexCompileError(capturedLog || error.message || "The LaTeX compiler exited without an error message.");
    }

    const pdfPath = join(outputDir, "main.pdf");
    const pdfInfo = await stat(pdfPath);
    if (pdfInfo.size > MAX_PDF_BYTES) {
      throw new LatexCompileError("The generated PDF exceeds the 25 MB output limit.");
    }
    const pdf = await readFile(pdfPath);
    return { pdf, log: capturedLog };
  } finally {
    await rm(workdir, { recursive: true, force: true });
  }
}
