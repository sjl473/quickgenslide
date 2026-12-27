import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { app } from "../server.js";
import { MAX_SOURCE_BYTES } from "../src/compiler.js";

let server;
let baseUrl;

test.before(async () => {
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

test("health endpoint reports the XeLaTeX engine", async () => {
  const response = await fetch(`${baseUrl}/api/health`);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  const body = await response.json();
  assert.equal(body.ok, true);
  assert.equal(body.engine, "xelatex");
  assert.deepEqual(body.formats, ["latex", "markdown", "resume"]);
});

test("template endpoint returns slide and resume documents and themes", async () => {
  const response = await fetch(`${baseUrl}/api/template`);
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.match(body.source, /^---/);
  assert.match(body.latexSource, /aspectratio=169/);
  assert.match(body.resumeSource, /# Profile/);
  assert.match(body.resumeTheme, /A4 resume theme/);
  assert.equal(body.format, "markdown");
  assert.equal(body.resumeFilename, "resume.md");
  assert.equal(body.config.theme, "dark");
  assert.equal(body.config.resumeTheme, "light");
  assert.match(body.theme, /IBMGray90/);
  assert.match(body.theme, /\\newcommand\{\\themelogo\}\{logo-dark\.png\}/i);
});

test("the root path serves the editor panel", async () => {
  const response = await fetch(`${baseUrl}/`);
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type"), /text\/html/);
  const body = await response.text();
  assert.match(body, /<div id="root"><\/div>/);
  assert.match(body, /Slide Studio/);
});

test("invalid LaTeX is rejected before starting the compiler", async () => {
  const response = await fetch(`${baseUrl}/api/compile`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ source: "not a document" }),
  });
  assert.equal(response.status, 400);
  const body = await response.json();
  assert.match(body.error, /documentclass/);
});

test("invalid theme names are rejected before compilation", async () => {
  const response = await fetch(`${baseUrl}/api/compile`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ source: "# Hello", format: "markdown", theme: "blue" }),
  });
  assert.equal(response.status, 400);
  const body = await response.json();
  assert.match(body.error, /dark or light/);
});

test("resume format accepts Markdown and rejects empty input before compilation", async () => {
  const response = await fetch(`${baseUrl}/api/compile`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ source: "", format: "resume" }),
  });
  assert.equal(response.status, 400);
  const body = await response.json();
  assert.match(body.error, /Markdown source/);
});

test("unknown source formats are rejected before compilation", async () => {
  const response = await fetch(`${baseUrl}/api/compile`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ source: "# Hello", format: "docx" }),
  });
  assert.equal(response.status, 400);
  const body = await response.json();
  assert.match(body.error, /markdown, latex or resume/);
});

test("decoded sources above 256 KB return 413 despite JSON escaping overhead", async () => {
  const source = `\\documentclass{beamer}\\begin{document}${"a".repeat(MAX_SOURCE_BYTES)}\\end{document}`;
  const response = await fetch(`${baseUrl}/api/compile`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ source }),
  });
  assert.equal(response.status, 413);
  const body = await response.json();
  assert.match(body.error, /256 KB/);
});

test("malformed JSON produces a controlled API error", async () => {
  const response = await fetch(`${baseUrl}/api/compile`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{bad json",
  });
  assert.equal(response.status, 400);
  const body = await response.json();
  assert.match(body.error, /valid JSON/);
});

test("unknown API routes return JSON 404 responses", async () => {
  const response = await fetch(`${baseUrl}/api/not-found`);
  assert.equal(response.status, 404);
  assert.match(response.headers.get("content-type"), /application\/json/);
});
