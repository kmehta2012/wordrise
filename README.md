# Wordrise

[Open Wordrise](https://kmehta2012.github.io/wordrise/)

Wordrise is a personal daily vocabulary trainer. It includes 1,050 original cards in 42 groups, each with two examples. The card backgrounds are procedurally drawn using Canvas. The interface includes Lucide icons under the licenses in src/lucide-LICENSE.txt.

## Getting started

Open the published page or the standalone HTML in a browser. The standalone app has no build or server requirement. Keep using the same browser and the same URL or local file. No account, backend, tracking scripts or remote vocabulary service are used.

Use Settings to adjust the deck size (10 by default), switch the landscape or disable reverse recall. Bookmark useful words and keep your own memory notes. Find those words under Word bank, where you can also add custom cards.

## How scheduling works

- Reviews come before new words. The day changes at local midnight.
- Again returns a card after up to three others, once per day, and schedules a review tomorrow. Close reduces the interval to 1–5 days. Got it advances through gaps of 2, 5, 12, 30, 60, 120 and 240 days.
- The first rating sets the daily color. Every other scheduled review starts with the meaning so you can practice retrieving the word.
- Misses in the daily sentence challenge are due again tomorrow. Extra practice started in the word bank leaves the daily schedule alone.
- Use Space to reveal a card, 1–3 to rate it, H to get a hint, N to take a note, B to bookmark, P to hear the word and Z to undo. Pronunciation audio depends on your browser and its available voices.

## Privacy and backups

Progress, notes, bookmarks and custom words are stored in localStorage. Other people opening the app in a different browser won't see your data. Other pages on the same web origin may share access to this storage. Avoid sensitive notes. Private browsing, clearing site data or moving a local file can make progress unavailable.

Export a JSON backup from Settings before switching browsers, devices or URLs. Importing a backup replaces local data. System speech synthesis may use an online voice depending on browser settings.

## Development

Use Node.js 22 or later. Run `node build.mjs` to assemble the self-contained `dist/index.html`, then `node tests.mjs` for content, scheduling and application checks. No package install is required. For branch-based GitHub Pages deployment, place the generated index.html at the root of the publishing branch.
