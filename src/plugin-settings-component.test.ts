import type { DataHandler } from '@mnaoumov/obsidian-lib/data-handler';
import type { PluginEventSource } from '@mnaoumov/obsidian-lib/plugin/plugin-event-source';
import type { AsyncEventRef } from '@mnaoumov/typescript-lib/async-events';
import type { GenericObject } from '@mnaoumov/typescript-lib/type-guards';

import { PluginSettingsComponentBase } from '@mnaoumov/obsidian-lib/components/plugin-settings-component';
import {
  noop,
  noopAsync
} from '@mnaoumov/typescript-lib/function';
import { strictProxy } from '@mnaoumov/typescript-test-toolkit/strict-proxy';
import {
  describe,
  expect,
  it,
  vi
} from 'vitest';

import { PluginSettingsComponent } from './plugin-settings-component.ts';
import { PluginSettings } from './plugin-settings.ts';

class MockDataHandler implements DataHandler {
  public loadData = vi.fn(() => Promise.resolve(this.data));

  private _data: unknown;

  public saveData = vi.fn((data: unknown) => {
    this._data = data;
    return noopAsync();
  });

  public get data(): unknown {
    return this._data;
  }

  public constructor(data: GenericObject) {
    this._data = data;
  }
}

async function createLoadedComponent(data: GenericObject): Promise<PluginSettingsComponent> {
  const component = new PluginSettingsComponent({
    dataHandler: new MockDataHandler(data),
    pluginEventSource: createMockPluginEventSource()
  });
  await component.loadWithPromises();
  return component;
}

function createMockPluginEventSource(): PluginEventSource {
  const source: PluginEventSource = strictProxy<PluginEventSource>({
    offref: noop,
    on(name: string, callback: () => void, thisArgument?: unknown): AsyncEventRef {
      return { asyncEventSource: source, callback, name, thisArgument };
    }
  });
  return source;
}

describe('PluginSettingsComponent', () => {
  it('should be a PluginSettingsComponentBase with PluginSettings defaults', () => {
    const component = new PluginSettingsComponent({
      dataHandler: strictProxy<DataHandler>({}),
      pluginEventSource: createMockPluginEventSource()
    });

    expect(component).toBeInstanceOf(PluginSettingsComponentBase);
    expect(component.defaultSettings).toEqual(new PluginSettings());
  });

  it('should convert legacy shouldInsertDoubleLinesBetweenAttachmentLinks=true to a double newline delimiter', async () => {
    const component = await createLoadedComponent({ shouldInsertDoubleLinesBetweenAttachmentLinks: true });

    expect(component.settings.attachmentLinksDelimiter).toBe('\n\n');
  });

  it('should convert legacy shouldInsertDoubleLinesBetweenAttachmentLinks=false to a single newline delimiter', async () => {
    const component = await createLoadedComponent({ shouldInsertDoubleLinesBetweenAttachmentLinks: false });

    expect(component.settings.attachmentLinksDelimiter).toBe('\n');
  });

  it('should leave the delimiter at its default when the legacy field is absent', async () => {
    const component = await createLoadedComponent({});

    expect(component.settings.attachmentLinksDelimiter).toBe(new PluginSettings().attachmentLinksDelimiter);
  });

  it('should drop the legacy field after conversion', async () => {
    const component = await createLoadedComponent({ shouldInsertDoubleLinesBetweenAttachmentLinks: true });

    expect(component.settings).toEqual({
      attachmentLinksDelimiter: '\n\n',
      attachmentLinksPrefix: '',
      attachmentLinksSuffix: '',
      shouldReplaceInsertAttachment: false,
      shouldShowRibbonIcon: true
    });
  });

  describe('retired shouldShowInEditorContextMenu', () => {
    it('should carry a stored false into the command switches and drop the key', async () => {
      const dataHandler = new MockDataHandler({ shouldShowInEditorContextMenu: false });
      const component = new PluginSettingsComponent({ dataHandler, pluginEventSource: createMockPluginEventSource() });
      await component.loadWithPromises();

      expect(component.getLibraryRecordValue('commandSwitches')).toEqual({ hiddenCommandIds: ['invoke'] });
      expect(dataHandler.data).toMatchObject({ __obsidianLib: { commandSwitches: { hiddenCommandIds: ['invoke'] } } });
      expect(dataHandler.data).not.toHaveProperty('shouldShowInEditorContextMenu');
    });

    it('should hide nothing for the old default', async () => {
      const component = await createLoadedComponent({ shouldShowInEditorContextMenu: true });

      expect(component.getLibraryRecordValue('commandSwitches')).toBeUndefined();
    });

    it('should keep the switches already made', async () => {
      const component = await createLoadedComponent({
        __obsidianLib: { commandSwitches: { hiddenCommandIds: ['invoke'], shouldAddCommandsToSubmenu: true } },
        shouldShowInEditorContextMenu: false
      });

      expect(component.getLibraryRecordValue('commandSwitches')).toEqual({ hiddenCommandIds: ['invoke'], shouldAddCommandsToSubmenu: true });
    });

    it('should carry a false imported from an old export', async () => {
      const component = await createLoadedComponent({});
      await component.importFromJson(JSON.stringify({ shouldShowInEditorContextMenu: false }));

      expect(component.getLibraryRecordValue('commandSwitches')).toEqual({ hiddenCommandIds: ['invoke'] });
    });

    it('should show the command again when a later import hides nothing', async () => {
      const component = await createLoadedComponent({ shouldShowInEditorContextMenu: false });
      await component.importFromJson('{}');

      expect(component.getLibraryRecordValue('commandSwitches')).toBeUndefined();
    });
  });
});
