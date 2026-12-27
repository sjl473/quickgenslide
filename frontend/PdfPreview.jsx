import { useEffect, useRef, useState } from "react";
import * as pdfjs from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

export default function PdfPreview({ url, filename, compiling, dirty, error, compileTime, onCompile }) {
  const canvasRef = useRef(null);
  const stageRef = useRef(null);
  const [document, setDocument] = useState(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [pageCount, setPageCount] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [renderError, setRenderError] = useState("");
  const [rendering, setRendering] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let loadingTask;
    setDocument(null);
    setPageNumber(1);
    setPageCount(0);
    setRenderError("");

    if (!url) return undefined;
    setRendering(true);
    loadingTask = pdfjs.getDocument({
      url,
      cMapUrl: import.meta.env.DEV ? "/node_modules/pdfjs-dist/cmaps/" : "/cmaps/",
      cMapPacked: true,
      standardFontDataUrl: import.meta.env.DEV
        ? "/node_modules/pdfjs-dist/standard_fonts/"
        : "/standard_fonts/",
    });
    loadingTask.promise
      .then((loadedDocument) => {
        if (cancelled) {
          loadedDocument.destroy();
          return;
        }
        setDocument(loadedDocument);
        setPageCount(loadedDocument.numPages);
        loadedDocument.getPage(1).then((page) => {
          if (cancelled || !stageRef.current) return;
          const viewport = page.getViewport({ scale: 1 });
          const availableWidth = Math.max(200, stageRef.current.clientWidth - 56);
          setZoom(Math.min(1, Math.max(0.5, availableWidth / viewport.width)));
        }).catch(() => {});
      })
      .catch((loadError) => {
        if (!cancelled) setRenderError(loadError.message || "Unable to load the PDF");
      })
      .finally(() => {
        if (!cancelled) setRendering(false);
      });

    return () => {
      cancelled = true;
      loadingTask.destroy();
    };
  }, [url]);

  useEffect(() => {
    if (!document || !canvasRef.current) return undefined;
    let cancelled = false;
    let renderTask;
    setRendering(true);

    document
      .getPage(pageNumber)
      .then((page) => {
        if (cancelled) return;
        const viewport = page.getViewport({ scale: zoom });
        const canvas = canvasRef.current;
        const context = canvas.getContext("2d", { alpha: false });
        const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.floor(viewport.width * pixelRatio);
        canvas.height = Math.floor(viewport.height * pixelRatio);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;
        renderTask = page.render({
          canvasContext: context,
          viewport,
          transform: pixelRatio === 1 ? undefined : [pixelRatio, 0, 0, pixelRatio, 0, 0],
        });
        return renderTask.promise;
      })
      .catch((pageError) => {
        if (!cancelled && pageError?.name !== "RenderingCancelledException") {
          setRenderError(pageError.message || "Unable to render this PDF page");
        }
      })
      .finally(() => {
        if (!cancelled) setRendering(false);
      });

    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [document, pageNumber, zoom]);

  const downloadName = filename || "document.pdf";
  const fitToWidth = async () => {
    if (!document || !stageRef.current) return;
    const page = await document.getPage(pageNumber);
    const viewport = page.getViewport({ scale: 1 });
    const availableWidth = Math.max(200, stageRef.current.clientWidth - 56);
    setZoom(Math.min(2, Math.max(0.5, availableWidth / viewport.width)));
  };

  return (
    <section className="panel preview-panel" aria-label="PDF preview">
      <div className="panel-toolbar">
        <div className="panel-title">
          <span className="panel-kicker">OUTPUT</span>
          <strong>PDF preview</strong>
          {compileTime !== null && <span className="compile-time">{compileTime} ms</span>}
        </div>
        <div className="preview-actions">
          <button
            className="icon-button"
            type="button"
            title="Previous page"
            aria-label="Previous page"
            disabled={!document || pageNumber <= 1}
            onClick={() => setPageNumber((page) => Math.max(1, page - 1))}
          >
            ←
          </button>
          <span className="page-indicator">{pageCount ? `${pageNumber} / ${pageCount}` : "— / —"}</span>
          <button
            className="icon-button"
            type="button"
            title="Next page"
            aria-label="Next page"
            disabled={!document || pageNumber >= pageCount}
            onClick={() => setPageNumber((page) => Math.min(pageCount, page + 1))}
          >
            →
          </button>
          <span className="toolbar-divider" />
          <button
            className="zoom-button"
            type="button"
            disabled={!document}
            onClick={() => setZoom((value) => Math.max(0.5, Number((value - 0.1).toFixed(1))))}
            aria-label="Zoom out"
          >
            −
          </button>
          <button
            className="zoom-value"
            type="button"
            disabled={!document}
            title="Fit to width"
            onClick={fitToWidth}
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            className="zoom-button"
            type="button"
            disabled={!document}
            onClick={() => setZoom((value) => Math.min(2, Number((value + 0.1).toFixed(1))))}
            aria-label="Zoom in"
          >
            +
          </button>
          <a className={`download-button${url ? "" : " disabled"}`} href={url || undefined} download={downloadName}>
            Download
          </a>
        </div>
      </div>

      <div className="pdf-stage" ref={stageRef}>
        {url && <canvas ref={canvasRef} className="pdf-canvas" aria-label={`PDF page ${pageNumber}`} />}
        {!url && !compiling && !error && (
          <div className="empty-state">
            <div className="empty-document" aria-hidden="true"><span /><span /><span /></div>
            <h2>Ready to render your document</h2>
            <p>Edit the source on the left, then generate a PDF preview.</p>
            <button className="primary-button" type="button" onClick={onCompile}>Render PDF</button>
            <span className="keyboard-hint">Ctrl / ⌘ + Enter</span>
          </div>
        )}
        {compiling && (
          <div className="compile-overlay" role="status">
            <span className="spinner" />
            <strong>Compiling PDF</strong>
            <span>Pandoc and XeLaTeX are processing your document…</span>
          </div>
        )}
        {!compiling && (error || renderError) && (
          <div className="error-state" role="alert">
            <span className="error-badge">Compilation failed</span>
            <h2>Check your document source</h2>
            <pre>{renderError || error?.summary || error?.message || "Unknown error"}</pre>
            {error?.log && (
              <details>
                <summary>View full compiler log</summary>
                <pre>{error.log}</pre>
              </details>
            )}
            <button className="secondary-button" type="button" onClick={onCompile}>Try again</button>
          </div>
        )}
        {url && (compiling || rendering) && <span className="render-indicator">Updating…</span>}
      </div>

      <div className="panel-statusbar">
        <span className={`status-dot${dirty ? " warning" : " success"}`} />
        <span>{dirty ? "Unrendered changes" : "Preview is up to date"}</span>
        <span className="status-spacer" />
        <span>{pageCount ? `${pageCount} ${pageCount === 1 ? "page" : "pages"}` : "PDF.js renderer"}</span>
      </div>
    </section>
  );
}
