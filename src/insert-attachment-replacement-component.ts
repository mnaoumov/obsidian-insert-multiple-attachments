import type { PluginNoticeComponent } from '@mnaoumov/obsidian-lib/components/plugin-notice-component';
import type { App } from 'obsidian';

import { registerAsyncEvent } from '@mnaoumov/obsidian-lib/components/async-events-component';
import { CoreCommandReplacementComponent } from '@mnaoumov/obsidian-lib/components/core-command-replacement-component';

import type { PluginSettingsComponent } from './plugin-settings-component.ts';

import { INVOKE_COMMAND_ID } from './command-handlers/invoke-command-handler.ts';

/**
 * The id of Obsidian's `Insert attachment` command, which opens a one-file picker. It is an app command: no core
 * plugin owns it, so it cannot be disabled, only replaced.
 */
export const INSERT_ATTACHMENT_COMMAND_ID = 'editor:attach-file';

interface InsertAttachmentReplacementComponentConstructorParams {
  readonly app: App;
  readonly pluginId: string;
  readonly pluginName: string;
  readonly pluginNoticeComponent: PluginNoticeComponent;
  readonly pluginSettingsComponent: PluginSettingsComponent;
}

/**
 * Lets the `Invoke` command take over Obsidian's `Insert attachment` command while the
 * `Replace the built-in Insert attachment` setting is on, so its hotkey and the mobile toolbar button, which runs it
 * by id, open the multi-file picker.
 */
export class InsertAttachmentReplacementComponent extends CoreCommandReplacementComponent {
  private readonly pluginSettingsComponent: PluginSettingsComponent;

  public constructor(params: InsertAttachmentReplacementComponentConstructorParams) {
    super({
      app: params.app,
      featureName: 'Insert attachment',
      isEnabledProvider: (): boolean => params.pluginSettingsComponent.settings.shouldReplaceInsertAttachment,
      pluginId: params.pluginId,
      pluginName: params.pluginName,
      pluginNoticeComponent: params.pluginNoticeComponent,
      pluginSettingsComponentProvider: (): PluginSettingsComponent => params.pluginSettingsComponent,
      replacementId: 'insert-attachment',
      replacements: [{ coreCommandId: INSERT_ATTACHMENT_COMMAND_ID, pluginCommandId: INVOKE_COMMAND_ID }],
      turnOn: (): Promise<void> =>
        params.pluginSettingsComponent.editAndSave((settings) => {
          settings.shouldReplaceInsertAttachment = true;
        })
    });
    this.pluginSettingsComponent = params.pluginSettingsComponent;
  }

  public override onload(): void {
    super.onload();
    // Every save and load, whether from the settings tab, the offer or a synced `data.json`, re-reads the setting.
    registerAsyncEvent(
      this,
      this.pluginSettingsComponent.on('saveSettings', () => {
        this.refresh();
      })
    );
    registerAsyncEvent(
      this,
      this.pluginSettingsComponent.on('loadSettings', () => {
        this.refresh();
      })
    );
  }
}
