import { cp } from "node:fs/promises";
import { resolve } from "node:path";

const assets = ["cmaps", "standard_fonts"];
await Promise.all(assets.map(async (directory) => {
  const source = resolve("node_modules", "pdfjs-dist", directory);
  const destination = resolve("public", directory);
  await cp(source, destination, { recursive: true });
  console.log(`PDF.js assets copied: public/${directory}`);
}));
