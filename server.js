import express from "express";
import { readFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { compileLatex, LatexCompileError, LatexInputError } from "./src/compiler.js";

const ROOT = dirname(fileURLToPath(import.meta.url));
const PORT = Number.parseInt(process.env.PORT || "3000", 10);
const MAX_PARALLEL_COMPILES = 2;
let activeCompiles = 0;

export const app = express();
app.disable("x-powered-by");
app.use((req, res, next) => {
  res.set({
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "X-Frame-Options": "SAMEORIGIN",
    "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: blob:; frame-src 'self' blob:; worker-src 'self' blob:; connect-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'none'",
  });
  next();
});

app.get("/api/health", (req, res) => {
  res.json({ ok: true, engine: "xelatex", formats: ["latex", "markdown", "resume"], activeCompiles });
});

app.get("/api/template", async (req, res, next) => {
  try {
    const [source, latexSource, resumeSource, theme, resumeTheme, configText] = await Promise.all([
      readFile(join(ROOT, "templates", "main.md"), "utf8"),
      readFile(join(ROOT, "templates", "main.tex"), "utf8"),
      readFile(join(ROOT, "templates", "resume.md"), "utf8"),
      readFile(join(ROOT, "templates", "ibmdeck.sty"), "utf8"),
      readFile(join(ROOT, "templates", "ibmresume.sty"), "utf8"),
      readFile(join(ROOT, "config.json"), "utf8"),
    ]);
    res.json({
      source,
      latexSource,
      resumeSource,
      theme,
      resumeTheme,
      config: JSON.parse(configText),
      formats: ["latex", "markdown", "resume"],
      format: "markdown",
      filename: "main.md",
      latexFilename: "main.tex",
      resumeFilename: "resume.md",
      themeFilename: "ibmdeck.sty",
      resumeThemeFilename: "ibmresume.sty",
    });
  } catch (error) {
    next(error);
  }
});

app.post("/api/compile", express.json({ limit: "2mb" }), async (req, res, next) => {
  if (activeCompiles >= MAX_PARALLEL_COMPILES) {
    res.status(429).json({ error: "The compiler is busy. Try again in a moment." });
    return;
  }

  activeCompiles += 1;
  const startedAt = performance.now();
  try {
    const format = req.body?.format || "latex";
    const theme = req.body?.theme || (format === "resume" ? "light" : "dark");
    const { pdf } = await compileLatex(req.body?.source, { format, theme });
    const filename = format === "resume" ? "resume.pdf" : "slides.pdf";
    res.status(200).set({
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename=${filename}`,
      "Content-Length": pdf.length,
      "Cache-Control": "no-store",
      "X-Compile-Time-Ms": Math.round(performance.now() - startedAt).toString(),
    });
    res.send(pdf);
  } catch (error) {
    next(error);
  } finally {
    activeCompiles -= 1;
  }
});

app.use(express.static(join(ROOT, "public"), { etag: true, index: "index.html" }));

app.use("/api", (req, res) => {
  res.status(404).json({ error: "API endpoint not found." });
});

app.use((req, res) => {
  res.status(404).json({ error: "Endpoint not found. This service only exposes the /api backend." });
});

app.use((error, req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }
  if (error instanceof LatexCompileError) {
    res.status(422).json({ error: error.message, summary: error.summary, log: error.log });
    return;
  }
  if (error instanceof LatexInputError) {
    res.status(error.statusCode).json({ error: error.message });
    return;
  }
  if (error?.type === "entity.too.large") {
    res.status(413).json({ error: "The request is too large. Keep the source below 256 KB." });
    return;
  }
  if (error instanceof SyntaxError && error?.status === 400) {
    res.status(400).json({ error: "The request body is not valid JSON." });
    return;
  }
  console.error(error);
  res.status(500).json({ error: "The service could not complete the request." });
});

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Slide Studio API is available at http://localhost:${PORT}`);
  });
}
