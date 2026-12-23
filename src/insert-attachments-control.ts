import type { EditorView } from '@codemirror/view';
import type { PluginNoticeComponent } from '@mnaoumov/obsidian-lib/components/plugin-notice-component';
import type {
  App,
  Editor,
  EditorSelection,
  TFile
} from 'obsidian';

import { EditorSelection as CodeMirrorEditorSelection } from '@codemirror/state';
import { PluginNoticeMode } from '@mnaoumov/obsidian-lib/components/plugin-notice-component';
import { convertAsyncToSync } from '@mnaoumov/typescript-lib/async';
import { castTo } from '@mnaoumov/typescript-lib/object-utils';
import {
  basename,
  extname
} from '@mnaoumov/typescript-lib/path';

import type { PluginSettingsComponent } from './plugin-settings-component.ts';

import {
  getPendingInsertionSelection,
  pendingInsertionEndEffect,
  pendingInsertionStartEffect
} from './pending-insertion-field.ts';

interface InsertAttachmentsControlConstructorParams {
  /**
   * The picker's `accept` filter, such as `image/*`. Left out, the picker accepts every file type.
   */
  readonly accept?: string | undefined;
  readonly app: App;
  readonly editor: Editor;
  readonly pluginNoticeComponent: PluginNoticeComponent;
  readonly pluginSettingsComponent: PluginSettingsComponent;
}

interface PickedFile {
  readonly data: ArrayBuffer;
  readonly filename: string;
}

export class InsertAttachmentsControl {
  private static lastInsertionId = 0;
  private readonly app: App;
  private readonly currentActiveDocument: Document;
  private readonly editor: Editor;
  private readonly fileEl: HTMLInputElement;
  private readonly handleFocusClickBound: (this: void) => void;
  private readonly pluginNoticeComponent: PluginNoticeComponent;
  private readonly pluginSettingsComponent: PluginSettingsComponent;
  private readonly selections: readonly EditorSelection[];
  private timeoutId = 0;

  /*
   * `obsidian-typings` declares `editor.cm` against a second declaration of `@codemirror/view`, so the two
   * `EditorView` types are mutually unassignable. It is the same class at runtime (Obsidian's own CodeMirror,
   * which the build leaves external), so the cast is a type-level identity, not a claim about the value.
   */
  private get editorView(): EditorView {
    return castTo<EditorView>(this.editor.cm);
  }

  public constructor(params: InsertAttachmentsControlConstructorParams) {
    this.app = params.app;
    this.editor = params.editor;
    this.pluginNoticeComponent = params.pluginNoticeComponent;
    this.pluginSettingsComponent = params.pluginSettingsComponent;
    // The file picker takes the focus away from the editor, so the cursor has to be given back once it closes.
    this.selections = this.editor.listSelections();
    this.currentActiveDocument = activeDocument;
    this.handleFocusClickBound = this.handleFocusClick.bind(this);
    this.fileEl = this.currentActiveDocument.body.createEl('input', {
      attr: {
        ...(params.accept !== undefined && { accept: params.accept }),
        multiple: ''
      },
      cls: 'insert-multiple-attachments',
      type: 'file'
    });
    this.fileEl.addEventListener('change', convertAsyncToSync(this.handleChange.bind(this)));
    this.fileEl.addEventListener('cancel', this.handleCancel.bind(this));
    this.fileEl.focus();
    this.fileEl.click();
    window.setTimeout(() => {
      this.currentActiveDocument.addEventListener('focus', this.handleFocusClickBound);
      this.currentActiveDocument.addEventListener('click', this.handleFocusClickBound);
    }, 0);
  }

  private detachFileEl(): void {
    this.fileEl.detach();
  }

  private handleCancel(): void {
    this.removeHandlers();
    this.restoreSelections();
    this.detachFileEl();
  }

  private async handleChange(): Promise<void> {
    this.removeHandlers();
    this.restoreSelections();
    if (!this.fileEl.files) {
      this.detachFileEl();
      return;
    }

    const note = this.app.workspace.getActiveFile();
    if (!note) {
      this.detachFileEl();
      return;
    }

    /*
     * Saving the files takes as long as copying them, and the user may edit the note meanwhile. The insertion
     * point is therefore tracked through every edit rather than locked, so the links land where the cursor was.
     */
    InsertAttachmentsControl.lastInsertionId += 1;
    const insertionId = InsertAttachmentsControl.lastInsertionId;
    this.editorView.dispatch({
      effects: pendingInsertionStartEffect.of({ id: insertionId, selection: this.editorView.state.selection })
    });

    try {
      /*
       * Reading a picked file does not depend on any save, so every file is read at once, before the first save,
       * rather than each read waiting behind the previous file's save.
       */
      const pickedFiles = await this.readPickedFiles([...this.fileEl.files]);
      if (pickedFiles.length === 0) {
        return;
      }

      /*
       * The saves stay one after another: each one picks a free path from the files the vault already has, so two
       * saves running at once could pick the same path and the later write would overwrite the earlier file.
       */
      const attachmentFiles: TFile[] = [];
      for (const { data, filename } of pickedFiles) {
        const extension = extname(filename);
        attachmentFiles.push(await this.saveAttachmentForNote(note, basename(filename, extension), extension.slice(1), data));
      }

      // Generated after every save, against the note's path as it is now, so a rename meanwhile is followed.
      const links = attachmentFiles.map((attachmentFile) => {
        const link = this.app.fileManager.generateMarkdownLink(attachmentFile, note.path);
        return link.startsWith('!') ? link : `!${link}`;
      });

      const linksString = this.pluginSettingsComponent.settings.attachmentLinksPrefix
        + links.join(this.pluginSettingsComponent.settings.attachmentLinksDelimiter)
        + this.pluginSettingsComponent.settings.attachmentLinksSuffix;
      await this.insertLinks(note, insertionId, linksString);
    } finally {
      this.removePendingInsertion(insertionId);
      this.detachFileEl();
    }
  }

  private handleFocusClick(): void {
    const TIMEOUT_IN_MILLISECONDS = 5000;
    this.removeHandlers();
    this.timeoutId = window.setTimeout(this.detachFileEl.bind(this), TIMEOUT_IN_MILLISECONDS);
  }

  private async insertLinks(note: TFile, insertionId: number, linksString: string): Promise<void> {
    if (this.app.vault.getFileByPath(note.path) !== note) {
      this.pluginNoticeComponent.showNotice('The note was deleted, so the saved attachments were not linked from it.');
      return;
    }

    const editorView = this.editorView;
    /*
     * A closed leaf removes its editor from the DOM, and a leaf switched to another note comes back with no
     * pending insertion, so in both cases the tracked point no longer belongs to this note.
     */
    const pendingSelection = editorView.dom.isConnected ? getPendingInsertionSelection(editorView.state, insertionId) : null;
    if (!pendingSelection) {
      await this.app.vault.process(note, (content) => {
        const separator = content === '' || content.endsWith('\n') ? '' : '\n';
        return content + separator + linksString;
      });
      this.pluginNoticeComponent.showNotice('The note was closed while the attachments were saved, so their links were added at its end.');
      return;
    }

    // The user did not move the cursor or edit since the picker closed, so the cursor goes after the links.
    const isUserIdle = pendingSelection.eq(editorView.state.selection);
    const changes = editorView.state.changes(pendingSelection.ranges.map((range) => ({
      from: range.from,
      insert: linksString,
      to: range.to
    })));
    editorView.dispatch({
      changes,
      effects: pendingInsertionEndEffect.of(insertionId),
      userEvent: 'input.paste',
      ...(isUserIdle && {
        scrollIntoView: true,
        selection: CodeMirrorEditorSelection.create(
          pendingSelection.ranges.map((range) => CodeMirrorEditorSelection.cursor(changes.mapPos(range.to, 1))),
          pendingSelection.mainIndex
        )
      })
    });

    if (isUserIdle) {
      this.editor.focus();
    }
  }

  /*
   * A picked file can be unreadable: a phone's photo picker also offers photos that were deleted meanwhile or are
   * stored only in the cloud. Such a file is left out and named to the user, and the other files are still inserted.
   */
  private async readPickedFiles(files: readonly File[]): Promise<PickedFile[]> {
    const pickedFiles: PickedFile[] = [];
    const unreadableFilenames: string[] = [];
    const results = await Promise.allSettled(files.map((file) => file.arrayBuffer()));
    for (const [index, file] of files.entries()) {
      const filename = basename(file.name);
      const result = results[index];
      if (result?.status === 'fulfilled') {
        pickedFiles.push({ data: result.value, filename });
      } else {
        unreadableFilenames.push(filename);
        console.error(`Could not read the picked file: ${filename}`, result?.reason);
      }
    }

    if (unreadableFilenames.length > 0) {
      this.pluginNoticeComponent.showNotice(
        `Could not read ${String(unreadableFilenames.length)} of ${String(files.length)} picked files, so they were not inserted: ${unreadableFilenames.join(', ')}. They may have been deleted, or be stored only in the cloud.`,
        // Files are missing from the note, so the notice stays until it is read, and no later notice replaces it.
        { mode: PluginNoticeMode.Separate, shouldAutoHide: false }
      );
    }

    return pickedFiles;
  }

  private removeHandlers(): void {
    this.currentActiveDocument.removeEventListener('focus', this.handleFocusClickBound);
    this.currentActiveDocument.removeEventListener('click', this.handleFocusClickBound);
    window.clearTimeout(this.timeoutId);
  }

  private removePendingInsertion(insertionId: number): void {
    const editorView = this.editorView;
    if (getPendingInsertionSelection(editorView.state, insertionId)) {
      editorView.dispatch({ effects: pendingInsertionEndEffect.of(insertionId) });
    }
  }

  private restoreSelections(): void {
    this.editor.focus();
    this.editor.setSelections([...this.selections]);
  }

  /*
   * `app.saveAttachment` places the file by the ACTIVE note, and so do the plugins that patch it, which is where
   * their own naming and conversion live, so it is called rather than bypassed. The user may have switched to
   * another note while the earlier files were saved, though. Obsidian reads the active note as the call starts,
   * before its first `await`, so answering with the captured note for that synchronous start places the file by
   * the right note, and the answer reaches no other code: nothing else runs until the call yields.
   */
  private saveAttachmentForNote(note: TFile, name: string, extension: string, data: ArrayBuffer): Promise<TFile> {
    const workspace = this.app.workspace;
    if (workspace.getActiveFile() === note) {
      return this.app.saveAttachment(name, extension, data);
    }

    // Another plugin's patch sits on the instance; Obsidian's own method sits on the prototype, with nothing to restore.
    const ownGetActiveFileDescriptor = Object.getOwnPropertyDescriptor(workspace, 'getActiveFile');
    workspace.getActiveFile = (): TFile => note;
    try {
      return this.app.saveAttachment(name, extension, data);
    } finally {
      if (ownGetActiveFileDescriptor) {
        Object.defineProperty(workspace, 'getActiveFile', ownGetActiveFileDescriptor);
      } else {
        Reflect.deleteProperty(workspace, 'getActiveFile');
      }
    }
  }
}
