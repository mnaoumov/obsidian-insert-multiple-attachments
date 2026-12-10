/**
 * @file
 *
 * Records the README's hero film: one run of the plugin's command picks four files, and the note gains an
 * embed for each of them.
 *
 * It writes PNG frames and a manifest into `demo-films/insert-many/` through `startFilm()`, and
 * `npm run capture:films` then encodes them into `images/films/` with `encode-demo-films`. The frames are
 * ignored by git; the GIF, the MP4 and the poster are committed.
 *
 * **The picker is an OS dialog**, which cannot be filmed and would block the run. So the film drives the
 * plugin's real path with the dialog suppressed, as the store screenshots do:
 * `HTMLInputElement.prototype.click` is stubbed while the command builds its input, the input is handed a
 * `DataTransfer` of files, and a `change` event is dispatched, which is what picking those files produces.
 * Everything after that is the plugin's own code saving and embedding them.
 *
 * **The film ends on the frame it began with**, so the GIF does not jump when it repeats: the last step
 * deletes the saved files, puts the note's text back and reopens it in a fresh tab, since a tab's lit back
 * arrow alone fails `encode-demo-films --loop=fail`. The editor is blurred before each still, so no caret
 * blink tells the two frames apart.
 *
 * Excluded from `npm run test:integration` by its file name, and routed by file to the
 * `capture-films:desktop` project in `scripts/vitest-config.ts`.
 */

import { startFilm } from '@mnaoumov/obsidian-dev-toolkit/demo-films/film-recorder';
import { join } from 'node:path';
import process from 'node:process';
// Renamed on purpose: a module-scope `sleep` would shadow the Obsidian runtime global the closures call.
import { setTimeout as sleepInNode } from 'node:timers/promises';
import {
  applyObsidianTheme,
  captureObsidianScreenshot,
  evalInObsidian,
  pollInObsidian,
  readPngDimensions
} from 'obsidian-integration-testing';
import { getTemporaryVault } from 'obsidian-integration-testing/vitest-global-setup-plugin';
import {
  beforeAll,
  describe,
  expect,
  it
} from 'vitest';

/**
 * A File Explorer row, reduced to the collapse toggle the attachment folder has to be opened with.
 */
interface CollapsibleFileItem {
  readonly collapsed?: boolean;
  readonly setCollapsed?: (this: void, isCollapsed: boolean) => Promise<void>;
}

/**
 * The File Explorer view, reduced to its rows.
 */
interface FileExplorerView {
  readonly fileItems: Record<string, CollapsibleFileItem>;
}

const PLUGIN_ID = 'insert-multiple-attachments';

/**
 * The README film shape: 1200x720 CSS pixels, shown at width 600.
 */
const WIDTH_IN_PIXELS = 1200;
const HEIGHT_IN_PIXELS = 720;

const FILMS_DIRECTORY = join(process.cwd(), 'demo-films');
const FILM_NAME = 'insert-many';

const WAIT_TIMEOUT_IN_MILLISECONDS = 60_000;
const TEST_TIMEOUT_IN_MILLISECONDS = 600_000;

/**
 * A render settle: a poll can say the state behind a frame has arrived, never that its pixels have.
 */
const SETTLE_DELAY_IN_MILLISECONDS = 1500;

const EXPLORER_WIDTH_IN_PIXELS = 300;

const NOTE_PATH = 'Design review.md';
const NOTE_CONTENT = '# Design review\n\nAttachments from today:\n\n';
const ATTACHMENT_FOLDER = 'Attachments';

/**
 * The files the film picks. Four make the point that one run handles many, and every embed still fits
 * the frame.
 */
const PICKED_FILE_NAMES = ['bar chart.svg', 'flow diagram.svg', 'wireframe.svg', 'logo.svg'];

const COMMAND_PALETTE_QUERY = 'insert multiple attachments invoke';

beforeAll(async () => {
  const vault = getTemporaryVault();

  vault.populate({
    [`${ATTACHMENT_FOLDER}/.keep.md`]: '',
    [NOTE_PATH]: NOTE_CONTENT
  });
  await vault.syncToDevice();

  await applyObsidianTheme({ theme: 'dark', vaultPath: vaultPath() });

  await pollInObsidian({
    input: { attachmentFolder: ATTACHMENT_FOLDER, explorerWidthInPixels: EXPLORER_WIDTH_IN_PIXELS, notePath: NOTE_PATH },
    poll({ app, notePath }): boolean {
      return Boolean(app.vault.getFileByPath(notePath));
    },
    async start({ app, attachmentFolder, explorerWidthInPixels, lib: { useVaultConfig } }): Promise<void> {
      // Set through the harness rather than `vault.setConfig`, so a late `vault.reloadConfig` cannot undo it
      // mid-film.
      await useVaultConfig({ values: { attachmentFolderPath: attachmentFolder, showInlineTitle: false } });
      app.updateInlineTitleDisplay();

      // The vault switcher would show the harness's generated `temp-vault-XXXXXX` name, and the placeholder
      // note that keeps the attachment folder alive is no part of the story.
      const style = createEl('style');
      style.textContent = '.workspace-drawer-vault-switcher, .workspace-drawer-header-switcher, .workspace-sidedock-vault-profile { visibility: hidden; }'
        + ' .nav-file:has(> [data-path$="/.keep.md"]) { display: none; }';
      document.head.append(style);

      const { leftSplit, rightSplit } = app.workspace;
      rightSplit.collapse();
      leftSplit.expand();
      if ('setSize' in leftSplit) {
        leftSplit.setSize(explorerWidthInPixels);
      }
      const fileExplorerLeaf = app.workspace.getLeavesOfType('file-explorer')[0];
      if (fileExplorerLeaf) {
        await app.workspace.revealLeaf(fileExplorerLeaf);
      }
    },
    timeoutInMilliseconds: WAIT_TIMEOUT_IN_MILLISECONDS,
    timeoutMessage: 'the staged note never reached the vault',
    until: (hasNote: boolean): boolean => hasNote,
    vaultPath: vaultPath()
  });

  await sleepInNode(SETTLE_DELAY_IN_MILLISECONDS);
}, TEST_TIMEOUT_IN_MILLISECONDS);

describe('desktop demo film', () => {
  it('insert-many - four files inserted by one run', async () => {
    await openNoteInFreshTab();
    await expandExplorer();

    const film = await startFilm({ filmsFolder: FILMS_DIRECTORY, name: FILM_NAME, theme: 'dark' });

    await film.shot(await shoot(), { caption: 'A note waiting for today\'s attachments', hold: 2 });

    await openCommandPalette();
    await film.shot(await shoot(), { caption: 'Run Insert Multiple Attachments: Invoke', hold: 2 });
    await closeCommandPalette();

    expect(await pickAttachments()).toBe(PICKED_FILE_NAMES.length);
    await expandExplorer();
    await blurEditor();
    await film.shot(await shoot(), { caption: 'Pick four files: four embeds in one run', hold: 3 });

    await resetNote();
    await openNoteInFreshTab();
    await expandExplorer();
    await film.shot(await shoot(), { caption: 'A note waiting for today\'s attachments', hold: 0.5 });

    const manifest = await film.finish();
    expect(manifest.frames).toHaveLength(4);
  }, TEST_TIMEOUT_IN_MILLISECONDS);
});

/**
 * Takes the focus out of the editor, so no caret blink differs between two frames of the same note.
 */
async function blurEditor(): Promise<void> {
  await evalInObsidian({
    callback() {
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
    },
    vaultPath: vaultPath()
  });
  await sleepInNode(SETTLE_DELAY_IN_MILLISECONDS);
}

async function closeCommandPalette(): Promise<void> {
  await pollInObsidian({
    poll(): boolean {
      return !document.querySelector('.prompt');
    },
    async start({ lib: { pressKey } }): Promise<void> {
      const input = document.querySelector('.prompt .prompt-input');
      if (input instanceof HTMLElement) {
        input.focus();
      }
      await pressKey({ key: 'Escape' });
    },
    timeoutInMilliseconds: WAIT_TIMEOUT_IN_MILLISECONDS,
    timeoutMessage: 'the command palette never closed',
    until: (isClosed: boolean): boolean => isClosed,
    vaultPath: vaultPath()
  });
  await sleepInNode(SETTLE_DELAY_IN_MILLISECONDS);
}

/**
 * Expands every folder of the File Explorer, so the saved attachments show as rows.
 */
async function expandExplorer(): Promise<void> {
  await evalInObsidian({
    async callback({ app }) {
      const fileExplorerView = app.workspace.getLeavesOfType('file-explorer')[0]?.view as FileExplorerView | undefined;
      for (const item of Object.values(fileExplorerView?.fileItems ?? {})) {
        if (item.collapsed === true) {
          await item.setCollapsed?.(false);
        }
      }
    },
    vaultPath: vaultPath()
  });
  await sleepInNode(SETTLE_DELAY_IN_MILLISECONDS);
}

/**
 * Opens the command palette and types the query that finds the plugin's command.
 */
async function openCommandPalette(): Promise<void> {
  await pollInObsidian({
    input: { query: COMMAND_PALETTE_QUERY },
    poll(): boolean {
      return document.querySelectorAll('.prompt .suggestion-item').length > 0;
    },
    start({ app, query }): void {
      app.commands.executeCommandById('command-palette:open');
      const input = document.querySelector('.prompt .prompt-input');
      if (!(input instanceof HTMLInputElement)) {
        throw new TypeError('The command palette did not open.');
      }
      input.value = query;
      input.dispatchEvent(new Event('input'));
    },
    timeoutInMilliseconds: WAIT_TIMEOUT_IN_MILLISECONDS,
    timeoutMessage: 'the command palette never listed the command',
    until: (hasSuggestions: boolean): boolean => hasSuggestions,
    vaultPath: vaultPath()
  });
  await sleepInNode(SETTLE_DELAY_IN_MILLISECONDS);
}

/**
 * Opens the note in a fresh tab in Live Preview, with the cursor at its end, and closes every other tab,
 * so no tab carries a history whose lit back arrow would differ between the first and the last frame.
 */
async function openNoteInFreshTab(): Promise<void> {
  await pollInObsidian({
    input: { notePath: NOTE_PATH },
    poll({ app, notePath }): boolean {
      return app.workspace.getActiveFile()?.path === notePath && Boolean(document.querySelector('.markdown-source-view .cm-content'));
    },
    async start({ app, notePath }): Promise<void> {
      const file = app.vault.getFileByPath(notePath);
      if (!file) {
        throw new Error(`The note is missing: ${notePath}`);
      }

      const previousLeaves = [...app.workspace.getLeavesOfType('markdown'), ...app.workspace.getLeavesOfType('empty')];
      const leaf = app.workspace.getLeaf('tab');
      await leaf.openFile(file, { active: true, state: { mode: 'source', source: false } });
      for (const previousLeaf of previousLeaves) {
        if (previousLeaf !== leaf) {
          previousLeaf.detach();
        }
      }
    },
    timeoutInMilliseconds: WAIT_TIMEOUT_IN_MILLISECONDS,
    timeoutMessage: `the note never opened: ${NOTE_PATH}`,
    until: (isOpen: boolean): boolean => isOpen,
    vaultPath: vaultPath()
  });
  await sleepInNode(SETTLE_DELAY_IN_MILLISECONDS);
  await blurEditor();
}

/**
 * Runs the plugin's command with the OS dialog suppressed, hands its file input the staged files, and
 * waits for the note to gain an embed for each.
 *
 * @returns How many of the picked files the note embeds.
 */
async function pickAttachments(): Promise<number> {
  await pollInObsidian({
    input: { fileNames: PICKED_FILE_NAMES, notePath: NOTE_PATH, pluginId: PLUGIN_ID },
    async poll({ app, fileNames, notePath }): Promise<boolean> {
      const file = app.vault.getFileByPath(notePath);
      if (!file) {
        return false;
      }
      const content = await app.vault.read(file);
      return fileNames.every((fileName) => content.includes(fileName)) && document.querySelectorAll('.cm-content img').length >= fileNames.length;
    },
    start({ app, fileNames, obsidianModule, pluginId }): void {
      const editor = app.workspace.getActiveViewOfType(obsidianModule.MarkdownView)?.editor;
      if (!editor) {
        throw new Error('No editor is active.');
      }
      editor.focus();
      editor.setCursor(editor.lastLine(), editor.getLine(editor.lastLine()).length);

      // Suppressed for exactly as long as the command builds its input: a real click opens the OS file
      // dialog, which cannot be filmed and blocks the run behind it.
      const originalClick = HTMLInputElement.prototype.click;
      HTMLInputElement.prototype.click = (): void => undefined;
      let inputEl: Element | null;
      try {
        if (!app.commands.executeCommandById(`${pluginId}:invoke`)) {
          throw new Error('The invoke command did not run.');
        }
        inputEl = document.querySelector('input.insert-multiple-attachments');
      } finally {
        HTMLInputElement.prototype.click = originalClick;
      }

      if (!(inputEl instanceof HTMLInputElement)) {
        throw new TypeError('The plugin did not create its file input.');
      }

      // A DataTransfer is the only way to give an input a FileList, and it is exactly the object the
      // browser hands it after a real pick.
      const transfer = new DataTransfer();
      for (const [index, fileName] of fileNames.entries()) {
        transfer.items.add(new File([buildSvg(index, fileName)], fileName, { type: 'image/svg+xml' }));
      }
      inputEl.files = transfer.files;
      inputEl.dispatchEvent(new Event('change'));

      /**
       * Builds a small labelled SVG, so each embed is visibly its own file.
       *
       * @param index - Which file this is.
       * @param label - The file name, drawn into the image.
       * @returns The SVG source.
       */
      function buildSvg(index: number, label: string): string {
        const HUE_STEP = 60;
        const hue = index * HUE_STEP;
        return '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="84">'
          + `<rect width="160" height="84" rx="8" fill="hsl(${String(hue)} 45% 45%)"/>`
          + '<text x="80" y="47" font-family="sans-serif" font-size="15" fill="white" text-anchor="middle">'
          + `${label.replace('.svg', '')}</text></svg>`;
      }
    },
    timeoutInMilliseconds: WAIT_TIMEOUT_IN_MILLISECONDS,
    timeoutMessage: 'the picked files were never all embedded',
    until: (isEmbedded: boolean): boolean => isEmbedded,
    vaultPath: vaultPath()
  });
  await sleepInNode(SETTLE_DELAY_IN_MILLISECONDS);

  return await evalInObsidian({
    async callback({ app, fileNames, notePath }) {
      const file = app.vault.getFileByPath(notePath);
      const content = file ? await app.vault.read(file) : '';
      return fileNames.filter((fileName) => content.includes(fileName) && Boolean(app.vault.getFileByPath(`Attachments/${fileName}`))).length;
    },
    input: { fileNames: PICKED_FILE_NAMES, notePath: NOTE_PATH },
    vaultPath: vaultPath()
  });
}

/**
 * Deletes the saved attachments and puts the note's text back, so the last frame is the first.
 */
async function resetNote(): Promise<void> {
  await pollInObsidian({
    input: { attachmentFolder: ATTACHMENT_FOLDER, fileNames: PICKED_FILE_NAMES, noteContent: NOTE_CONTENT, notePath: NOTE_PATH },
    async poll({ app, attachmentFolder, fileNames, noteContent, notePath }): Promise<boolean> {
      const file = app.vault.getFileByPath(notePath);
      const content = file ? await app.vault.read(file) : '';
      return content === noteContent && fileNames.every((fileName) => !app.vault.getFileByPath(`${attachmentFolder}/${fileName}`));
    },
    async start({ app, attachmentFolder, fileNames, noteContent, notePath }): Promise<void> {
      for (const fileName of fileNames) {
        const attachment = app.vault.getFileByPath(`${attachmentFolder}/${fileName}`);
        if (attachment) {
          await app.vault.delete(attachment);
        }
      }
      const file = app.vault.getFileByPath(notePath);
      if (file) {
        await app.vault.modify(file, noteContent);
      }
    },
    timeoutInMilliseconds: WAIT_TIMEOUT_IN_MILLISECONDS,
    timeoutMessage: 'the note and its attachment folder never returned to their first state',
    until: (isReset: boolean): boolean => isReset,
    vaultPath: vaultPath()
  });
  await sleepInNode(SETTLE_DELAY_IN_MILLISECONDS);
}

async function shoot(): Promise<Uint8Array> {
  const bytes = await captureObsidianScreenshot({
    heightInPixels: HEIGHT_IN_PIXELS,
    vaultPath: vaultPath(),
    widthInPixels: WIDTH_IN_PIXELS
  });

  expect(readPngDimensions(bytes)).toStrictEqual({
    heightInPixels: HEIGHT_IN_PIXELS,
    widthInPixels: WIDTH_IN_PIXELS
  });

  return bytes;
}

function vaultPath(): string {
  return getTemporaryVault().path;
}
