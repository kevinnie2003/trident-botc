<p align="center">
  <img src="docs/images/icon.png" width="128" alt="Trident icon" />
</p>

<h1 align="center">Trident: a Blood on the Clocktower kit</h1>

<p align="center">Everything for playing Blood on the Clocktower in person, in the browser: run the game from your phone, send night info to players' phones, pick from over a thousand scripts, make your own and learn the rules.</p>

<p align="center">
  <a href="https://tridentbotc.com/"><b>Open tridentbotc.com</b></a>
  &nbsp;·&nbsp;
  <a href="README.md">中文</a>
</p>

![Trident](docs/images/en/home.jpg)

No installation required—open the site in any browser on a phone, tablet, or desktop. The home page provides two primary actions: players enter a room code to join, and Storytellers select "Start a game" to choose a script and begin.

## Storytellers

### Mobile Grimoire

Manage an entire game one-handed: seats appear above, with the night order and nominations below. Switch between card, circle, and list layouts; tap any character name to view its ability. Most actions support undo.

![Mobile Grimoire](docs/images/en/grimoire.jpg)

### Setup and Drawing

Select a script from the library, import a script JSON, or upload a script image for AI extraction. Configure the setup manually or with AI, then pass the device for players to draw or deal remaining seats randomly in one tap.

![Setup and drawing](docs/images/en/start.jpg)

### Night Phase

The night order displays only in-play characters; tap any row to wake them, with reminders, poisoning, and drunkenness clearly visible. First-night Minion and Demon information is generated automatically from the Grimoire, accounting for special roles such as the Poppy Grower, Lunatic, and Magician.

![Night order](docs/images/en/night.jpg)

On tablets and desktops, seats, night order, and nominations appear side by side on a single screen.

![Tablet and desktop view](docs/images/en/tablet.jpg)

### Trident Online

Open an online room and players join on their phones using the room code. Night information and choice requests are delivered directly to player devices—no need to close eyes, reducing outside-information risk. Day discussions, nominations, and votes continue in person.

![Trident Online](docs/images/en/online.jpg)

"Let them choose" configures target counts, character filters, and constraints (such as self-selection or dead players), with defaults inferred from each ability. Once players submit, a single tap applies the corresponding reminder token to the Grimoire.

![Night choices](docs/images/en/choose.jpg)

The message list consolidates private threads and group chats per seat, with quick word tiles for rapid replies.

![Messages and group chats](docs/images/en/whisper.jpg)

### Recording to Text

During the day, enable recording to transcribe table talk about every 30 seconds and save it with the game for later review and AI recaps. Audio is never retained on the device; please inform all players present before recording.

![Recording to text](docs/images/en/record.jpg)

### Results and Recaps

After ending a game and choosing the winner, every player's phone displays the result and timeline, supports MVP voting, and allows anonymous Storyteller ratings. Games auto-save locally and sync across devices when signed in.

![Results and recaps](docs/images/en/ending.jpg)

## Players

### Information and Notes

Once seated, submit night choices and receive information on your phone; press and hold to reveal your character. Notes stay strictly local, supporting both free-form text and circle markers for alignment leans and claims.

![Receiving night info](docs/images/en/player-night.jpg)

![Player notes](docs/images/en/player-day.jpg)

### Performance and Stats

The summary view reviews your nightly and daily actions alongside the full table. Sign in to record game history, win rate, MVP counts, and over two hundred achievements.

![Performance summary](docs/images/en/perf.jpg)

![Player stats](docs/images/en/stats.jpg)

### Profile

Manage your outfit, stats, friends, and notification preferences under Me. Outfits come in chibi and pixel styles, with many items unlocked by achievements, characters and games played. The Community tab hosts meetups, games, scripts and discussions. Signed-in players who finish a game together become friends automatically, with one-tap room joining.

![Profile](docs/images/en/me.jpg)

## Script and Role Tools

### Script Library

Browse over a thousand official, tournament, and community scripts. Search by name, author, or character; filter by tags and character sets; sort by rating, popularity, or upload date; preview all roles, save favorites, share links, and upload your own scripts once signed in. Use "AI pick" when unsure what to play.

![Script library](docs/images/en/library.jpg)

### Role Guide

Search any role to inspect its ability, night reminders, jinxes, and the scripts that include it. Tap any character under "All abilities" during a game to view the same reference.

### Script Maker

No JSON editing required: select from the library catalogue or author custom characters, and reorder the night order via drag and drop. Start a game immediately, export JSON, or upload directly to the library.

![Script Maker](docs/images/en/maker.jpg)

### Script Sheets

Generate classic-style script sheets in seven color palettes and nine title styles from the Script Maker, library, or any script JSON.

![Script sheets](docs/images/en/sheets.jpg)

If you only have an image, use "Script from image" to extract characters and abilities with AI, automatically filling icons and night reminders from the library.

## Onboarding

The beginner rules span nine chapters with interactive examples and a short quiz at the end.

![Beginner rules](docs/images/en/learn.jpg)

Both players and Storytellers get interactive offline walkthroughs—a demo room and a demo town—built on the real interface with no network required and no data saved.

![Interactive walkthrough](docs/images/en/tutorial.jpg)

## AI Features

AI features use your own API key: select a provider in AI settings and configure your key and model (Claude, DeepSeek, OpenAI, Gemini, OpenRouter, or any OpenAI-compatible endpoint). Keys stay in your local browser and are never saved to your account. There are two exceptions. When you use your own OpenAI key for transcription inside an online room, the key is held temporarily in that room and deleted when the room expires. When you host an AI Storyteller room, the key is held in that room and deleted when the game ends. All non-AI features work without a key.

- **AI Storyteller**: play without a human Storyteller. The AI runs the whole game for 5 to 15 players, who talk face to face and use their phones for night actions, abilities, nominations, and votes. Characters that depend on what players say, such as those with madness, are not supported yet: they are listed before the game and left out of it. After the game, players vote on whether it counts in their stats.
- **AI setup**: generates a complete setup for the script and player count, supports locking selected characters while filling the rest, accepts targeted revisions (e.g., "swap out the Drunk"), and reviews custom setups. After the draw, it can also assign the Drunk, Red Herring, and Demon bluffs.
- **AI Assistant**: ask questions at any time mid-game using the current Grimoire, full game log, recording transcripts, and group chats; suggested player messages can be sent with one tap.
- **Night info**: in active online rooms, drafts each player's nightly message automatically—marking whether it is true or false with reasoning (e.g., "Vortox in play, but the Monk in seat 5 protects them")—for Storyteller review before sending.
- **AI recap**: generates a shareable recap image highlighting turning points and MVPs for both teams. If the Storyteller has no AI configured, players may generate it using their own key.
- **Transcript correction**: after the game, fixes misheard character names, player nicknames, and game terms, keeping the original text for comparison.
- **AI script pick**: describe preferences to receive three recommended scripts from the library with explanations.
- **Script from image**: extracts characters, abilities, and night order from a script sheet photo.
- **Script Maker AI**: drafts night reminders and tokens from ability text, and generates icons or logos using an OpenAI key.

## Additional Features

- **Add to Home Screen**: install as a PWA for full-screen display, notifications, and instant resumption of active rooms or games. Step-by-step instructions appear on first visit.
- **Accounts and sync**: sign in via Google or email verification code to sync Storyteller saves, AI recaps, and player stats. Optional for all core play, with permanent account deletion available anytime.
- **Offline support**: after the initial visit, in-person hosting without an online room works offline.
- **Bilingual interface**: defaults to Simplified Chinese; switch to English under Me.

## Development

- `web/`: frontend application (Vite + React), automatically deployed on push to `main`. See [web/README.md](web/README.md).
- `relay/`: online relay and account service built on Cloudflare Workers. See [relay/README.md](relay/README.md).
- `tools/readme-images/`: screenshot generation scripts for this README.

## Credits

This project was originally built with reference to [storytellerplus](https://github.com/txstc55/storytellerplus) (an iPad app) by [txstc55](https://github.com/txstc55). Thank you.

The previous web repository was [kevinnie2003/storytellerplus](https://github.com/kevinnie2003/storytellerplus); its old address redirects here.

English character data and icons come from resources published by The Pandemonium Institute for community toolmakers ([botc-release](https://github.com/ThePandemoniumInstitute/botc-release)), used under the [Community Created Content Policy](https://bloodontheclocktower.com/pages/community-created-content-policy).

<img src="docs/images/ccc-sleeve.png" width="160" alt="Community Created Content" />

Achievement badge icons come from [game-icons.net](https://game-icons.net) by Lorc, Delapouite, and other contributors, used under [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/).

Script sheets use Noto Serif SC (Google and Adobe), and for titles Ma Shan Zheng, ZCOOL XiaoWei, Zhi Mang Xing, ZCOOL QingKe HuangYou, Long Cang, and ZCOOL KuaiLe (all from [Google Fonts](https://fonts.google.com)), under the [SIL Open Font License 1.1](https://openfontlicense.org). Sheet layout follows the classic style of [botc-script-sheet](https://github.com/kevinnie2003/botc-script-sheet).

Licensed under [CC BY-NC 4.0](LICENSE), consistent with the original project: share and adapt with attribution for non-commercial use.

## Disclaimer

- This is an unofficial third-party tool. It is not affiliated with, endorsed, sponsored, or approved by Blood on the Clocktower or The Pandemonium Institute.
- It is intended solely for personal, non-commercial use to support in-person play.
- All game names, images, characters, and related materials belong to their respective copyright and trademark holders.
- The app ships only the English character text published by TPI for community toolmakers so official scripts can load. Character images are fetched from their original sources at runtime and cached locally for offline display without redistribution. Screenshots in this README are for illustration and demonstration only.
- All referenced assets are used strictly for illustration, demonstration, and non-profit purposes under fair use principles.
