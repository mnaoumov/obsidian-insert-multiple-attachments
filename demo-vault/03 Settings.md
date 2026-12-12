# Settings

Open **Settings -> Community plugins -> `Insert Multiple Attachments`** to configure the plugin. Each option below lists the setting key stored in the plugin's `data.json`. The link-formatting options control how the inserted embeds are joined together - see [02 Link formatting](<./02 Link formatting.md>) for a walkthrough.

## Link formatting

- `attachmentLinksPrefix`
  - the text inserted once, before the first attachment link. Empty by default.
- `attachmentLinksDelimiter`
  - the text inserted between attachment links. A blank line (two newlines) by default, so each attachment lands on its own paragraph.
- `attachmentLinksSuffix`
  - the text inserted once, after the last attachment link. Empty by default.

In the settings UI, spaces are shown as `␣` and newlines as `↵` so whitespace-only values remain visible; press `Enter` inside a field to insert a newline.

## Entry points

- `shouldShowRibbonIcon`
  - show the paperclip ribbon icon in the left sidebar. Enabled by default. Clicking it inserts attachments into the active note.
- `shouldReplaceInsertAttachment`
  - **Replace the built-in `Insert attachment`**. Disabled by default. When on, Obsidian's `Insert attachment` command runs `Insert Multiple Attachments: Invoke` instead: its hotkey and the mobile toolbar button bound to it open the multi-file picker, and the Command Palette lists only the plugin's command. The built-in command stays in **Settings -> Hotkeys**, so its hotkey can still be edited there. While the setting is off, the plugin offers the choice once in a notice: **Replace the built-in `Insert attachment` (recommended)** or **Keep both**.

## Commands and menus

The last section of the settings tab governs the **Insert multiple attachments** item in the editor right-click menu. It is stored in `data.json` under `__obsidianLib.commandSwitches`:

- `hiddenCommandIds`
  - the commands taken out of the context menus. Empty by default. Turn the **Invoke** switch off, or click **Hide all**, to take the item out; **Reset** brings it back. The command still runs from the Command Palette and its hotkeys.
- `shouldAddCommandsToSubmenu`
  - put the item in a submenu named after the plugin instead of listing it in the menu itself. Disabled by default.

Both entry points, the ribbon icon and the menu item, run the same action as the `Insert Multiple Attachments: Invoke` command - see [01 Insert multiple attachments](<./01 Insert multiple attachments.md>).
