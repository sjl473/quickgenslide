# Slide Studio

Slide Studio is a browser-based editor for Markdown slides, LaTeX presentations, and A4 resumes. It renders documents to PDF with Pandoc and XeLaTeX.

## Requirements

- Docker
- Docker Compose

## Start

```bash
docker compose up --build -d
```

Open [http://localhost:3000](http://localhost:3000).

## Use

1. Select **Slides**, **Resume**, or **LaTeX**.
2. Edit the source in the left panel.
3. Select a **Light** or **Dark** PDF theme. The code editor always stays dark.
4. Click **Render PDF**, or press **Ctrl/Cmd + Enter**.
5. Use the preview controls to change pages or zoom.
6. Click **Download** to save the PDF.

Your drafts are saved automatically in the current browser. Click **Reset example** to restore the built-in example for the selected format.

## Stop

```bash
docker compose down
```

## Check the Service

```bash
curl http://localhost:3000/api/health
```

## Development Checks

```bash
npm ci
npm run check
npm run build
npm test
```
