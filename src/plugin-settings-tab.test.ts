import type { PluginSettingsComponentBase } from '@mnaoumov/obsidian-lib/components/plugin-settings-component';
import type {
  App as AppOriginal,
  Plugin,
  SettingGroup,
  TextComponent
} from 'obsidian';
import type { MockInstance } from 'vitest';

import { SettingEx } from '@mnaoumov/obsidian-lib/setting-ex';
import { castTo } from '@mnaoumov/typescript-lib/object-utils';
import { ensureNonNullable } from '@mnaoumov/typescript-lib/type-guards';
import { strictProxy } from '@mnaoumov/typescript-test-toolkit/strict-proxy';
import { App } from 'obsidian-test-mocks/obsidian';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi
} from 'vitest';

import type { PluginSettings } from './plugin-settings.ts';

import { PluginSettingsTab } from './plugin-settings-tab.ts';

interface BindCapture {
  readonly component: TextComponent;
  readonly options: WhitespaceBindOptions;
}

interface WhitespaceBindOptions {
  readonly componentToPluginSettingsValueConverter?: (value: string) => string;
  readonly pluginSettingsToComponentValueConverter?: (value: string) => string;
}

// The real `bind` duck-types each component via property access (e.g. `setPlaceholderValue`), which the
// test-mocks strict proxy rejects. It is exercised by obsidian-lib's own tests, so neutralizing its return value
// is an allowed double — the real `PluginSettingsTabBase`, `Setting` and `TextComponent` are otherwise used
// unmocked, and the tab's binding intent is asserted via the recorded `bind` calls.
let bindSpy: MockInstance<PluginSettingsTab['bind']>;
let app: AppOriginal;

function createSettingsTab(): PluginSettingsTab {
  const plugin = strictProxy<Plugin>({
    app,
    manifest: { id: 'insert-multiple-attachments' }
  });
  const pluginSettingsComponent = strictProxy<PluginSettingsComponentBase<PluginSettings>>({
    on: castTo<PluginSettingsComponentBase<PluginSettings>['on']>(vi.fn(() => ({
      asyncEventSource: { offref: vi.fn() }
    })))
  });
  const insertAttachmentReplacementComponent = {
    getSettingDescription: (): DocumentFragment =>
      createFragment((fragment) => {
        fragment.appendText('Insert attachment description');
      }),
    getSettingName: (): string => 'Replace the built-in Insert attachment'
  };
  return new PluginSettingsTab({ insertAttachmentReplacementComponent, plugin, pluginSettingsComponent });
}

function findPrefixBind(): BindCapture {
  const call = ensureNonNullable(bindSpy.mock.calls.find((bindCall) => bindCall[0].propertyName === 'attachmentLinksPrefix'));
  return {
    component: castTo<TextComponent>(call[0].valueComponent),
    options: castTo<WhitespaceBindOptions>(call[0])
  };
}

/**
 * Invokes every declared row's `render` callback the way Obsidian does when the tab is opened, so the
 * bindings are still exercised now that the rows are declarative.
 *
 * @param tab - The settings tab.
 */
function renderRows(tab: PluginSettingsTab): void {
  for (const definition of tab.getSettingDefinitions()) {
    if ('render' in definition) {
      definition.render(new SettingEx(tab.containerEl), castTo<SettingGroup>(null));
    }
  }
}

describe('PluginSettingsTab', () => {
  beforeEach(() => {
    app = App.createConfigured__().asOriginalType__();
    bindSpy = vi.spyOn(PluginSettingsTab.prototype, 'bind').mockImplementation((params) => params.valueComponent);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should create an instance', () => {
    expect(createSettingsTab()).toBeInstanceOf(PluginSettingsTab);
  });

  it('should declare five settings', () => {
    const tab = createSettingsTab();

    const EXPECTED_SETTING_COUNT = 5;
    expect(tab.getSettingDefinitions().length).toBe(EXPECTED_SETTING_COUNT);
  });

  it('should bind every setting to its property in order', () => {
    const tab = createSettingsTab();

    renderRows(tab);

    expect(bindSpy.mock.calls.map((bindCall) => bindCall[0].propertyName)).toEqual([
      'attachmentLinksPrefix',
      'attachmentLinksDelimiter',
      'attachmentLinksSuffix',
      'shouldShowRibbonIcon',
      'shouldReplaceInsertAttachment'
    ]);
  });

  it('should name the replacement setting with the replacement component text', () => {
    const tab = createSettingsTab();

    const definition = tab.getSettingDefinitions().at(-1);

    expect(definition).toMatchObject({ name: 'Replace the built-in Insert attachment' });
  });

  it('should convert newline to a visible enter character when reading from plugin settings', () => {
    const tab = createSettingsTab();
    renderRows(tab);

    const converter = ensureNonNullable(findPrefixBind().options.pluginSettingsToComponentValueConverter);

    expect(converter('\n')).toBe('↵');
  });

  it('should convert space to a visible space character when reading from plugin settings', () => {
    const tab = createSettingsTab();
    renderRows(tab);

    const converter = ensureNonNullable(findPrefixBind().options.pluginSettingsToComponentValueConverter);

    expect(converter(' ')).toBe('␣');
  });

  it('should restore a visible enter character back to a newline when saving to plugin settings', () => {
    const tab = createSettingsTab();
    renderRows(tab);

    const converter = ensureNonNullable(findPrefixBind().options.componentToPluginSettingsValueConverter);

    expect(converter('↵')).toBe('\n');
  });

  it('should restore a visible space character back to a space when saving to plugin settings', () => {
    const tab = createSettingsTab();
    renderRows(tab);

    const converter = ensureNonNullable(findPrefixBind().options.componentToPluginSettingsValueConverter);

    expect(converter('␣')).toBe(' ');
  });

  it('should replace a typed space with a visible space character in the input field', () => {
    const tab = createSettingsTab();
    renderRows(tab);

    const inputEl = findPrefixBind().component.inputEl;
    inputEl.value = ' ';
    inputEl.dispatchEvent(new Event('input'));

    expect(inputEl.value).toBe('␣');
  });

  it('should insert a visible enter character when the user presses Enter', () => {
    const tab = createSettingsTab();
    renderRows(tab);

    const inputEl = findPrefixBind().component.inputEl;
    inputEl.value = 'prefix';
    Object.defineProperties(inputEl, {
      selectionEnd: { configurable: true, value: 6 },
      selectionStart: { configurable: true, value: 6 }
    });

    const keypressEvent = new KeyboardEvent('keypress', { key: 'Enter' });
    const preventDefaultSpy = vi.spyOn(keypressEvent, 'preventDefault');
    inputEl.dispatchEvent(keypressEvent);

    expect(preventDefaultSpy).toHaveBeenCalled();
    expect(inputEl.value).toBe('prefix↵');
  });

  it('should not intercept non-Enter key presses', () => {
    const tab = createSettingsTab();
    renderRows(tab);

    const inputEl = findPrefixBind().component.inputEl;
    inputEl.value = 'prefix';

    const keypressEvent = new KeyboardEvent('keypress', { key: 'a' });
    const preventDefaultSpy = vi.spyOn(keypressEvent, 'preventDefault');
    inputEl.dispatchEvent(keypressEvent);

    expect(preventDefaultSpy).not.toHaveBeenCalled();
    expect(inputEl.value).toBe('prefix');
  });

  it('should use 0 as the fallback when selectionStart is null on an input event', () => {
    const tab = createSettingsTab();
    renderRows(tab);

    const inputEl = findPrefixBind().component.inputEl;
    Object.defineProperties(inputEl, {
      selectionEnd: { configurable: true, value: null },
      selectionStart: { configurable: true, value: null }
    });
    inputEl.value = ' ';
    inputEl.dispatchEvent(new Event('input'));

    expect(inputEl.value).toBe('␣');
  });

  it('should use 0 as the fallback when selectionStart is null on an Enter keypress', () => {
    const tab = createSettingsTab();
    renderRows(tab);

    const inputEl = findPrefixBind().component.inputEl;
    inputEl.value = 'text';
    Object.defineProperties(inputEl, {
      selectionEnd: { configurable: true, value: null },
      selectionStart: { configurable: true, value: null }
    });

    inputEl.dispatchEvent(new KeyboardEvent('keypress', { key: 'Enter' }));

    expect(inputEl.value).toBe('↵text');
  });
});
