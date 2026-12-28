import type { CommandHandler } from '@mnaoumov/obsidian-lib/command-handlers/command-handler';
import type { CommandHandlerComponent } from '@mnaoumov/obsidian-lib/command-handlers/command-handler-component';
import type { PluginNoticeComponent } from '@mnaoumov/obsidian-lib/components/plugin-notice-component';
import type {
  App as AppOriginal,
  PluginManifest
} from 'obsidian';

import { OpenDemoVaultCommandHandler } from '@mnaoumov/obsidian-lib/command-handlers/open-demo-vault-command-handler';
import { PluginSettingsTabComponent } from '@mnaoumov/obsidian-lib/components/plugin-settings-tab-component';
import { PluginDataHandler } from '@mnaoumov/obsidian-lib/data-handler';
import { PluginEventSourceImpl } from '@mnaoumov/obsidian-lib/plugin/plugin-event-source';
import { PluginRibbonIconRegistrar } from '@mnaoumov/obsidian-lib/ribbon-icon-registrar';
import { castTo } from '@mnaoumov/typescript-lib/object-utils';
import { strictProxy } from '@mnaoumov/typescript-test-toolkit/strict-proxy';
import { App } from 'obsidian-test-mocks/obsidian';
import {
  beforeEach,
  describe,
  expect,
  it,
  vi
} from 'vitest';

import { InsertImagesCommandHandler } from './command-handlers/insert-images-command-handler.ts';
import { InvokeCommandHandler } from './command-handlers/invoke-command-handler.ts';
import { InsertAttachmentReplacementComponent } from './insert-attachment-replacement-component.ts';
import { PluginSettingsComponent } from './plugin-settings-component.ts';
import { PluginSettingsTab } from './plugin-settings-tab.ts';
import { Plugin } from './plugin.ts';
import { RibbonIconComponent } from './ribbon-icon-component.ts';

// An obsidian-lib component added via `addChild` must be loadable, so its stub returns a real `Component`. The
// flowing instance is the stub's return value (`mock.results[0].value`), not the discarded `this`.
interface ObsidianComponentModule {
  readonly Component: new () => object;
}

async function loadableComponentStub(): Promise<ReturnType<typeof vi.fn>> {
  const { Component } = await vi.importActual<ObsidianComponentModule>('obsidian');
  // Vitest requires a non-arrow function for a mock invoked with `new`; it must return a fresh real
  // `Component`. Constructing a stub class directly would route `this` through vitest's mock proxy and
  // break the test-mocks `Component` constructor's own strict proxy.
  // eslint-disable-next-line prefer-arrow-callback -- See above; an arrow cannot be used here.
  return vi.fn(function componentStub() {
    return new Component();
  });
}

vi.mock('@mnaoumov/obsidian-lib/components/plugin-settings-tab-component', async () => ({
  PluginSettingsTabComponent: await loadableComponentStub()
}));

vi.mock('@mnaoumov/obsidian-lib/data-handler', () => ({
  PluginDataHandler: vi.fn()
}));

vi.mock('@mnaoumov/obsidian-lib/plugin/plugin-event-source', () => ({
  PluginEventSourceImpl: vi.fn()
}));

vi.mock('./command-handlers/invoke-command-handler.ts', () => ({
  InvokeCommandHandler: vi.fn()
}));

vi.mock('./command-handlers/insert-images-command-handler.ts', () => ({
  InsertImagesCommandHandler: vi.fn()
}));

vi.mock('@mnaoumov/obsidian-lib/command-handlers/open-demo-vault-command-handler', () => ({
  OpenDemoVaultCommandHandler: vi.fn()
}));

vi.mock('@mnaoumov/obsidian-lib/ribbon-icon-registrar', () => ({
  PluginRibbonIconRegistrar: vi.fn()
}));

vi.mock('./insert-attachment-replacement-component.ts', async () => ({
  InsertAttachmentReplacementComponent: await loadableComponentStub()
}));

vi.mock('./plugin-settings-tab.ts', () => ({
  PluginSettingsTab: vi.fn()
}));

vi.mock('./ribbon-icon-component.ts', async () => ({
  RibbonIconComponent: await loadableComponentStub()
}));

// The plugin's own settings component is added via `addChild`, so it must be loadable. The stub returns a
// plain loadable object; the resolved instance is passed by reference to the settings tab and command handler.
vi.mock('./plugin-settings-component.ts', () => ({
  // eslint-disable-next-line prefer-arrow-callback -- vitest requires a non-arrow function for `new`.
  PluginSettingsComponent: vi.fn(function pluginSettingsComponentStub() {
    return {
      load: vi.fn()
    };
  })
}));

const MockPluginSettingsTabComponent = vi.mocked(PluginSettingsTabComponent);
const MockPluginDataHandler = vi.mocked(PluginDataHandler);
const MockPluginEventSourceImpl = vi.mocked(PluginEventSourceImpl);
const MockInvokeCommandHandler = vi.mocked(InvokeCommandHandler);
const MockInsertImagesCommandHandler = vi.mocked(InsertImagesCommandHandler);
const MockOpenDemoVaultCommandHandler = vi.mocked(OpenDemoVaultCommandHandler);
const MockPluginSettingsComponent = vi.mocked(PluginSettingsComponent);
const MockPluginSettingsTab = vi.mocked(PluginSettingsTab);
const MockRibbonIconComponent = vi.mocked(RibbonIconComponent);
const MockInsertAttachmentReplacementComponent = vi.mocked(InsertAttachmentReplacementComponent);
const MockPluginRibbonIconRegistrar = vi.mocked(PluginRibbonIconRegistrar);

const manifest: PluginManifest = {
  author: 'test',
  description: 'test',
  id: 'insert-multiple-attachments',
  minAppVersion: '1.0.0',
  name: 'Insert Multiple Attachments',
  version: '1.0.0'
};

// The command-handler component is owned by `PluginBase` (`this.commandHandlerComponent`). Driving
// `onloadImpl()` directly with a seeded command-handler component keeps this a focused wiring test — the base
// `onload()` (notice/context/debug components) is obsidian-lib's own concern, covered by its tests.
interface PluginInternals {
  // eslint-disable-next-line typescript-dev-toolkit/readonly-interface-members -- The wiring harness seeds the base component through its setter.
  commandHandlerComponent: CommandHandlerComponent;
  readonly onloadImpl: () => void;
  // eslint-disable-next-line typescript-dev-toolkit/readonly-interface-members -- The wiring harness seeds the notice component through its setter.
  pluginNoticeComponent: PluginNoticeComponent;
}

let app: AppOriginal;
let pluginNoticeComponent: PluginNoticeComponent;

interface GitHubRepoHost {
  readonly getGitHubRepo: () => string;
}

function instanceOf(mock: ReturnType<typeof vi.fn>): unknown {
  return mock.mock.results[0]?.value;
}

// `pluginNoticeComponent` is a getter that throws when nothing has been stored, so seed it too — the
// open-demo-vault handler reads it. The base `onload()` would normally set it, but that is obsidian-lib's concern.
// Seed THROUGH the accessors: the components live in a bag behind them, so
// writing the old `_`-prefixed backing field no longer feeds the getter.
function seedAndRun(plugin: Plugin): CommandHandler[] {
  const internals = castTo<PluginInternals>(plugin);
  const registerCommandHandlers = vi.fn<CommandHandlerComponent['registerCommandHandlers']>();
  internals.commandHandlerComponent = strictProxy<CommandHandlerComponent>({ registerCommandHandlers });
  internals.pluginNoticeComponent = pluginNoticeComponent;
  internals.onloadImpl();
  // The handlers are built on demand by a factory, so build them here.
  const commandHandlerFactory = registerCommandHandlers.mock.calls[0]?.[0];
  if (!commandHandlerFactory) {
    throw new Error('The plugin did not register its own command handlers.');
  }
  return commandHandlerFactory();
}

describe('Plugin', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    app = App.createConfigured__().asOriginalType__();
    pluginNoticeComponent = strictProxy<PluginNoticeComponent>({});
  });

  it('should create a plugin instance', () => {
    expect(new Plugin(app, manifest)).toBeInstanceOf(Plugin);
  });

  describe('onloadImpl', () => {
    it('should create PluginSettingsComponent with the data handler and plugin event source', () => {
      const plugin = new Plugin(app, manifest);
      seedAndRun(plugin);

      expect(MockPluginSettingsComponent).toHaveBeenCalledWith({
        dataHandler: MockPluginDataHandler.mock.instances[0],
        pluginEventSource: MockPluginEventSourceImpl.mock.instances[0]
      });
    });

    it('should create InsertAttachmentReplacementComponent with the app, plugin identity, notice component and settings component', () => {
      const plugin = new Plugin(app, manifest);
      seedAndRun(plugin);

      expect(MockInsertAttachmentReplacementComponent).toHaveBeenCalledWith({
        app,
        pluginId: manifest.id,
        pluginName: manifest.name,
        pluginNoticeComponent,
        pluginSettingsComponent: instanceOf(MockPluginSettingsComponent)
      });
    });

    it('should create PluginSettingsTab with the plugin, settings component and replacement component', () => {
      const plugin = new Plugin(app, manifest);
      seedAndRun(plugin);

      expect(MockPluginSettingsTab).toHaveBeenCalledWith({
        insertAttachmentReplacementComponent: instanceOf(MockInsertAttachmentReplacementComponent),
        plugin,
        pluginSettingsComponent: instanceOf(MockPluginSettingsComponent)
      });
    });

    it('should create PluginSettingsTabComponent with the command handler component, the plugin and settings tab, and no submenu by default', () => {
      const plugin = new Plugin(app, manifest);
      seedAndRun(plugin);

      expect(MockPluginSettingsTabComponent).toHaveBeenCalledWith({
        commandHandlerComponent: castTo<PluginInternals>(plugin).commandHandlerComponent,
        defaultShouldAddCommandsToSubmenu: false,
        gitHubRepo: 'mnaoumov/obsidian-insert-multiple-attachments',
        plugin,
        pluginSettingsTab: MockPluginSettingsTab.mock.instances[0]
      });
    });

    it('should create InvokeCommandHandler with the app and settings component', () => {
      const plugin = new Plugin(app, manifest);
      seedAndRun(plugin);

      const params = MockInvokeCommandHandler.mock.calls[0]?.[0];
      expect(params?.app).toBe(app);
      expect(params?.pluginSettingsComponent).toBe(instanceOf(MockPluginSettingsComponent));
    });

    it('should create InsertImagesCommandHandler with the app, notice component and settings component', () => {
      const plugin = new Plugin(app, manifest);
      seedAndRun(plugin);

      const params = MockInsertImagesCommandHandler.mock.calls[0]?.[0];
      expect(params?.app).toBe(app);
      expect(params?.pluginNoticeComponent).toBe(pluginNoticeComponent);
      expect(params?.pluginSettingsComponent).toBe(instanceOf(MockPluginSettingsComponent));
    });

    it('should create OpenDemoVaultCommandHandler with the app, plugin id, notice component, and version', () => {
      const plugin = new Plugin(app, manifest);
      seedAndRun(plugin);

      const params = MockOpenDemoVaultCommandHandler.mock.calls[0]?.[0];
      expect(params?.app).toBe(app);
      expect(params?.pluginId).toBe(manifest.id);
      expect(params?.pluginNoticeComponent).toBe(pluginNoticeComponent);
      expect(params?.pluginVersion).toBe(manifest.version);
    });

    it('should create RibbonIconComponent with the app, notice component, settings component, and ribbon registrar', () => {
      const plugin = new Plugin(app, manifest);
      seedAndRun(plugin);

      const params = MockRibbonIconComponent.mock.calls[0]?.[0];
      expect(params?.app).toBe(app);
      expect(params?.pluginNoticeComponent).toBe(pluginNoticeComponent);
      expect(params?.pluginSettingsComponent).toBe(instanceOf(MockPluginSettingsComponent));
      expect(params?.ribbonIconRegistrar).toBe(MockPluginRibbonIconRegistrar.mock.instances[0]);
    });

    it('should create the ribbon registrar with the plugin', () => {
      const plugin = new Plugin(app, manifest);
      seedAndRun(plugin);

      expect(MockPluginRibbonIconRegistrar).toHaveBeenCalledWith(plugin);
    });

    it('should name its GitHub repository, so the base registers the community commands', () => {
      expect(castTo<GitHubRepoHost>(Plugin.prototype).getGitHubRepo()).toBe('mnaoumov/obsidian-insert-multiple-attachments');
    });

    it('should register the invoke, insert images, report bug and open demo vault command handlers on the base command-handler component', () => {
      const plugin = new Plugin(app, manifest);
      const commandHandlers = seedAndRun(plugin);

      expect(commandHandlers).toStrictEqual([
        instanceOf(MockInvokeCommandHandler),
        instanceOf(MockInsertImagesCommandHandler),
        instanceOf(MockOpenDemoVaultCommandHandler)
      ]);
    });

    it('should add the four plugin components as children', () => {
      const plugin = new Plugin(app, manifest);
      const addChildSpy = vi.spyOn(plugin, 'addChild');
      seedAndRun(plugin);

      expect(addChildSpy).toHaveBeenCalledWith(instanceOf(MockPluginSettingsComponent));
      expect(addChildSpy).toHaveBeenCalledWith(instanceOf(MockPluginSettingsTabComponent));
      expect(addChildSpy).toHaveBeenCalledWith(instanceOf(MockRibbonIconComponent));
      expect(addChildSpy).toHaveBeenCalledWith(instanceOf(MockInsertAttachmentReplacementComponent));

      const EXPECTED_ADD_CHILD_CALLS = 4;
      expect(addChildSpy).toHaveBeenCalledTimes(EXPECTED_ADD_CHILD_CALLS);
    });
  });
});
