# AGENTS.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Filing an issue (for AI agents and humans)

Open issues through the [issue forms](https://github.com/mnaoumov/obsidian-insert-multiple-attachments/issues/new/choose), not as blank issues.

Filing from the CLI or the API (`gh issue create --body`, or an AI agent filing for you) skips the form, and `gh issue create --template` cannot load an issue form. In that case, open the matching form in [`.github/ISSUE_TEMPLATE/`](https://github.com/mnaoumov/obsidian-insert-multiple-attachments/tree/HEAD/.github/ISSUE_TEMPLATE), copy every field as a `### <label>` heading in the form's order, and fill in each one. Always state the plugin version, the Obsidian version and your operating system.

## Overview

`Insert Multiple Attachments` is an Obsidian plugin that allows inserting multiple attachments at a time, extending the built-in `Insert Attachment` command to support selecting several files at once. It is built on `@mnaoumov/obsidian-lib` and `@mnaoumov/typescript-lib`, with tooling from `@mnaoumov/obsidian-dev-toolkit` and `@mnaoumov/typescript-dev-toolkit`.

## Commands

| Task              | Command                    |
|-------------------|----------------------------|
| TypeScript check  | `npm run build:compile`    |
| Build             | `npm run build`            |
| Dev (watch)       | `npm run dev`              |
| Lint              | `npm run lint`             |
| Lint (fix)        | `npm run lint:fix`         |
| Format            | `npm run format`           |
| Format (check)    | `npm run format:check`     |
| Spellcheck        | `npm run spellcheck`       |
| Markdown lint     | `npm run lint:md`          |
| Markdown lint fix | `npm run lint:md:fix`      |
| Unit tests        | `npm test`                 |
| Coverage          | `npm run test:coverage`    |
| Integration tests | `npm run test:integration` |
| Branch gate       | `npm run gate`             |
| Commit (wizard)   | `npm run commit`           |
| Release (local)   | `npm run release`          |

## Architecture

- **Root config files** are thin re-exports — actual logic lives in `scripts/` (`eslint.config.mts` → `scripts/eslint-config.ts`, etc.).
- **`src/`** — plugin source:
  - `main.ts` — Obsidian entry point; imports the `SCSS` and default-exports the `Plugin` class.
  - `plugin.ts` — `Plugin extends PluginBase`; `onloadImpl` wires up the settings component and settings tab, then registers the `InvokeCommandHandler` via the base-provided `this.commandHandlerComponent` (the active-file provider, command registrar, and menu-event registrar are owned by `PluginBase`).
  - `plugin-settings.ts` — `PluginSettings` data class: `attachmentLinksPrefix`, `attachmentLinksDelimiter` (default `\n\n`), `attachmentLinksSuffix`, `shouldReplaceInsertAttachment` (default `false`), `shouldShowRibbonIcon`.
  - `plugin-settings-component.ts` — `PluginSettingsComponent extends PluginSettingsComponentBase`; registers a legacy-settings converter mapping the old `shouldInsertDoubleLinesBetweenAttachmentLinks` flag to a delimiter, and moves a retired `shouldShowInEditorContextMenu: false` into the library's command switches (`hiddenCommandIds: ["invoke"]`) once the load or import finishes, because the library record is read before the converters run.
  - `plugin-settings-tab.ts` — `PluginSettingsTab extends PluginSettingsTabBase`; renders prefix/delimiter/suffix text settings with whitespace visualized as `␣`/`↵` via value converters. The context-menu switches are the library's `Commands and menus` section, which `plugin.ts` turns on by passing `commandHandlerComponent`, with `defaultShouldAddCommandsToSubmenu: false` because the plugin adds a single menu item.
  - `insert-attachments-control.ts` — `InsertAttachmentsControl`: records the editor's selections, creates a hidden multi-file `<input>`, and once the picker closes (`change` or `cancel`) focuses the editor and restores those selections, since the picker takes the focus away and the user would otherwise see no insertion point. It then reads every chosen file at once, saves them one after another via `app.saveAttachment`, builds embed markdown links, and inserts them joined by the configured prefix/delimiter/suffix, in one editor transaction.
    - **The reads run concurrently, the saves serially, on purpose.** A read depends on no save, so no read waits behind the previous file's save. Each save picks a free path from the files the vault already has, so two saves at once could pick the same path and the later write would overwrite the earlier file. `insert-attachments-batch.desktop-performance.integration.test.ts` checks the shape (every read before the first save, one editor transaction) and a per-file budget on a vault grown with empty notes. `insert-attachments-cursor.desktop.integration.test.ts` checks the cursor comes back in a live Obsidian.
    - **A picked file can be unreadable, and it must not cost the others.** Android's photo picker keeps its own index and offers photos that no longer exist: the file arrives with size 0 and `arrayBuffer()` rejects with `NotFoundError`. `readPickedFiles` skips such a file, inserts the rest and names the skipped ones in a notice that stays until it is read.
    - **The note is never locked while the files save.** The insertion point is added to `pendingInsertionField` when the picker closes, and the links go in at that point as it stands once every file is saved, so the user can go on typing meanwhile. The cursor moves after the links and the editor is focused only if the user did nothing in between; otherwise the user's own cursor stays where they were typing. `insert-attachments-edit-while-saving.desktop.integration.test.ts` types into the note mid-save to check this.
    - **A note no longer in its editor** (the leaf closed, or switched to another note) gets the links appended at its end through `vault.process`, with a notice. A note deleted meanwhile gets a notice and nothing else, and the attachments stay saved. The links are generated after the saves, against the note's path at that point, so a rename meanwhile is followed.
    - **Every file is saved by the note the command ran from, even after a switch to another note.** `app.saveAttachment` places a file by the ACTIVE note, and it stays the call (rather than `getAvailablePathForAttachment` + `createBinary`) because plugins such as `Custom Attachment Location` hang their renaming and conversion off it. So `saveAttachmentForNote` answers `workspace.getActiveFile` with the captured note for the synchronous start of each call, where Obsidian reads it, and puts the method back before anything else can run. `insert-attachments-switch-while-saving.desktop.integration.test.ts` opens another note between two saves to check this.
  - `insert-attachment-replacement-component.ts` — `InsertAttachmentReplacementComponent extends CoreCommandReplacementComponent` (`obsidian-lib`): while `shouldReplaceInsertAttachment` is on, the app command `editor:attach-file` resolves to `invoke`, so its hotkey and the mobile toolbar button (`executeCommandById`) open the multi-file picker, and the palette drops the built-in duplicate. No core plugin owns that command, so the one-time offer has Replace and Keep both only. It re-reads the setting on every settings save and load; `plugin-settings-tab.ts` takes its row name and description from it.
  - `pending-insertion-field.ts` — `pendingInsertionField`, a CodeMirror `StateField` registered in `plugin.ts` with `registerEditorExtension`: each pending insertion's selection, keyed by id, mapped through every change, with an `Inserting attachments...` marker drawn at each. Obsidian loads another note into a leaf as a fresh state, so the field comes back empty after a switch, and an insertion missing from it means its note has left the editor.
  - `command-handlers/invoke-command-handler.ts` — `InvokeCommandHandler extends EditorCommandHandler` (id `invoke`, icon `lucide-paperclip`); `executeEditor` instantiates `InsertAttachmentsControl`.
  - `command-handlers/insert-images-command-handler.ts` — `InsertImagesCommandHandler` (id `insert-images`, name `Insert multiple images`, icon `lucide-images`): the same control with `accept: 'image/*'` (`IMAGE_ACCEPT`), which `InsertAttachmentsControl` sets on its hidden `<input>`. Command palette only, never the editor menu, so that menu stays one item long. On Android 17 it opens the system photo picker (`com.google.android.photopicker`, reached through `documentsui` from `GET_CONTENT` with `image/*`), checked on the emulator on 2026-12-23; the docs claim that version only. iOS is unchecked, so no doc claims it.
  - `styles/main.scss` — plugin styles; `styles/scss.d.ts` — `SCSS` module type declaration.
- **`main` field** points to `src/main.ts` (Obsidian plugin source entry; built artifact is `dist/build/main.js`, not published to `npm`).

## The documentation site

- **`https://mnaoumov.dev/obsidian-insert-multiple-attachments/` is the demo vault, built by `npm run docs:build`** (`@mnaoumov/obsidian-dev-toolkit`'s `buildPluginDocsSite`, configured in `scripts/docs-site-config.ts`). `00 Start.md` is the index and every other root note a guide page, so the README's `More:` and Documentation links point at `guides/<slug>/`, the slug being the note name without its number. Rename a note and those links break.
- **`.github/workflows/build-pages.yml` deploys it** on a published release and on a manual dispatch from `main` (`gh workflow run build-pages.yml --ref main`). Pages takes its source from `GitHub Actions`. A release cut by `release.yml` does not start it yet (the release is published with the workflow token, which triggers no other workflow), so dispatch it by hand after a release. The build owns `docs/src/content/docs/index.md`, `guides/`, `vault/`, `docs/public/vault-files/` and `docs/public/og/`, all gitignored.
- **The site build refuses text that works only inside the vault** (from `obsidian-dev-toolkit` 16): a welcome to the demo vault, a `code-button` block, a `demoSetup.ts` call. Wrap such lines in `%% docs-site: vault-only %%` … `%% docs-site: end %%`, and give the site its own wording in a `%% docs-site: site-only` … `%%` block, as `00 Start.md` does. `npm run gate` does not run `docs:build`, so run `npm run docs:build` after a toolkit upgrade or a demo-vault edit; otherwise the first sign is a failed Pages deploy after the release.

## Releasing

- **A release is cut by `.github/workflows/release.yml`**, a `workflow_dispatch` caller of `@mnaoumov/obsidian-dev-toolkit`'s `obsidian-plugin-release.yml` in bump mode: `gh workflow run release.yml -f bump=<major|minor|patch|x.y.z>`, with `-f dry-run=true` to stop after the release script's dry run. It runs the gate on the head of `main`, pushes the tag, publishes and attests the release, and only then fast-forwards `main`. The local entry is `npm run release` (the script was `version` until 2026-12-10).
- **The workflow does not run the desktop integration suite yet.** A Linux runner has no Obsidian, and `scripts/vitest-config.ts` does not download one there, so the caller passes no `integration-command`. Run `npm run test:integration:desktop` locally before a release.
- **The bump answers for every commit since the last tag.** The release script refuses a `patch` when a `feat` is unreleased, so pick the bump from the whole range, not from the change at hand.

## Testing notes

### Driving the real Android picker by hand

No suite covers the system picker itself. To drive it, hold the emulator from a throwaway `*.android.integration.test.ts` that waits for a file to appear, tap with `adb shell input tap`, and read the note over WebView DevTools (`adb forward tcp:9333 localabstract:webview_devtools_remote_<pid>`). Two traps: any `evalInObsidian` call brings Obsidian to the front, which closes an open picker, and images saved in an earlier temporary vault stay in the picker as blank tiles that cannot be read, so push fresh photos into `/sdcard/DCIM/Camera` and pick those.

### The performance suite

`npm run test:integration:desktop:performance` runs `insert-attachments-batch.desktop-performance.integration.test.ts` on a vault that `scripts/vitest-global-setup-performance.ts` fills with empty notes before Obsidian opens it. `IMA_PERF_FILLER_FILE_COUNT` sets how many (default 20,000; `0` for a quick run). On a loaded machine a 20,000-note vault can miss the harness's fixed 30 s layout-ready window, so set a smaller count there.

### The README hero film

`src/captures/insert-many.desktop-capture.integration.test.ts` records it, and `npm run capture:films` encodes it into `images/films/` (`npm run build` first: the stale-build guard refuses an older build). It opens the command palette on the `Invoke` command, then picks four SVGs through the real file input with the OS dialog suppressed, as the store screenshots do. The last step deletes the saved files, puts the note's text back and reopens it in a fresh tab with the editor blurred, so `encode-demo-films --loop=fail` sees the last frame equal the first. The `capture-films:desktop` and `capture-screenshots:desktop` projects in `scripts/vitest-config.ts` each name their own files, so one capture never re-records the other.

### The mobile screenshot capture suite

`npm run capture:screenshots` writes the two community-store mobile frames. The two frames are captured by **different routes on purpose**, and the difference is load-bearing:

- **Frame 1 — the saved attachments — captures the PAGE** (`captureObsidianScreenshot`), which is byte-reproducible as captured: no status bar and no clock, so re-capturing it produces identical bytes and an unchanged frame leaves no diff.
- **Frame 2 — the command palette — captures the DEVICE** (`captureDeviceScreenshot`), with the soft keyboard raised first. A page capture cannot show a keyboard: it drives Appium in the WebView context, so it photographs the page, and the IME is a system window that is not part of the page. That left this frame as a search field floating over an empty band across three quarters of the image — honest about the DOM and misleading about the phone. Do not put it back on the page capture, and do not switch frame 1 over for consistency — a shot with no focused field gets no keyboard on a real phone either, so raising one there would make the frame less true.
- **Frame 2 is made repeatable by two things, and without either it churns on every run.** The status bar's clock and battery are painted out with `paintOutStatusBar` (height `STATUS_BAR_HEIGHT_IN_PIXELS`, measured on this AVD, not assumed; the helper's clear-of-chrome check fails the capture if it goes stale). The keyboard's suggestion strip used to flip between the keyboard's toolbar and word predictions run to run; `raiseSoftKeyboard` (`obsidian-integration-testing` 17.2.0+) parks the caret at the start of the field so the toolbar is always what shows.
- **Raising the keyboard takes TWO things**, which is why both belong to `obsidian-integration-testing` rather than being copied in here. The AVD is built with a hardware keyboard attached, so Android suppresses the on-screen one entirely — `withSoftKeyboardEnabled` lifts that for the duration of the shot and restores the device exactly, including restoring a setting that had never been written, which takes a delete rather than a write. And a WebView will not ask for an IME on programmatic focus alone: `raiseSoftKeyboard` lands a real touch on the field and then proves geometrically that it lifted, because nothing in the page reports the keyboard — `innerHeight`, `visualViewport` and the modal container all keep their full height with it shown.
- **The field it touches is read off the suite, not assumed.** The command palette renders `.prompt input`, which is not the `.prompt-input` a suggester renders.

### The desktop screenshot capture suite

- **Frame 2, the editor context menu, forces Paste and Paste as plain text to be enabled.** Obsidian disables them from Chromium's `editFlags.canPaste`, which comes from the main process. It is false when the system clipboard holds no text, and also whenever Windows is locked: a locked session denies every process the clipboard, reads and writes alike. So an unattended capture greyed both entries, and the frame's bytes followed the state of the machine. Seeding the clipboard cannot work while the session is locked. Instead, the capture patches `MenuItem.prototype.setDisabled` while the menu is built, and identifies the two items by their `clipboard` section and their icons rather than by title. Do not replace that with a clipboard write.
