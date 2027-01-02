# Insert multiple attachments

Obsidian's built-in `Insert attachment` command opens a file picker that only accepts **one** file. This plugin adds a command that opens a **multi-select** picker instead, so a single run can insert **many attachments at once**.

## Try it

The first button does steps 1 and 2: it opens [Playground](<./Playground.md>), puts the cursor on its blank line, and runs the command. The file picker that opens next is a native OS dialog, so choosing the files (steps 3 and 4) is still yours to do:

```codescript-toolkit-button
---
caption: Put the cursor in the playground and run the insert command
---
await require('/demoSetup.ts').insertInPlayground(app);
```

```codescript-toolkit-button
---
caption: Reset the playground
---
await require('/demoSetup.ts').resetPlayground(app);
```

Manual equivalent of the reset: delete the embeds the command inserted in [Playground](<./Playground.md>).

Manual equivalent of the whole walkthrough:

1. Open [Playground](<./Playground.md>) and place the cursor where the attachments should go.
2. Run `Insert Multiple Attachments: Invoke` from the Command Palette.
3. In the OS picker, select **two or more** files - hold `Ctrl`/`Cmd` (or `Shift`) to multi-select. For a quick test, pick `sample-one.txt` and `sample-two.txt` from this vault's `_assets/sample-attachments/` folder, or select a couple of your own images.
4. Confirm. Each selected file is copied into the vault's attachment folder (`_assets/attachments/`) and inserted at the cursor as its own embed.

## Three ways to run it

The Command Palette is one of three, and the other two can be turned off if you do not want them — see [03 Settings](<./03 Settings.md>).

- `Insert Multiple Attachments: Invoke`
  - from the Command Palette, and bindable to a hotkey like any other command.
- The **ribbon icon**
  - the paperclip in the left sidebar (`shouldShowRibbonIcon`, on by default).
- The **editor right-click menu**
  - **Insert multiple attachments** (the **Invoke** switch under **Commands and menus**, on by default).

## Images only

`Insert Multiple Attachments: Insert multiple images` runs the same flow with a picker that accepts **images only**, so other files are not offered at all. It is a Command Palette command, so it can also take a hotkey or a mobile toolbar button of its own.

On Android 17 this command opens the system **photo picker**: tap every photo you want, then **Done**. Other Android versions may open the file picker instead.

```codescript-toolkit-button
---
caption: Put the cursor in the playground and run the images-only command
---
await require('/demoSetup.ts').insertImagesInPlayground(app);
```

Manual equivalent: open [Playground](<./Playground.md>), place the cursor, run `Insert Multiple Attachments: Insert multiple images` from the Command Palette, and pick two or more images.

## On mobile

The plugin works on Android and iOS too, but it does **not** change Obsidian's own attachment button: the paperclip in the mobile toolbar still runs the built-in single-file command. Run the plugin's command instead:

1. From the **Command Palette**: search for `Insert Multiple Attachments: Invoke`.
2. From a **mobile toolbar button of its own**: add the `Insert Multiple Attachments: Invoke` command in Obsidian's mobile toolbar options (**Settings → Mobile**), and it gets a button beside the built-in ones.
3. From the **ribbon** or the **editor menu**, as on desktop, if those are turned on.

The phone's own file picker opens next. Select several files there (on most pickers, long-press the first one, then tap the rest) and confirm.

## What happens

- Every chosen file is saved as an attachment, exactly as Obsidian's single-file command would do - just for **all** of them in one go.
- Each attachment is inserted as an **embed** (a `!`-prefixed link), so images render inline and other files show as embedded file links.
- A file that cannot be **read**, such as a photo that was deleted meanwhile or is stored only in the cloud, is skipped. The other files are still inserted, and a notice names the skipped ones.
- The individual embeds are joined together using the prefix, delimiter, and suffix from the plugin settings - see [02 Link formatting](<./02 Link formatting.md>) and [03 Settings](<./03 Settings.md>).

Images are the most visual demo, but any file type works. The plugin honours your vault's **attachment folder** setting for where the copied files land.
