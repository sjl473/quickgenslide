import { useEffect, useRef } from "react";
import { basicSetup } from "codemirror";
import { EditorView } from "@codemirror/view";
import { markdown } from "@codemirror/lang-markdown";
import { oneDark } from "@codemirror/theme-one-dark";

const lightEditorTheme = EditorView.theme(
  {
    "&": { backgroundColor: "#ffffff", color: "#161616" },
    ".cm-gutters": { backgroundColor: "#f4f4f4", color: "#8d8d8d", border: "none" },
    ".cm-activeLine": { backgroundColor: "#f4f4f4" },
    ".cm-activeLineGutter": { backgroundColor: "#e0e0e0" },
    ".cm-cursor": { borderLeftColor: "#0f62fe" },
    ".cm-selectionBackground, &.cm-focused .cm-selectionBackground": { backgroundColor: "#d0e2ff" },
  },
  { dark: false },
);

export default function Editor({ value, language, theme, onChange }) {
  const containerRef = useRef(null);
  const viewRef = useRef(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    const view = new EditorView({
      parent: containerRef.current,
      doc: value,
      extensions: [
        basicSetup,
        language === "markdown" ? markdown() : [],
        theme === "dark" ? oneDark : lightEditorTheme,
        EditorView.lineWrapping,
        EditorView.updateListener.of((update) => {
          if (update.docChanged) onChangeRef.current(update.state.doc.toString());
        }),
      ],
    });
    viewRef.current = view;
    view.focus();
    return () => {
      view.destroy();
      viewRef.current = null;
    };
  }, [language, theme]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const currentValue = view.state.doc.toString();
    if (value !== currentValue) {
      view.dispatch({ changes: { from: 0, to: currentValue.length, insert: value } });
    }
  }, [value]);

  return <div className="code-editor" ref={containerRef} aria-label="Document source editor" />;
}
