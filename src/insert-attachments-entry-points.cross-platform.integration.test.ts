/**
 * @file
 *
 * Integration suite exercising the two GUI entry points added for issue #8 — the ribbon icon
 * and the editor right-click menu item — against a live Obsidian instance.
 *
 * The OS-native file picker cannot be automated, but the flow underneath it can: the plugin opens a
 * hidden `<input type="file">` and only ever reads `input.files` on the `change` event. So each
 * scenario opens a note, triggers the entry point, suppresses the native picker by shadowing
 * `HTMLInputElement.prototype.click`, populates the input via a `DataTransfer`, dispatches `change`,
 * and asserts the two attachments were saved and embedded into the note joined by the default
 * delimiter.
 *
 * Named `*.cross-platform.integration.test.ts`, so the desktop AND android projects both
 * collect it and the same flow is verified on each.
 */

import type {
  Menu,
  MenuItem
} from 'obsidian';

import { evalInObsidian } from 'obsidian-integration-testing';
import { getTemporaryVault } from 'obsidian-integration-testing/vitest-global-setup-plugin';
import {
  describe,
  expect,
  it
} from 'vitest';

const RIBBON_TITLE = 'Insert Multiple Attachments';
const MENU_ITEM_TITLE = 'Insert multiple attachments';

// Vitest's own timeout, on the Node side of the transport, so the per-closure cap below does not apply to it.
const TEST_TIMEOUT_IN_MILLISECONDS = 60_000;

interface CommandSwitchesResult {
  readonly isInMenuByDefault: boolean;
  readonly isInMenuWhenHidden: boolean;
  readonly isInSubmenuByDefault: boolean;
  readonly isInSubmenuWhenGrouped: boolean;
}

interface LibraryRecordComponent {
  readonly getLibraryRecordValue: (key: string) => unknown;
  readonly setLibraryRecordValue: (key: string, value: unknown) => Promise<void>;
}

interface PluginWithSettingsComponent {
  readonly pluginSettingsComponent: LibraryRecordComponent;
}

interface ScenarioResult {
  readonly attachmentAExists: boolean;
  readonly attachmentBExists: boolean;
  readonly content: string;
  readonly fileNameA: string;
  readonly fileNameB: string;
  readonly itemFound: boolean;
  readonly triggered: boolean;
}
describe('Insert multiple attachments entry points', () => {
  it('inserts the picked attachments when the ribbon icon is clicked', async () => {
    const result = await runInsertScenario('ribbon');

    expect(result.triggered).toBe(true);
    assertAttachmentsInserted(result);
  }, TEST_TIMEOUT_IN_MILLISECONDS);

  it('inserts the picked attachments when the editor context-menu item is invoked', async () => {
    const result = await runInsertScenario('contextMenu');

    expect(result.triggered).toBe(true);
    expect(result.itemFound).toBe(true);
    assertAttachmentsInserted(result);
  }, TEST_TIMEOUT_IN_MILLISECONDS);

  it('follows the command switches in the editor context menu', async () => {
    const result = await runCommandSwitchesScenario();

    expect(result).toEqual({
      isInMenuByDefault: true,
      isInMenuWhenHidden: false,
      isInSubmenuByDefault: false,
      isInSubmenuWhenGrouped: true
    });
  }, TEST_TIMEOUT_IN_MILLISECONDS);
});

function assertAttachmentsInserted(result: ScenarioResult): void {
  expect(result.attachmentAExists).toBe(true);
  expect(result.attachmentBExists).toBe(true);

  // Default settings: no prefix/suffix, a blank-line delimiter, so the note holds exactly two embeds.
  const parts = result.content.split('\n\n');
  expect(parts).toHaveLength(2);
  expect(parts[0]).toContain(result.fileNameA);
  expect(parts[1]).toContain(result.fileNameB);
}

async function runCommandSwitchesScenario(): Promise<CommandSwitchesResult> {
  return evalInObsidian({
    async callback({
      app,
      lib: { waitUntil },
      menuItemTitle,
      obsidianModule,
      pluginId
    }): Promise<CommandSwitchesResult> {
      const WAIT_TIMEOUT_IN_MILLISECONDS = 6000;
      const notePath = `ima-switches-${Date.now().toString()}.md`;
      const note = await app.vault.create(notePath, '');
      const plugin: unknown = app.plugins.getPlugin(pluginId);
      const settingsComponent = (plugin as PluginWithSettingsComponent).pluginSettingsComponent;
      const originalSwitches = settingsComponent.getLibraryRecordValue('commandSwitches');

      try {
        await app.workspace.getLeaf(true).openFile(note);
        await waitUntil({
          message: 'note did not become the active editor',
          predicate: () => app.workspace.getActiveViewOfType(obsidianModule.MarkdownView)?.file?.path === notePath,
          timeoutInMilliseconds: WAIT_TIMEOUT_IN_MILLISECONDS
        });

        await settingsComponent.setLibraryRecordValue('commandSwitches', undefined);
        const defaultMenu = buildEditorMenu();
        await settingsComponent.setLibraryRecordValue('commandSwitches', { shouldAddCommandsToSubmenu: true });
        const groupedMenu = buildEditorMenu();
        await settingsComponent.setLibraryRecordValue('commandSwitches', { hiddenCommandIds: ['invoke'] });

        return {
          isInMenuByDefault: findItem(defaultMenu) !== null,
          isInMenuWhenHidden: findItem(buildEditorMenu()) !== null,
          isInSubmenuByDefault: isInSubmenu(defaultMenu),
          isInSubmenuWhenGrouped: isInSubmenu(groupedMenu)
        };
      } finally {
        await settingsComponent.setLibraryRecordValue('commandSwitches', originalSwitches);
        await app.fileManager.trashFile(note);
      }

      function buildEditorMenu(): Menu {
        const menu = new obsidianModule.Menu();
        const view = app.workspace.getActiveViewOfType(obsidianModule.MarkdownView);
        if (view) {
          app.workspace.trigger('editor-menu', menu, view.editor, view);
        }
        return menu;
      }

      function findItem(menu: Menu): MenuItem | null {
        return menu.items.find((item): item is MenuItem => 'titleEl' in item && item.titleEl.textContent === menuItemTitle) ?? null;
      }

      function isInSubmenu(menu: Menu): boolean {
        const section = findItem(menu)?.section;
        return section !== undefined && Object.hasOwn(menu.submenuConfigs, section);
      }
    },
    input: {
      menuItemTitle: MENU_ITEM_TITLE,
      pluginId: 'insert-multiple-attachments'
    },
    vaultPath: getTemporaryVault().path
  });
}

async function runInsertScenario(scenarioMode: 'contextMenu' | 'ribbon'): Promise<ScenarioResult> {
  return evalInObsidian({
    async callback({
      app,
      lib: { waitUntil },
      menuItemTitle,
      mode,
      obsidianModule,
      ribbonTitle
    }): Promise<ScenarioResult> {
      /*
       * Under the transport's ~30s per-closure cap, not at it.
       * Four waits share this one budget, so at 20_000 apiece the closure declared 80s.
       * The eval is killed at the cap first and reported as a bare transport timeout.
       * That names the harness rather than the wait that overran.
       * All four wait on sub-second work - a leaf opening a note just created, a ribbon icon mounted at
       * plugin load, an <input> the plugin creates synchronously, and two 4-byte files saved into the
       * vault - so the smaller ceiling costs nothing.
       */
      const WAIT_TIMEOUT_IN_MILLISECONDS = 6000;

      const stamp = `${Date.now().toString()}-${Math.floor(performance.now()).toString()}`;
      const notePath = `ima-${mode}-${stamp}.md`;
      const fileNameA = `ima-a-${stamp}.png`;
      const fileNameB = `ima-b-${stamp}.png`;

      const existingNote = app.vault.getAbstractFileByPath(notePath);
      if (existingNote) {
        await app.fileManager.trashFile(existingNote);
      }

      const note = await app.vault.create(notePath, '');
      const leaf = app.workspace.getLeaf(true);
      await leaf.openFile(note);

      await waitUntil({
        message: 'note did not become the active editor',
        predicate: () => {
          const view = app.workspace.getActiveViewOfType(obsidianModule.MarkdownView);
          return view?.file?.path === notePath && Boolean(view.editor);
        },
        timeoutInMilliseconds: WAIT_TIMEOUT_IN_MILLISECONDS
      });

      const view = app.workspace.getActiveViewOfType(obsidianModule.MarkdownView);
      const editor = view?.editor;

      let isTriggered = false;
      let isItemFound = false;
      let content = '';

      // The plugin opens the OS file picker by clicking a hidden <input type="file"> in its
      // constructor. Shadow the click so no native dialog appears; the files are supplied directly below.
      HTMLInputElement.prototype.click = (): void => {
        // Intentionally suppress the native file picker during the test.
      };

      try {
        if (view && editor) {
          if (mode === 'ribbon') {
            await waitUntil({
              message: 'ribbon icon was not rendered',
              predicate: () => document.querySelector(`[aria-label="${CSS.escape(ribbonTitle)}"]`) !== null,
              timeoutInMilliseconds: WAIT_TIMEOUT_IN_MILLISECONDS
            });
            const ribbonEl = document.querySelector<HTMLElement>(`[aria-label="${CSS.escape(ribbonTitle)}"]`);
            if (ribbonEl) {
              isTriggered = true;
              ribbonEl.click();
            }
          } else {
            const menu = new obsidianModule.Menu();
            app.workspace.trigger('editor-menu', menu, editor, view);
            const menuItem = menu.items.find((item): item is MenuItem => 'titleEl' in item && item.titleEl.textContent === menuItemTitle);
            isItemFound = menuItem !== undefined;
            if (menuItem) {
              isTriggered = true;
              menuItem.callback?.();
            }
          }

          if (isTriggered) {
            await waitUntil({
              message: 'file input was not created',
              predicate: () => document.querySelector('input.insert-multiple-attachments') !== null,
              timeoutInMilliseconds: WAIT_TIMEOUT_IN_MILLISECONDS
            });

            const input = document.querySelector<HTMLInputElement>('input.insert-multiple-attachments');
            if (input) {
              const dataTransfer = new DataTransfer();
              dataTransfer.items.add(new File([new Uint8Array([1, 2, 3, 4])], fileNameA, { type: 'image/png' }));
              dataTransfer.items.add(new File([new Uint8Array([5, 6, 7, 8])], fileNameB, { type: 'image/png' }));
              input.files = dataTransfer.files;
              input.dispatchEvent(new Event('change'));

              await waitUntil({
                message: 'attachments were not inserted into the note',
                predicate: async () => {
                  const current = await app.vault.read(note);
                  return current.includes(fileNameA) && current.includes(fileNameB);
                },
                timeoutInMilliseconds: WAIT_TIMEOUT_IN_MILLISECONDS
              });
              content = await app.vault.read(note);
            }
          }
        }
      } finally {
        Reflect.deleteProperty(HTMLInputElement.prototype, 'click');
      }

      const paths = app.vault.getFiles().map((file) => file.path);
      const attachmentAPath = paths.find((path) => path.endsWith(fileNameA)) ?? null;
      const attachmentBPath = paths.find((path) => path.endsWith(fileNameB)) ?? null;

      for (const path of [notePath, attachmentAPath, attachmentBPath]) {
        if (!path) {
          continue;
        }

        const file = app.vault.getAbstractFileByPath(path);
        if (file) {
          await app.fileManager.trashFile(file);
        }
      }

      return {
        attachmentAExists: attachmentAPath !== null,
        attachmentBExists: attachmentBPath !== null,
        content,
        fileNameA,
        fileNameB,
        itemFound: isItemFound,
        triggered: isTriggered
      };
    },
    input: {
      menuItemTitle: MENU_ITEM_TITLE,
      mode: scenarioMode,
      ribbonTitle: RIBBON_TITLE
    },
    vaultPath: getTemporaryVault().path
  });
}
