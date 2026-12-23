# Wordrise

[Open Wordrise](https://kmehta2012.github.io/wordrise/)

Wordrise is a personal daily vocabulary trainer. It includes 1,050 original cards in 42 groups, each with two examples. The card backgrounds are procedurally drawn using Canvas. The interface includes Lucide icons under the licenses in src/lucide-LICENSE.txt.

## Getting started

Open the published page or the standalone HTML in a browser. The app works locally without an account. The published version also offers optional cross-device sync.

Use Settings to adjust the deck size (10 by default), switch the landscape or disable reverse recall. Bookmark useful words and keep your own memory notes. Find those words under Word bank, where you can also add custom cards.

## How scheduling works

- The goal counts reviews and new words together. Due reviews come first, oldest due date first. For ties, Again comes before Close, then Got it. Remaining slots go to unseen words in deck order, with custom words first. The day changes at local midnight.
- Again returns a card after up to three others, once per day, and schedules a review tomorrow. Close reduces the interval to 1–5 days. Got it advances through gaps of 2, 5, 12, 30, 60, 120 and 240 days.
- The first rating sets the daily color. Every other scheduled review starts with the meaning so you can practice retrieving the word.
- Misses in the daily sentence challenge are due again tomorrow. Extra practice started in the word bank leaves the daily schedule alone.

## Keyboard controls

In the daily deck or group practice, rate either side with ↑ for Got it, ↓ for Again or 1 / 2 / 3 for Again / Close / Got it. Press Z to undo and return to the side you were looking at. Use ← and → to browse without grading and Space to flip. H shows a hint, N opens a note, B bookmarks and P plays pronunciation. Audio depends on the voices available in your browser.

## Sync across devices

1. Open the live site on the device that has your existing progress. Choose the cloud icon or Settings → Sync devices. Sign in with Puter and wait for the last-sync time.
2. Do the same on your other devices with the same account. Each browser keeps a local copy and syncs after edits, when returning to the app, and periodically during active study. You can also select Sync now. If disconnected, keep studying and reconnect in the same browser.
3. Reviews, notes, bookmarks, custom cards and preferences merge by item. When two devices edit the same field, the newer timestamp wins. Use automatic time on each device. Flips, browsing position and extra practice are temporary.

Opening the sync panel loads [Puter.js](https://docs.puter.com/). Sign-in enables remote storage under that account. Cloud saves use app-specific private key-value entries, with a separate snapshot per device. Puter usage counts toward your account allowance. Turning sync off disconnects this browser and retains local and cloud copies. The standalone HTML runs locally. Use a backup to move from a local file to the live app.

## Privacy and backups

Progress, notes, bookmarks and custom words are stored in localStorage. Other people opening the app in a different browser won't see your data. Other pages on the same web origin may share access to this storage. Avoid sensitive notes. Private browsing, clearing site data or moving a local file can make progress unavailable.

Export a JSON backup from Settings before switching browsers, devices or URLs. Importing a backup replaces local data and the changes sync if connected. System speech synthesis may use an online voice depending on browser settings.

## Development

Use Node.js 22 or later. Run `node build.mjs` to assemble the self-contained `dist/index.html`, then `node tests.mjs` for content, scheduling, navigation and simulated cross-device sync checks. No package install is required. For branch-based GitHub Pages deployment, place the generated index.html at the root of the publishing branch.
