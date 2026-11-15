# Gaston

French immersion and flashcard PWA for Guilherme (Brazilian, iPhone). Owner: Mia, a designer, not a developer.

- Translations always show Portuguese first, then English.
- Design source of truth: the "Gaston · écrans" canvas. Match its tokens (src/index.css) and copy exactly.
- No paid APIs, no accounts, no server state: data lives in IndexedDB (src/db.ts) with a file backup.
- Motion: tabs switch instantly, pages slide, sheets slide up, no fades between screens. Toasts at the top, light blue, full sentences.
- French typography: non-breaking space before ? ! : ;
- Icons: lucide-react only. Fonts: M PLUS Rounded 1c 800 (titles), Onest (body), self-hosted.
- Work on a branch, open a PR with a short plain-language list of what to test; Mia merges.
- Hosting: Cloudflare Workers static assets (wrangler.jsonc), build `npm run build` → dist.
