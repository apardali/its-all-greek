# It’s All Greek to Me!

The hilarious Greek trivia game: 377 multiple-choice questions about Greek food, culture and superstitions, history and mythology, sayings and slang, Greeks in North America, and growing up with Greek parents. The TV shows the questions; everyone answers on their phone with a 4-letter room code. No accounts, no database. Everything runs from this GitHub repo.

It's a sister game of [Reel Smart](https://github.com/apardali/reel-smart) and [Reel Faith](https://github.com/apardali/reel-faith) and shares their engine.

**Play:** <https://apardali.github.io/its-all-greek/>
**Admin:** <https://apardali.github.io/its-all-greek/admin.html>

## The questions
- All 377 live in `js/questions.js`, one row each: `[topic, level, question, [correct, wrong, wrong, wrong], fun fact]`. The right answer is listed first; the game shuffles the options.
- **Topics** (the category buttons): `food` Food & Drink (40), `culture` Culture & Superstitions (40), `myth` History & Mythology (40), `sayings` Sayings & Slang (40), `diaspora` Greeks in North America (40), `parents` Growing Up Greek (50), `night` Diaspora Night (92, from *The Great Greek Diaspora Trivia Night*), `pics` What Is It? (35 picture questions).
- **Keep-order rows:** a few Diaspora Night questions have answers like "All of the above". Those rows carry a 6th item `{a: index, keep: 1}` so their choices stay in A–D order instead of being shuffled.
- **Levels:** `"easy"`, `"med"` or `"hard"` (107 / 83 / 60). The setup screen's Easy / Medium / Hard buttons deal only that level; Mixed deals all three. If a level runs short in a category, the game tops up from the next level.
- **Fun fact:** after each answer is revealed, the TV (and each phone) shows the fact, and the game waits a few seconds longer so people can read it.

## The picture round ("What Is It?")
- Each picture starts blurred and zoomed in the moment the question appears, then sharpens through the reading time, while the answers arrive, and over about 80% of the answer clock. Faster right answers score more, so an early guess pays off. When the answer is revealed the picture snaps fully clear.
- Pictures live in `img/pics/`: 15 close-ups cut from the game's own box art (`.jpg`) and 20 drawings made for the game (`.svg`). Nothing needs a licence.
- To add one, drop the picture in `img/pics/` and add a row: `["pics", "easy", "What is this?", [right, wrong, wrong, wrong], "fun fact", {img: "img/pics/name.jpg"}]`. Picture rows mix into Everything too.

## Look and sound
- **Setup screen:** laid out like the mockups. On TVs and wide screens `img/setup-tv.jpg` fills the screen and the controls sit in its navy centre panel, with the game's own address in the pill at the bottom. On phones `img/setup-phone-top.jpg` (title and family) sits on top and `img/setup-phone-tile.jpg` repeats the navy panel and Greek-key border down the page.
- **Splash page:** the box art filling the screen — `img/splash-wide.jpg` on TVs and wide screens, `img/splash-tall.jpg` on phones — with an **Έλα μέσα! / Ela mesa!** button in the middle; tapping it (or pressing Enter on a TV remote) opens the setup screen and starts the music. Phones that scan the QR join link skip it.
- Styled after the game's box art: the illustrated scene (`img/greek-tv.jpg`, sharp on the start screen; `img/greek-blur.jpg` behind the game), Aegean blue panels, a Greek-key border, and the meander-filled GREEK title.
- **Background music** (`js/music.js`): three original tunes in Greek dance styles, made by the browser, so there is nothing to license. Each tune is recorded once in the background and the recordings are played back to back, so it stays smooth even on slow TV browsers. They rotate during the game in this order: a 7/8 *kalamatianos*, a *tsifteteli* over a doumbek groove, then a *sirtaki* that starts slow and speeds up every time round (with handclaps once it gets fast). Instruments are bouzouki with tremolo, rhythm bouzouki, bass, doumbek and claps. Music plays on the TV, not on players' phones, and pauses during video clips. Mute with the speaker button or **M**.

## How it works
- **Hosting:** GitHub Pages serves the files in this repo. Nothing else to set up.
- **TV ↔ phones:** peer-to-peer (WebRTC via [PeerJS](https://peerjs.com)). PeerJS's free public service only introduces each phone to the TV; after that they talk directly.
- **Nothing is saved:** scores live only in the TV's memory and disappear when the game ends.
- **Clips (optional):** like Reel Smart, a question can have a YouTube clip or video file. `data/clips.json` links a built-in question to a clip; `data/custom.json` holds questions you add in Admin. Both start empty.
- **Admin security:** only people who can edit this repo can change the game. Keep two-factor authentication on in GitHub.

## Playing
1. **TV:** open the site (TV browser, or a laptop cast/HDMI to the TV) → **TV + phones** → category and difficulty → **Open the lobby**.
2. **Phones:** open the same site → **Join a game** → name + room code (or scan the QR code).
3. Each question appears on its own first, with time to read it (about 2.5–7 seconds depending on its length; phones show the question with "Get ready…"). Then the four answers appear one at a time, and the clock starts once all four are showing.
4. Everyone answers every question; faster right answers score more. The TV moves on by itself after each reveal.
5. **Everything** deals an even mix: each question comes from whichever category has been used least so far, never the same category twice in a row. A 10-question game covers all eight categories.

**One screen** mode is pass-and-play on a single device, with no phones needed.

## Limits to know
- **Connections:** most home Wi-Fi and mobile networks work. Some strict networks block direct connections; if a phone can't join, switch it between Wi-Fi and mobile data.
- **The free PeerJS service has no uptime guarantee.** For a commercial launch, run your own PeerJS server (and a TURN relay) and point the game at it with `?peerhost=your.server&peerport=443`.

## Local testing
Serve the folder with any static server (e.g. `npx serve .`). To test phones without the internet, run a local PeerJS server (`npx peerjs --port 9000`) and add `?peerhost=127.0.0.1&peerport=9000&peersecure=0` to the URL.
