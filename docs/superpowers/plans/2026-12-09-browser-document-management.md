# Browser-local document management implementation — R0.1.0 APPROVED

Issue #13; branch feature/browser-document-management; one PR against master. Base 30baefc55dd5abe672471887ea1cc97fdf10e0ce.

1. Storage foundation: native IndexedDB v1, validation, metadata listing, unique titles, revision CAS, transaction completion/error handling and connection lifecycle. Test Unicode, 5 MiB boundaries, CRUD, simultaneous duplicates, stale revisions, missing record, transaction failure.
2. Document controller: one source, session identity, saved snapshot, dirty guard, serialized operations, snapshot save and stale completion protection. Test edits during save, cancellation, failure, session switch and undo.
3. Document UI: separate toolbar, list/search/rename/delete, name and dirty dialogs, persistent status, responsive/fullscreen, exclusive outline. New and import temporary.
4. Autosave/multi-tab: off by default, 1000 ms debounce, failure pause, BroadcastChannel metadata, focus refresh, beforeunload, conflict recovery. Test same-origin tabs, stale update/delete, failure and no silent autosave of temporary text.
5. Download/Vim: raw UTF-8 Blob and safe filename; Ctrl/Cmd+S/Shift+S; approved Ex commands via shared controller, StrictMode-safe registration; reject force/range write. Test download bytes and actual keyboard commands, close only on success.
6. Integration: preserve GFM/Mermaid/export, preview checkboxes, import, clear, history isolation, fullscreen, Vim preference and temporary non-persistence; README. Run npm test, npm run typecheck/build, npm run test:browser on Chromium via existing CI. Report unexecuted or failing tests truthfully.

Acceptance: all AC01–14 from design. No master writes, merge, production deploy, new infrastructure, or unrelated changes. Create PR and stop at HUMAN_OWNER_DECISION; no automatic follow-up review/correction.
