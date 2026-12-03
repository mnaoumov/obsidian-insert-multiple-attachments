import type {
  PluginSettingsImportResult,
  ReadonlyPluginSettingsState
} from '@mnaoumov/obsidian-lib/components/plugin-settings-component';
import type { DataHandler } from '@mnaoumov/obsidian-lib/data-handler';
import type { PluginEventSource } from '@mnaoumov/obsidian-lib/plugin/plugin-event-source';

import {
  COMMAND_SWITCHES_RECORD_KEY,
  parseCommandSwitchesRecord
} from '@mnaoumov/obsidian-lib/command-handlers/command-switches';
import { PluginSettingsComponentBase } from '@mnaoumov/obsidian-lib/components/plugin-settings-component';

import { INVOKE_COMMAND_ID } from './command-handlers/invoke-command-handler.ts';
import { PluginSettings } from './plugin-settings.ts';

interface PluginSettingsComponentConstructorParams {
  readonly dataHandler: DataHandler;
  readonly pluginEventSource: PluginEventSource;
}

class LegacySettings {
  public shouldInsertDoubleLinesBetweenAttachmentLinks = true;

  /**
   * The plugin's own context-menu switch, retired when the command switches of `@mnaoumov/obsidian-lib` took the job.
   */
  public shouldShowInEditorContextMenu = true;
}

export class PluginSettingsComponent extends PluginSettingsComponentBase<PluginSettings> {
  /**
   * Whether the record just read held a retired `shouldShowInEditorContextMenu: false`. Kept until the read finishes,
   * because the library record the value moves into is read before the legacy converters run, and replaced after.
   */
  private isInvokeCommandHiddenByRetiredSetting = false;

  public constructor(params: PluginSettingsComponentConstructorParams) {
    super({
      dataHandler: params.dataHandler,
      pluginEventSource: params.pluginEventSource,
      pluginSettingsClass: PluginSettings
    });
  }

  /**
   * Imports the settings, carrying a retired context-menu switch into the command switches.
   *
   * @param json - The JSON text.
   * @param context - The save context.
   * @returns The import result.
   */
  public override async importFromJson(json: string, context?: unknown): Promise<PluginSettingsImportResult> {
    const result = await super.importFromJson(json, context);
    await this.moveRetiredContextMenuSetting();
    return result;
  }

  protected override async onLoadSettings(loadedState: ReadonlyPluginSettingsState<PluginSettings>, isInitialLoad: boolean): Promise<void> {
    await super.onLoadSettings(loadedState, isInitialLoad);
    await this.moveRetiredContextMenuSetting();
  }

  protected override registerLegacySettingsConverters(): void {
    this.registerLegacySettingsConverter(LegacySettings, (legacySettings) => {
      if (legacySettings.shouldInsertDoubleLinesBetweenAttachmentLinks !== undefined) {
        legacySettings.attachmentLinksDelimiter = legacySettings.shouldInsertDoubleLinesBetweenAttachmentLinks ? '\n\n' : '\n';
      }

      // Never cleared here: the load reads its own normalized record again, without the key, before it finishes.
      if (legacySettings.shouldShowInEditorContextMenu === false) {
        this.isInvokeCommandHiddenByRetiredSetting = true;
      }
    });
  }

  private async moveRetiredContextMenuSetting(): Promise<void> {
    if (!this.isInvokeCommandHiddenByRetiredSetting) {
      return;
    }

    this.isInvokeCommandHiddenByRetiredSetting = false;
    const record = parseCommandSwitchesRecord(this.getLibraryRecordValue(COMMAND_SWITCHES_RECORD_KEY));
    const hiddenCommandIds = new Set(record.hiddenCommandIds);
    hiddenCommandIds.add(INVOKE_COMMAND_ID);
    await this.setLibraryRecordValue(COMMAND_SWITCHES_RECORD_KEY, { ...record, hiddenCommandIds: [...hiddenCommandIds] });
  }
}
