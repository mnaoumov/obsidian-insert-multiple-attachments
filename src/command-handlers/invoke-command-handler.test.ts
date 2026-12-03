import type { PluginNoticeComponent } from '@mnaoumov/obsidian-lib/components/plugin-notice-component';
import type {
  App,
  Editor,
  MarkdownFileInfo
} from 'obsidian';

import { castTo } from '@mnaoumov/typescript-lib/object-utils';
import { strictProxy } from '@mnaoumov/typescript-test-toolkit/strict-proxy';
import {
  beforeEach,
  describe,
  expect,
  it,
  vi
} from 'vitest';

import type { PluginSettingsComponent } from '../plugin-settings-component.ts';

import { InvokeCommandHandler } from './invoke-command-handler.ts';

interface EditorMenuGate {
  readonly shouldAddToEditorMenu: () => boolean;
}

const hoisted = vi.hoisted(() => ({
  mockInsertAttachmentsControlConstructor: vi.fn()
}));

vi.mock('../insert-attachments-control.ts', () => ({
  InsertAttachmentsControl: hoisted.mockInsertAttachmentsControlConstructor
}));

function createHandler(
  app?: App,
  pluginSettingsComponent?: PluginSettingsComponent,
  pluginNoticeComponent?: PluginNoticeComponent
): InvokeCommandHandler {
  return new InvokeCommandHandler({
    app: app ?? strictProxy<App>({}),
    pluginNoticeComponent: pluginNoticeComponent ?? strictProxy<PluginNoticeComponent>({}),
    pluginSettingsComponent: pluginSettingsComponent ?? strictProxy<PluginSettingsComponent>({})
  });
}

describe('InvokeCommandHandler', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should create an instance', (): void => {
    expect(createHandler()).toBeInstanceOf(InvokeCommandHandler);
  });

  it('should set correct id', (): void => {
    expect(createHandler().buildCommand().id).toBe('invoke');
  });

  it('should set correct icon', (): void => {
    expect(createHandler().buildCommand().icon).toBe('lucide-paperclip');
  });

  it('should set correct name', (): void => {
    expect(createHandler().buildCommand().name).toBe('Invoke');
  });

  it('should build a command with an editorCheckCallback', (): void => {
    const command = createHandler().buildCommand();

    expect(command.id).toBe('invoke');
    expect(command.editorCheckCallback).toBeDefined();
  });

  it('should create InsertAttachmentsControl when the command executes', (): void => {
    const app = strictProxy<App>({});
    const pluginSettingsComponent = strictProxy<PluginSettingsComponent>({});
    const pluginNoticeComponent = strictProxy<PluginNoticeComponent>({});
    const handler = createHandler(app, pluginSettingsComponent, pluginNoticeComponent);

    const editor = strictProxy<Editor>({});
    const context = strictProxy<MarkdownFileInfo>({});
    const command = handler.buildCommand();
    command.editorCheckCallback?.(false, editor, context);

    expect(hoisted.mockInsertAttachmentsControlConstructor).toHaveBeenCalledWith({
      app,
      editor,
      pluginNoticeComponent,
      pluginSettingsComponent
    });
  });

  it('should not create InsertAttachmentsControl when only checking', (): void => {
    const handler = createHandler();

    const editor = strictProxy<Editor>({});
    const context = strictProxy<MarkdownFileInfo>({});
    const command = handler.buildCommand();
    const result = command.editorCheckCallback?.(true, editor, context);

    expect(result).toBe(true);
    expect(hoisted.mockInsertAttachmentsControlConstructor).not.toHaveBeenCalled();
  });

  it('should add to the editor menu', (): void => {
    expect(castTo<EditorMenuGate>(createHandler()).shouldAddToEditorMenu()).toBe(true);
  });

  it('should be a menu command, so the command switches list it', (): void => {
    expect(createHandler().isMenuCommand()).toBe(true);
  });
});
