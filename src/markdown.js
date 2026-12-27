import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const PANDOC_TEMPLATE = join(ROOT, "templates", "academic.beamer");
const RESUME_TEMPLATE = join(ROOT, "templates", "academic.resume");
const LAYOUT_FILTER = join(ROOT, "templates", "layout.lua");

export async function convertMarkdownToLatex(workdir, theme = "dark", format = "markdown") {
  const isResume = format === "resume";
  const args = [
    "--from=markdown+tex_math_dollars+fenced_divs+yaml_metadata_block+pipe_tables+task_lists+strikeout+footnotes+definition_lists+subscript+superscript+inline_notes+raw_attribute+raw_tex+smart",
    `--to=${isResume ? "latex" : "beamer"}`,
    "--standalone",
    `--template=${isResume ? RESUME_TEMPLATE : PANDOC_TEMPLATE}`,
    `--metadata=theme:${theme}`,
  ];
  if (!isResume) {
    args.push("--slide-level=2", `--lua-filter=${LAYOUT_FILTER}`);
  }
  args.push("main.md", "--output=main.tex");

  await execFileAsync(
    "pandoc",
    args,
    {
      cwd: workdir,
      timeout: 15000,
      killSignal: "SIGKILL",
      maxBuffer: 3 * 1024 * 1024,
      env: { ...process.env, HOME: workdir },
    },
  );
  return readFile(join(workdir, "main.tex"), "utf8");
}
