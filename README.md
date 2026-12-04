# MarkView

A lightweight, temporary Markdown workspace with GitHub Flavored Markdown, Mermaid diagrams and side-by-side live preview.

## Features

- **Editor / Split / Preview** modes, with a resizable split pane (30–70% on desktop)
- GitHub Flavored Markdown (tables, task lists, footnotes, strikethrough)
- Optional **Vim mode** (off by default): Vim keybindings and the editor's built-in mode/command status panel. Only the ON/OFF preference is remembered locally.
- Mermaid 12.3.0 fenced blocks (rendered in-browser with strict security mode); Enhanced (default, ELK and high-contrast theme) or Standard (Dagre and conventional theme). Both respect supported diagram-local settings except protected security/CSS settings. Standard is not a guarantee of identical GitHub rendering.
- Diagram controls: Fit width, 100%, 25–200% zoom, scroll and modal expansion (Esc closes). Mode and zoom are temporary; the Markdown source is unchanged. Whole-document exports use the captured theme and mode, fit complete diagrams to the export width, and omit all diagram controls.
- One-click **Copy Raw** — copies the original Markdown, not the rendered preview
- **Export image** — Copy PNG (supported secure browsers), Save PNG or Save JPG for the entire rendered preview, including scrolled-off content. Uses a temporary full-height preview, waits for Mermaid, and never uploads the Markdown.
- Light / dark themes and responsive layout
- Larger edge-to-edge workspace and a **Fullscreen** toolbar button (browser fullscreen, with Esc to exit) that retains mode switching and Raw Copy
- **Maximize** fills the browser tab's available viewport without hiding browser tabs; **Restore** returns to the normal layout
- Click GFM task checkboxes in Preview to toggle them; the corresponding `[ ]` / `[x]` in the in-memory Markdown source updates immediately, including in Split mode
- **Open Markdown** — import a local UTF-8 .md/.markdown file (up to 5 MiB) using the toolbar or drag-and-drop, with confirmation before replacing text
- **Document outline** — collapsible sidebar generated from real Markdown headings; click a heading to navigate in the editor and preview
- **Scroll sync** — optional bidirectional Editor/Preview anchor-based scrolling in Split mode (off by default on narrow screens)
- **No saving, accounts or backend.** Content stays in React memory only and is lost on refresh or closing the tab

## Local development

Requires Node.js 22+.

~~~bash
npm install
npm run dev
npm test
npm run build
npm run preview
# Optional local browser smoke tests (build first)
npm run browser:install -- chromium
npm run test:browser
~~~

## Cloudflare Workers Static Assets

The repository includes `wrangler.jsonc` for a static-only Workers deployment.

### GitHub Actions deployment

- `.github/workflows/ci.yml` runs tests, TypeScript checks and a production build on pushes and pull requests.
- `.github/workflows/deploy.yml` runs **only after CI succeeds on a trusted push to `master`**. PR or feature-branch CI cannot deploy. It checks that the CI-tested commit is still the current `master` HEAD before deploying.
- The deployment workflow must first exist on the default branch. Merely committing it to a feature branch does not deploy anything.
- The deploy job uses the GitHub `production` environment. You can configure its required reviewers as an approval gate in GitHub Settings before merging.
- Do **not** also enable Cloudflare Workers Builds Git integration for automatic deployment of the same Worker; that would create a second deployment path.

Configure these at `GitHub → yohi/markview → Settings → Secrets and variables → Actions`:

| Type | Name | Value |
| --- | --- | --- |
| Repository secret | `CLOUDFLARE_API_TOKEN` | Cloudflare API token with Workers edit permissions for the intended account |
| Repository variable | `CLOUDFLARE_ACCOUNT_ID` | Cloudflare Account ID (not Zone ID) |

Create the token in Cloudflare Dashboard → Account API Tokens → Create Token → **Edit Cloudflare Workers**. Restrict its resources to the intended account; custom-domain routes need separately checked permissions. Never commit or paste the token into a file. If you prefer environment-scoped configuration, use the same names under the GitHub `production` environment.

**When you merge this workflow into `master`**, a subsequent successful `master` CI push may trigger the first deployment automatically if credentials and any environment approvals are in place. Do not merge until that behavior is desired.

Manual deployment remains available after separate approval:

~~~bash
npm install
npm run build
npx wrangler deploy
~~~

The deploy workflow currently uses `npm install` because no lockfile exists; creating and committing a `package-lock.json` would allow switching CI and deploy to `npm ci`.

## Markdown and security

- `react-markdown`, `remark-gfm` and `rehype-sanitize` render Markdown without enabling raw HTML.
- Mermaid is loaded on demand, uses `securityLevel: "strict"`, and displays errors without crashing the preview.
- Markdown is not sent to an application API, localStorage, sessionStorage or IndexedDB. The only app preference stored in localStorage is the Vim ON/OFF flag (`markview.vim-mode`). If storage is unavailable, the toggle still works for the current tab.
- Remote images and links in Markdown can contact external servers when viewed or clicked. Browser/OS history and clipboard behavior are outside the app's control.
- The browser Clipboard API requires HTTPS or another secure context.

## Current scope

This is an MVP: no document saving, autosave, cloud sync, authentication, AI calls, server functions or cloud synchronization. GitHub-specific extensions outside standard GFM (such as GitHub Alerts) are not guaranteed.

### Vim mode

Use the **Vim On/Off** toolbar button in any view. When enabled, the editor starts in Normal mode and the status panel displays the current mode and commands. Standard supported Vim motions, operators, search, substitution, undo/redo and visual selection are provided by `@replit/codemirror-vim`. Toggle without recreating the editor; switching between layout modes retains the Markdown and Vim preference, but may recreate the editor as before. This is an emulation, not full Vim/Neovim compatibility: no vimrc, custom mappings, or integration of `:w`/`:q` with file saving or page closing. Browser-reserved shortcuts (including Escape in browser fullscreen) may take priority. Use Maximize for a larger editor without browser fullscreen.

### Preview task editing

Only checkboxes generated from GFM list items are interactive. The renderer uses the original list-item source position to update exactly one Markdown checkbox marker. If the source has changed since that preview was rendered, an outdated click does not apply. No changes are persisted beyond the current tab. Maximize and browser Fullscreen are independent modes.

### Image export limitations

The **Export** menu creates a single PNG/JPG from the entire rendered Preview, including content outside the visible scroll area. **PNG is always rendered at 2x resolution**, while JPG retains its earlier adaptive-resolution behavior. The file uses the current theme and an opaque background. Clipboard copying requires a browser supporting `ClipboardItem` and image `navigator.clipboard.write` in a secure context; choose **Save PNG** if clipboard copying is unavailable. Some browsers may restrict clipboard activation during asynchronous image capture.

Image generation happens in the browser only. External images may fail to embed due to CORS; MarkView reports an error instead of knowingly saving incomplete images. Mermaid diagrams must finish rendering successfully. For **PNG**, the preview is captured in small overlapping internal strips at full 2x resolution. Browser-native DEFLATE compression assembles these strips into **one lossless PNG file**, without ever creating one full-document Canvas or lowering text resolution. Internal overlap is removed before encoding so no rows are duplicated or skipped. If any strip fails, PNG export stops without saving an incomplete file. CompressionStream support is required, and very large documents can still exceed browser memory, render, or image-viewer limits. **JPG is unchanged**: it continues to use the older single-canvas adaptive-resolution approach (down to 0.5x), which may fail or produce smaller text for long documents. Neither output path adds a backend. The feature does not add persistence, accounts, or server-side rendering.
