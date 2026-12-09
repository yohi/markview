# Browser-local document management — R0.1.0 APPROVED

Owner approval: 2026-12-09. Issue #13. Base: 30baefc55dd5abe672471887ea1cc97fdf10e0ce.

## Scope
Named local documents: new, open, save, save as, rename, delete, title search, list by updated time, download raw Markdown, optional autosave, keyboard and Vim commands. Preserve temporary editing, preview, GFM, Mermaid, image export, import, outline, fullscreen/maximize. No backend, authentication, cloud sync, folders, history, bulk export, encryption, PWA, or deployment changes.

## Persistence
IndexedDB markview v1, documents keyed by UUID, updatedAt index and unique normalized title index. Record: id, title, markdown, createdAt, updatedAt, byteLength, revision. Title trim/NFC, 1–255 characters, reject control characters, case-sensitive uniqueness. UTF-8 5 MiB limit. Native IndexedDB; no production dependencies. Readwrite transactions atomically compare expectedRevision for update, rename, delete; never recreate a missing record. Resolve writes only on transaction completion. Classify quota, blocked/unavailable, conflict, missing, invalid title/document, duplicate, size and transaction failure. Do not delete malformed records automatically. Listing contains metadata only.

## Session and operations
One Markdown source in React controller, session identity, document ID, saved snapshot, base revision. Temporary until explicit save; saved document dirty iff current differs from saved snapshot. Save snapshots source; edits during save remain dirty. Save As creates a new ID without modifying original. Serialize writes; guard stale completion and document switches. New/Open/import/close guard dirty changes with Save/Discard/Cancel; failed or incomplete save cannot replace editor. Import opens a new temporary session. Clear edits current source, never directly deletes a record; warn of autosave. Document switches reset editor history, same-document saves preserve history. Startup empty; open saved documents from list. Browser beforeunload warning best effort, no async unload writes.

## Autosave and conflicts
Default off; preference localStorage, 1000 ms debounce, only previously saved documents. Stop session autosave on failure or conflict; explicit successful recovery and user opt-in resume. No force overwrite. Offer Save As, reload saved with discard confirmation, Markdown download, cancel. BroadcastChannel metadata-only notifications; refresh list on focus/open; revision checks authoritative even without channel. Never replace active editor automatically.

## UI and Vim
Separate document toolbar, list panel mutually exclusive with outline. State Temporary/Unsaved/Saving/Saved/Conflict/Error; persistent error message. Accessible dialogs, responsive layout, existing theme, fullscreen workspace. Ctrl/Cmd+S, Ctrl/Cmd+Shift+S. Vim :w/:write, :w name, :wq, :x, :q/:quit, :q!, :e/:edit name, :enew. All use same controller; no filesystem/shell/range write or forced overwrite. :wq closes only after successful save with no unsaved edits. Register Ex once, use current callbacks, verify actual pinned library behavior. Download current source or saved list item, UTF-8 .md Blob, no BOM, no saved-state effect. Revoke URLs.

## Privacy
No Markdown in localStorage, sessionStorage, or new application network requests. Existing external images/links remain. IndexedDB is origin/profile scoped, not encrypted backup; browser eviction, private mode, site-data deletion and origin changes may lose access. Storage failure leaves temporary editor available.

## Acceptance
AC01 temporary behavior; AC02 multiple saved documents; AC03 CRUD/search; AC04 explicit first save/autosave; AC05 failure preserves editor; AC06 revision conflict; AC07 guards; AC08 raw download; AC09 Vim; AC10 existing features; AC11 unavailable storage fallback; AC12 no new network; AC13 tests/build; AC14 README. Stop on data integrity failure or scope expansion. No merge/deploy. Owner checkpoint after PR.
