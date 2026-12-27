import { useCallback, useEffect, useState } from "react";
import Editor from "./Editor.jsx";
import PdfPreview from "./PdfPreview.jsx";

const FORMATS = {
  markdown: { label: "Slides", detail: "Markdown · 16:9", language: "markdown", filename: "slides.pdf" },
  resume: { label: "Resume", detail: "Markdown · A4", language: "markdown", filename: "resume.pdf" },
  latex: { label: "LaTeX", detail: "Beamer · 16:9", language: "latex", filename: "slides.pdf" },
};

const FALLBACK_DOCUMENTS = {
  markdown: `---\ntitle: "Slide Studio"\nauthor: "Your Name"\ndate: "2026"\n---\n\n# Getting started\n\n## Your first slide\n\n- Edit Markdown in the source panel\n- Render a PDF with Ctrl/Cmd + Enter\n- Switch PDF themes independently of the editor\n`,
  resume: `---\nname: "Your Name"\nrole: "Target Role"\ncontact: "City · Phone · Email"\n---\n\n# Profile\n\nSummarize your expertise and professional impact.\n\n# Experience\n\n## Role · Company\n\n**2022 – Present**\n\n- Describe a measurable accomplishment.\n`,
  latex: `\\documentclass[aspectratio=169,11pt]{beamer}\n\\usepackage{ibmdeck}\n\\title{Slide Studio}\n\\author{Your Name}\n\\begin{document}\n\\begin{frame}[plain]\\titlepage\\end{frame}\n\\begin{frame}{Hello}\nEdit this LaTeX document.\n\\end{frame}\n\\end{document}\n`,
};

const DEFAULT_THEMES = { markdown: "dark", resume: "light", latex: "dark" };
const DRAFT_PREFIX = "slide-studio:v2:draft:";

function loadDrafts() {
  return Object.fromEntries(Object.keys(FORMATS).map((format) => {
    try {
      return [format, localStorage.getItem(`${DRAFT_PREFIX}${format}`) || ""];
    } catch {
      return [format, ""];
    }
  }));
}

export default function App() {
  const [format, setFormat] = useState("markdown");
  const [documents, setDocuments] = useState(loadDrafts);
  const [templates, setTemplates] = useState(FALLBACK_DOCUMENTS);
  const [themes, setThemes] = useState(DEFAULT_THEMES);
  const [ready, setReady] = useState(false);
  const [notice, setNotice] = useState("Loading built-in examples…");
  const [compiled, setCompiled] = useState(null);
  const [compiling, setCompiling] = useState(false);
  const [error, setError] = useState(null);

  const source = documents[format];
  const theme = themes[format];
  const config = FORMATS[format];
  const activePdf = compiled?.format === format ? compiled : null;
  const dirty = !activePdf || activePdf.source !== source || activePdf.theme !== theme;

  useEffect(() => {
    let cancelled = false;
    fetch("/api/template")
      .then(async (response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.json();
      })
      .then((data) => {
        if (cancelled) return;
        const loadedTemplates = {
          markdown: data.source || FALLBACK_DOCUMENTS.markdown,
          resume: data.resumeSource || FALLBACK_DOCUMENTS.resume,
          latex: data.latexSource || FALLBACK_DOCUMENTS.latex,
        };
        setTemplates(loadedTemplates);
        setDocuments((current) => Object.fromEntries(Object.keys(FORMATS).map((key) => [
          key,
          current[key] || loadedTemplates[key],
        ])));
        if (data.config) {
          setThemes({
            markdown: data.config.theme || "dark",
            latex: data.config.theme || "dark",
            resume: data.config.resumeTheme || "light",
          });
        }
        setNotice("Drafts are saved in this browser");
      })
      .catch(() => {
        if (!cancelled) {
          setDocuments((current) => Object.fromEntries(Object.keys(FORMATS).map((key) => [
            key,
            current[key] || FALLBACK_DOCUMENTS[key],
          ])));
          setNotice("Template service unavailable; loaded offline examples");
        }
      })
      .finally(() => {
        if (!cancelled) setReady(true);
      });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!ready) return;
    Object.entries(documents).forEach(([key, value]) => {
      try {
        localStorage.setItem(`${DRAFT_PREFIX}${key}`, value);
      } catch {
        // The editor remains usable when browser storage is unavailable.
      }
    });
  }, [documents, ready]);

  useEffect(() => {
    if (!compiled?.url) return undefined;
    return () => URL.revokeObjectURL(compiled.url);
  }, [compiled]);

  const handleCompile = useCallback(async () => {
    if (compiling) return;
    const requestSource = documents[format];
    const requestFormat = format;
    const requestTheme = themes[format];
    if (!requestSource.trim()) {
      setError({ message: "The document is empty. Add some content first." });
      return;
    }

    setCompiling(true);
    setError(null);
    try {
      const response = await fetch("/api/compile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ source: requestSource, format: requestFormat, theme: requestTheme }),
      });
      if (!response.ok) {
        const problem = await response.json().catch(() => ({ error: `HTTP ${response.status}` }));
        const compileError = new Error(problem.error || "PDF compilation failed");
        compileError.summary = problem.summary;
        compileError.log = problem.log;
        throw compileError;
      }
      const blob = await response.blob();
      const compileTime = Number.parseInt(response.headers.get("x-compile-time-ms") || "0", 10);
      setCompiled({
        url: URL.createObjectURL(blob),
        format: requestFormat,
        theme: requestTheme,
        source: requestSource,
        filename: FORMATS[requestFormat].filename,
        time: compileTime,
      });
    } catch (compileError) {
      setError({
        message: compileError.message,
        summary: compileError.summary,
        log: compileError.log,
      });
    } finally {
      setCompiling(false);
    }
  }, [documents, format, themes, compiling]);

  useEffect(() => {
    const listener = (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
        event.preventDefault();
        handleCompile();
      }
    };
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, [handleCompile]);

  const updateSource = useCallback((value) => {
    setDocuments((current) => ({ ...current, [format]: value }));
  }, [format]);

  const resetTemplate = () => {
    if (!window.confirm(`Restore the built-in ${config.label} example? Your current draft will be replaced.`)) return;
    setDocuments((current) => ({ ...current, [format]: templates[format] }));
    setError(null);
  };

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true"><i /><i /><i /></span>
          <div>
            <strong>Slide Studio</strong>
            <span>Document workspace</span>
          </div>
        </div>
        <div className="header-meta">
          <span className="service-status"><i /> XeLaTeX engine</span>
          <span>{notice}</span>
        </div>
      </header>

      <div className="document-bar">
        <div className="document-tabs" role="tablist" aria-label="Document formats">
          {Object.entries(FORMATS).map(([key, item]) => (
            <button
              key={key}
              className={`document-tab${format === key ? " active" : ""}`}
              type="button"
              role="tab"
              aria-selected={format === key}
              onClick={() => { setFormat(key); setError(null); }}
            >
              <strong>{item.label}</strong>
              <span>{item.detail}</span>
            </button>
          ))}
        </div>
        <div className="document-actions">
          <div className="theme-switch" aria-label="PDF theme">
            <button
              type="button"
              className={theme === "light" ? "active" : ""}
              aria-pressed={theme === "light"}
              onClick={() => setThemes((current) => ({ ...current, [format]: "light" }))}
            >
              Light
            </button>
            <button
              type="button"
              className={theme === "dark" ? "active" : ""}
              aria-pressed={theme === "dark"}
              onClick={() => setThemes((current) => ({ ...current, [format]: "dark" }))}
            >
              Dark
            </button>
          </div>
          <button className="secondary-button reset-button" type="button" onClick={resetTemplate}>Reset example</button>
          <button className="primary-button compile-button" type="button" disabled={compiling || !ready} onClick={handleCompile}>
            {compiling ? <><span className="button-spinner" />Rendering</> : "Render PDF"}
          </button>
        </div>
      </div>

      <main className="workspace">
        <section className="panel editor-panel">
          <div className="panel-toolbar">
            <div className="panel-title">
              <span className="panel-kicker">SOURCE</span>
              <strong>{config.label} source</strong>
            </div>
            <span className="language-badge">{config.language === "markdown" ? "Markdown" : "LaTeX"}</span>
          </div>
          <div className="editor-container">
            <Editor key={format} value={source} language={config.language} theme="dark" onChange={updateSource} />
          </div>
          <div className="panel-statusbar">
            <span>{source.split("\n").length} lines</span>
            <span>{source.length.toLocaleString()} characters</span>
            <span className="status-spacer" />
            <span>Autosaved · Ctrl / ⌘ + Enter to render</span>
          </div>
        </section>

        <PdfPreview
          url={activePdf?.url || null}
          filename={config.filename}
          compiling={compiling}
          dirty={dirty}
          error={error}
          compileTime={activePdf?.time ?? null}
          onCompile={handleCompile}
        />
      </main>
    </div>
  );
}
