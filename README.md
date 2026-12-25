# Insert Multiple Attachments

[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-ffdd00?logo=buy-me-a-coffee&logoColor=black)](https://www.buymeacoffee.com/mnaoumov) [![GitHub release](https://img.shields.io/github/v/release/mnaoumov/obsidian-insert-multiple-attachments)](https://github.com/mnaoumov/obsidian-insert-multiple-attachments/releases) [![Obsidian downloads](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fobsidianmd%2Fobsidian-releases%2Fmaster%2Fcommunity-plugin-stats.json&query=%24%5B%27insert-multiple-attachments%27%5D.downloads&label=Obsidian%20downloads)](https://community.obsidian.md/plugins/insert-multiple-attachments) [![Minimum Obsidian version](https://img.shields.io/github/manifest-json/minAppVersion/mnaoumov/obsidian-insert-multiple-attachments?label=Obsidian)](https://github.com/mnaoumov/obsidian-insert-multiple-attachments/blob/main/manifest.json) [![Coverage: 100%](https://img.shields.io/badge/coverage-100%25-brightgreen)](https://github.com/mnaoumov/obsidian-insert-multiple-attachments)

Inserts many attachments at once: one multi-select picker, and every chosen file is saved and embedded at the cursor.

<!-- markdownlint-disable MD033 -->

<a href="https://github.com/mnaoumov/obsidian-insert-multiple-attachments/blob/HEAD/images/films/insert-many.mp4"><picture><source media="(prefers-reduced-motion: reduce)" srcset="https://raw.githubusercontent.com/mnaoumov/obsidian-insert-multiple-attachments/HEAD/images/films/insert-many.png"><img src="images/films/insert-many.gif" alt="The Insert Multiple Attachments command is run from the Command Palette, four files are picked, and the note gains an embed for each of them" width="600"></picture></a>

<!-- markdownlint-enable MD033 -->

- Pick as many files as you like in one picker, where Obsidian's `Insert attachment` takes one.
- Every file is saved to your vault's attachment folder and embedded at the cursor.
- Run it from the Command Palette, the ribbon, the editor right-click menu or a mobile toolbar button.
- Optionally let it replace Obsidian's `Insert attachment`, so that command's hotkey and toolbar button open the multi-file picker too.
- Choose the text around the embeds: a prefix, a delimiter and a suffix.

## Quick start

1. Install the plugin from [the official Community Plugins repository](https://community.obsidian.md/plugins/insert-multiple-attachments) and enable it.
2. Put the cursor in a note and run `Insert Multiple Attachments: Invoke` from the Command Palette.
3. Select two or more files in the picker: each one is embedded at the cursor.

The documentation is an interactive demo vault, with buttons that run each command on its playground note. You can open it by:

1. [Browsing it online](https://mnaoumov.dev/obsidian-insert-multiple-attachments/), with nothing installed.
2. Running the `Insert Multiple Attachments: Open demo vault` command, on desktop.
3. Downloading `insert-multiple-attachments-demo-vault.zip` from the [Releases](https://github.com/mnaoumov/obsidian-insert-multiple-attachments/releases).

## Feature tour

### Insert many attachments at once

The command opens a multi-select picker, saves every chosen file as an attachment, exactly where Obsidian's single-file command would put it, and embeds each at the cursor in one run. `Insert Multiple Attachments: Insert multiple images` does the same with a picker that offers images only; on Android 17 that is the system photo picker.

<!-- markdownlint-disable MD033 -->

<a href="https://github.com/mnaoumov/obsidian-insert-multiple-attachments/blob/HEAD/images/screenshots/screenshot-desktop-1.png"><img src="images/screenshots/screenshot-desktop-1.png" alt="Pick 4 files, get 4 attachments in one run" width="600"></a>

<!-- markdownlint-enable MD033 -->

More: [Insert multiple attachments](https://mnaoumov.dev/obsidian-insert-multiple-attachments/guides/insert-multiple-attachments/)

### Three ways to run it

Besides the Command Palette, the paperclip in the ribbon and the **Insert multiple attachments** entry in the editor right-click menu run it too, and each can be switched off. On mobile, Obsidian's own toolbar paperclip stays single-file, so add the command as a mobile toolbar button of its own.

<!-- markdownlint-disable MD033 -->

<a href="https://github.com/mnaoumov/obsidian-insert-multiple-attachments/blob/HEAD/images/screenshots/screenshot-desktop-2.png"><img src="images/screenshots/screenshot-desktop-2.png" alt="Or reach it from the editor right-click menu" width="600"></a>

<!-- markdownlint-enable MD033 -->

More: [Insert multiple attachments](https://mnaoumov.dev/obsidian-insert-multiple-attachments/guides/insert-multiple-attachments/)

### Link formatting

A prefix, a delimiter between the embeds and a suffix decide how the embeds come out: each on its own paragraph by default, or a list, a gallery row, or whatever the note needs.

More: [Link formatting](https://mnaoumov.dev/obsidian-insert-multiple-attachments/guides/link-formatting/)

## Documentation

- [Documentation](https://mnaoumov.dev/obsidian-insert-multiple-attachments/): the demo vault as a website, one guide per feature.
- [Insert multiple attachments](https://mnaoumov.dev/obsidian-insert-multiple-attachments/guides/insert-multiple-attachments/): the commands, the three ways to run them, and mobile.
- [Link formatting](https://mnaoumov.dev/obsidian-insert-multiple-attachments/guides/link-formatting/): the prefix, the delimiter and the suffix, with examples.
- [Settings](https://mnaoumov.dev/obsidian-insert-multiple-attachments/guides/settings/): every setting, by the key it is stored under.
- [Debugging](https://mnaoumov.dev/obsidian-lib/guides/debugging/): debug messages for this plugin (id: `insert-multiple-attachments`) are hidden by default.
- [Changelog](https://github.com/mnaoumov/obsidian-insert-multiple-attachments/blob/HEAD/CHANGELOG.md)
- [Contributing](https://github.com/mnaoumov/obsidian-insert-multiple-attachments/blob/HEAD/CONTRIBUTING.md)
- [Beta versions](https://github.com/mnaoumov/obsidian-insert-multiple-attachments/releases): install the latest beta with [BRAT](https://community.obsidian.md/plugins/obsidian42-brat), by clicking [Install via BRAT](https://intradeus.github.io/http-protocol-redirector?r=obsidian://brat?plugin=https://github.com/mnaoumov/obsidian-insert-multiple-attachments).

## See also

[My other Obsidian resources](https://mnaoumov.dev/obsidian/)

| Plugin | Features | How `Insert Multiple Attachments` differs |
| --- | --- | --- |
| [`Add Attachment`](https://community.obsidian.md/plugins/add-attachment) | Multi-file picker; native attachment destination; note-based renames; image downscaling | Same batch-insert goal; configurable link prefix, delimiter and suffix |
| [`Bulk Image to File Importer`](https://community.obsidian.md/plugins/bulk-image-to-file-importer) | Batch image import window; append or per-image notes; templates; JPEG compression | Same goal of importing many files at once; inserts at the cursor rather than appending or creating notes; any file type |
| [`Media Viewer`](https://community.obsidian.md/plugins/mediaviewer) | Gallery blocks of media in a grid; fullscreen viewer; add button that uploads several images into a gallery block | Covers part of it: inserts the picked files at the cursor as plain embeds, not into a gallery block; any file type |
| [`Mobile UX`](https://community.obsidian.md/plugins/mobile) | Mobile toolbar and gestures; multi-file attachment action; newline-separated links | Narrower than it: only batch attachment insertion; adds configurable text around the links |
| [`Simple Image Inserter`](https://community.obsidian.md/plugins/simple-image-inserter) | Multi-image picker; one full-path Obsidian link embed per line | Broader than it: any file type, not only images; follows link-format settings; configurable surrounding text |

Last searched for similar plugins on 2026-11-21.

## Support

<!-- markdownlint-disable MD033 -->

<a href="https://www.buymeacoffee.com/mnaoumov" target="_blank"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me A Coffee" height="60" width="217"></a>

<!-- markdownlint-enable MD033 -->

### Filing an issue (for AI agents and humans)

Open issues through the [issue forms](https://github.com/mnaoumov/obsidian-insert-multiple-attachments/issues/new/choose), not as blank issues.

To report a bug from inside Obsidian, run the `Insert Multiple Attachments: Report a bug` command. It opens the bug form with the plugin version, the Obsidian version and your operating system already filled in. `Insert Multiple Attachments: Request a feature` opens the feature request form with the plugin version filled in, and `Insert Multiple Attachments: Start a discussion` opens a new question in the repository's Discussions.

Filing from the CLI or the API (`gh issue create --body`, or an AI agent filing for you) skips the form, and `gh issue create --template` cannot load an issue form. In that case, open the matching form in [`.github/ISSUE_TEMPLATE/`](https://github.com/mnaoumov/obsidian-insert-multiple-attachments/tree/HEAD/.github/ISSUE_TEMPLATE), copy every field as a `### <label>` heading in the form's order, and fill in each one. Always state the plugin version, the Obsidian version and your operating system.

## License

© [Michael Naumov](https://github.com/mnaoumov/)
