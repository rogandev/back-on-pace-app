# Get Back on Pace

React/Vite race pace tools with a Capacitor iOS wrapper. Both calculators run locally; Google Fonts requires a network connection, with system font fallbacks offline.

## Race Day

Set the race distance and a finish time or goal pace. The even plan includes the actual distance of the last partial mile; pace groups use inclusive split numbers (e.g. 1–5) and individual edits override a group. The projection updates while editing, and **Balance unedited miles** explicitly adjusts only splits without a group or override. Locking requires a finish within half a second of the goal and never slower than it; rounding is for display only. A locked plan is stored locally in this browser or iOS installation, not synced across devices. Tap a locked split to open Back on Pace with its pace as the current average default and the split target; the calculation still uses the locked overall finish time.

## Web development

Use Node.js 24 LTS and npm:

```sh
npm ci
npm test
npm run lint
npm run dev
```

## iPhone simulator

Requires Xcode with an installed iOS simulator runtime and its license accepted.

```sh
npm run ios:sync
npm run ios:open
```

In Xcode, select the **App** scheme and an iPhone simulator, then Run. No paid developer enrollment or real-device signing is needed. Alternatively, `npm run ios:run` builds, syncs, and offers a simulator target.

Always run `npm run ios:sync` after web changes: the native app loads bundled `dist` assets, not a development server. Commit `ios/` and `capacitor.config.json`; generated web assets and native caches are ignored.

Local bundle ID: `com.rogandev.backonpace`. This does not register an App Store identifier. Icons and launch artwork remain Capacitor defaults pending production branding.

## First Mac build

The first build used official Node.js 24.21.0 extracted under `/tmp/node-v24.21.0-darwin-arm64`, without changing system configuration. Until Node is installed separately, prefix commands with:

```sh
export PATH=/tmp/node-v24.21.0-darwin-arm64/bin:$PATH
```

That temporary runtime may disappear after a restart or cleanup.

Production dependencies have no reported npm audit advisories. Three moderate development-only findings remain in Capacitor CLI's xcode/uuid dependency chain; npm's proposed forced downgrade was not applied.

### Current-mile recovery

From a locked Race Day split, use **Load pace**, then **Current mile** to aim for the next mile marker (or the finish on a partial split). The selected split supplies its goal pace. Enter the average pace for that split, including time stopped, not your overall race average. Pick a quick position in quarter-mile or 0.15-mile steps. **Whole race** still targets the locked race finish time. In standalone Back on Pace, Current mile starts at 0.25 mi with an editable goal pace and a one-mile target.
