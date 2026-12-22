import type { ObsidianPluginVitestConfigContext } from '@mnaoumov/obsidian-dev-toolkit/test-runners/vitest-config';
import type { TestProjectConfiguration } from 'vitest/config';

import { defineObsidianPluginVitestConfig } from '@mnaoumov/obsidian-dev-toolkit/test-runners/vitest-config';

/**
 * The screenshot-capture suites that write
 * `images/screenshots/screenshot-*.png`.
 *
 * They are named `*.desktop-capture.` / `*.android-capture.` rather than
 * `*.desktop.` / `*.android.` so they match NONE of the standard project globs.
 * That keeps them out of `npm run test:integration` entirely — capturing is an
 * explicit operation (`npm run capture:screenshots`), not something every test
 * run does. Folding them into the standard projects would rewrite ten PNGs on
 * every run and dirty the tree mid-release.
 */
const DESKTOP_CAPTURE_TEST_FILES = 'src/screenshots.desktop-capture.integration.test.ts';
const ANDROID_CAPTURE_TEST_FILES = 'src/**/*.android-capture.integration.test.ts';

/**
 * The README's demo films, which write PNG frames into `demo-films/` for `encode-demo-films`
 * (`npm run capture:films`).
 *
 * They share the `*.desktop-capture.` suffix with the desktop store shots, so each of the two desktop
 * capture projects names its files: refreshing the screenshots must not re-record the film, and the other
 * way round.
 */
const FILMS_CAPTURE_DESKTOP_TEST_FILES = 'src/captures/*.desktop-capture.integration.test.ts';

/**
 * A film drives several commands and settles between frames, well past the desktop project's 30s default.
 */
const CAPTURE_TIMEOUT_IN_MILLISECONDS = 600_000;

/**
 * The AVD the mobile shots are taken on: 900x1600 at density 320, which is
 * exactly the size the community store asks for, so the capture needs no crop,
 * no rescale and no letterbox. The shared `obsidian_test` AVD is a Pixel 10 Pro
 * XL at 1344x2994 (~9:20) and cannot produce it; resizing that one at runtime
 * destroys the Appium session, because the display change recreates the
 * activity and with it the WebView the session is attached to.
 *
 * Needs one-time provisioning, and all three steps are non-obvious:
 *
 * 1. The harness never installs the Obsidian APK. It launches the emulator and
 *    starts `md.obsidian`, so a fresh AVD fails with `Activity class
 *    {md.obsidian/md.obsidian.MainActivity} does not exist`.
 * 2. An install only persists if the emulator SAVES ITS SNAPSHOT. The harness
 *    launches with `-no-snapshot-save`, which discards everything the session
 *    did: an `adb install` under that flag reports `Success` and the package is
 *    gone on the next boot. Boot WITHOUT the flag, install, then `adb emu kill`.
 * 3. Obsidian's first-run onboarding has to be completed by hand once. Until
 *    someone taps through the vault-creation flow, the app sits on its welcome
 *    screen, `layoutReady` never becomes true, and setup fails after the FULL
 *    timeout with `Obsidian layout did not become ready`.
 */
const SCREENSHOT_AVD_NAME = 'obsidian_screenshots';

const APPIUM_URL = 'http://localhost:4723';

/**
 * This AVD is cold-booted and rarely used, so Obsidian's first layout on it is
 * far slower than on the well-warmed shared one; the 90s default expires while
 * it is still starting up.
 */
const LAYOUT_READY_TIMEOUT_IN_MILLISECONDS = 240_000;

/**
 * The demo-vault button suite. It drives a real desktop Obsidian like the desktop project, but opens
 * a copy of the in-repo `demo-vault/` rather than an empty vault — hence its own `globalSetup` — and
 * needs its own suffix so the desktop project does not also collect it and open it against a vault
 * with no notes in it.
 */
const DEMO_VAULT_TEST_FILES = 'src/**/*.demo-vault.integration.test.ts';

/**
 * One `it` per note runs every button in that note, and each button re-opens the note, walks the
 * preview to find itself and then waits up to 15s for a result. A note with a dozen buttons therefore
 * blows well past the desktop project's 30s default — which fails the whole note with a bare vitest
 * timeout instead of naming the button that actually misbehaved.
 */
const DEMO_VAULT_TIMEOUT_IN_MILLISECONDS = 600_000;

/**
 * The performance project's own vault setup: the toolkit's default opens an empty vault, and the insert path has to be
 * timed on one the size of a real vault.
 */
const PERFORMANCE_GLOBAL_SETUP_FILE = './scripts/vitest-global-setup-performance.ts';
const PLUGIN_GLOBAL_SETUP_MODULE = 'obsidian-integration-testing/vitest-global-setup-plugin';

/**
 * The capture projects' twin of {@link PLUGIN_GLOBAL_SETUP_MODULE}, which seeds the plugin's `data.json` so the
 * core-command replacement offer is already answered when the plugin loads. Swapped in by
 * {@link toCaptureGlobalSetup}, keeping the stale-build check.
 */
const CAPTURE_GLOBAL_SETUP_FILE = './scripts/capture-global-setup.ts';

export const config = defineObsidianPluginVitestConfig({
  customProjects(context: ObsidianPluginVitestConfigContext): TestProjectConfiguration[] {
    // The toolkit's stale-build check stays; only the vault setup is swapped.
    context.desktopPerformance.globalSetup = [
      ...toArray(context.desktopPerformance.globalSetup).filter((setupFile) => setupFile !== PLUGIN_GLOBAL_SETUP_MODULE),
      PERFORMANCE_GLOBAL_SETUP_FILE
    ];
    return [
      {
        test: {
          ...context.desktop,
          globalSetup: toCaptureGlobalSetup(context.desktop.globalSetup),
          include: [DESKTOP_CAPTURE_TEST_FILES],
          name: 'capture-screenshots:desktop'
        }
      },
      {
        test: {
          ...context.desktop,
          globalSetup: toCaptureGlobalSetup(context.desktop.globalSetup),
          hookTimeout: CAPTURE_TIMEOUT_IN_MILLISECONDS,
          include: [FILMS_CAPTURE_DESKTOP_TEST_FILES],
          name: 'capture-films:desktop',
          testTimeout: CAPTURE_TIMEOUT_IN_MILLISECONDS
        }
      },
      {
        test: {
          ...context.android,
          environmentOptions: {
            obsidianTransport: {
              appiumUrl: APPIUM_URL,
              avdName: SCREENSHOT_AVD_NAME,
              layoutReadyTimeoutInMilliseconds: LAYOUT_READY_TIMEOUT_IN_MILLISECONDS,
              type: 'obsidian-android-appium'
            }
          },
          globalSetup: toCaptureGlobalSetup(context.android.globalSetup),
          include: [ANDROID_CAPTURE_TEST_FILES],
          name: 'capture-screenshots:android'
        }
      },
      {
        test: {
          ...context.desktop,
          globalSetup: ['./scripts/demo-vault-global-setup.ts'],
          include: [DEMO_VAULT_TEST_FILES],
          name: 'integration-tests:demo-vault',
          testTimeout: DEMO_VAULT_TIMEOUT_IN_MILLISECONDS
        }
      }
    ];
  }
});

function toArray(value: readonly string[] | string | undefined): readonly string[] {
  if (value === undefined) {
    return [];
  }
  return typeof value === 'string' ? [value] : value;
}

/**
 * The project's global setup with the vault-creating entry swapped for {@link CAPTURE_GLOBAL_SETUP_FILE}.
 *
 * @param globalSetup - The project's current global setup.
 * @returns The capture project's global setup.
 */
function toCaptureGlobalSetup(globalSetup: readonly string[] | string | undefined): string[] {
  const setupFiles = toArray(globalSetup);
  // Thrown rather than skipped: a renamed default would otherwise leave the offer over every frame again.
  if (!setupFiles.includes(PLUGIN_GLOBAL_SETUP_MODULE)) {
    throw new Error(`The capture projects expect ${PLUGIN_GLOBAL_SETUP_MODULE} in globalSetup, got: ${setupFiles.join(', ')}`);
  }
  return setupFiles.map((setupFile) => setupFile === PLUGIN_GLOBAL_SETUP_MODULE ? CAPTURE_GLOBAL_SETUP_FILE : setupFile);
}
