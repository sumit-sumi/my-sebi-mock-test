# My SEBI Mock Test

A clean browser-based SEBI Grade A mock-test and shared study library web app.

## Features
- **Dashboard** — Quick access to PDF upload, mock creation, mock history, and performance.
- **Shared Library** — Dark-themed nested folder & chapter system with drag-and-drop, breadcrumbs, Back button, PDF downloads, and direct mock creation.
- **PDF Extraction & OCR** — Extracts MCQs (A–E), Match-the-Following tables (List I / List II), Answer Keys, and Detailed Explanations using PDF.js and Tesseract.js OCR fallback.
- **SEBI-Style Exam Interface** — Dark navy header, custom countdown timer, 5-color Question Palette, Mark for Review, Clear, Previous/Next, auto-save, and auto-submit.
- **Results, Leaderboard & My Performance** — Separate per-user attempt history, shared Leaderboard across all attempts, and 3 Chart.js progress graphs.
- **Dual Mode Persistence** — Works immediately in **Local Multi-User Mode (IndexedDB)** or with real cloud sync via **Supabase** (`supabase/schema.sql`).

## Hosting on GitHub Pages
1. Create a public repository on GitHub (e.g., `my-sebi-mock-test`).
2. Upload all files in this folder (`index.html`, `styles.css`, `.nojekyll`, `js/`, `supabase/`).
3. Go to **Settings → Pages → Source: Deploy from a branch → Branch: `main` / `(root)` → Save**.
4. Your app will be live at `https://<your-username>.github.io/my-sebi-mock-test/`.

## Optional: Connecting Supabase (Multi-Device Cloud Sync)
1. Create a free project at [supabase.com](https://supabase.com).
2. Run `supabase/schema.sql` in your Supabase SQL Editor.
3. Open your live app → **Settings (gear icon)** → enter your **Project URL** and **Anon Public Key** → **Save Settings**.
