# DM Screen

Tablet DM screens for an ongoing D&D 5e campaign, one page per adventure, behind a launcher. The site installs as one app, **DM Screen**, on the tablet's home screen and works offline once each adventure has been opened.

Live at **https://dm.mgriffioen.com/** (GitHub Pages; the domain is set by `CNAME`).

| Adventure | Path |
|---|---|
| Keys from the Golden Vault: **Reach for the Stars** | [`reach-for-the-stars/`](reach-for-the-stars/) |
| Shangri-La: **The Last Resort** | [`the-last-resort/`](the-last-resort/) |
| *A Wild Sheep Chase* | [`archive/the-wild-sheep-chase/`](archive/the-wild-sheep-chase/) (not on the launcher) |

## Install on the tablet

1. Open https://dm.mgriffioen.com/ in Chrome.
2. Menu (⋮) → **Install app** (or **Add to Home screen**).
3. Launch it from the home screen. It opens to the adventure list; **‹ DM Screen** in each adventure's top bar goes back to it.

If the tablet already has the old "Last Resort" app installed, it keeps the old name and icon until it's removed and reinstalled. Its party, initiative, notes and Echo address are kept either way: they're saved per adventure in the browser (`lr-…` and `rfs-…` keys in `localStorage`).

Open the app once while online, and open each adventure once, so everything is cached for offline play. After an update, close the app fully and reopen it.

## Password and the encrypted book text

Every page opens on the same password screen; each device asks once. `LOCK_HASH` (the SHA-256 of the password) is near the top of `index.html` and of each adventure's `index.html`, and in dm-screen-source's `the-last-resort/page/app.html`; change them all together.

Every adventure is **encrypted**, so nothing in this public repo gives the story away: Reach for the Stars' content, maps and art are in `reach-for-the-stars/enc/`, and The Last Resort's whole page (`page/app.html`), content, maps and portraits are in `the-last-resort/enc/`. `the-last-resort/index.html` is only a password screen that decrypts the real page. Only the site password unlocks them:

- The readable pages, Markdown and images live in the private repo **mgriffioen/dm-screen-source**, with the tools. Make every change to an adventure there.
- Each file is encrypted with AES-256-GCM under a random content key; file names are hashed, and `enc/files.json` lists them.
- `keywrap.json` holds that content key wrapped with the password (PBKDF2-SHA256, 600,000 rounds). `enc.js` unwraps it when the password is entered and keeps the key on the device.

To change an adventure: edit it in dm-screen-source, then run `python3 tools/build.py <adventure> ../dm-screen-site` there (`the-last-resort` or `reach-for-the-stars`) and commit that adventure's `enc/` here. To change the password: update `LOCK_HASH` in `index.html`, each adventure's `index.html` and dm-screen-source's `the-last-resort/page/app.html`, run `python3 tools/set_password.py` in dm-screen-source, and commit the new `keywrap.json`.

This repo (**mgriffioen/dm-screen-site**) started fresh on 2026-12-14 with only encrypted files. The old repo, **mgriffioen/dm-screen**, has the readable history and is private; don't push its branches here.

## Files

| Path | What it is |
|---|---|
| `index.html` | The launcher: the adventure list. Also forwards old Last Resort links (`/#s1` etc.) to `the-last-resort/` |
| `enc.js` | Unlocks and decrypts encrypted adventure files (`DMEnc`) |
| `keywrap.json` | The content key, wrapped with the password |
| `sw.js` | One service worker for the whole site: precaches every adventure (and each `enc/files.json` listing), network-first |
| `manifest.webmanifest`, `icons/` | Home-screen install |
| `the-last-resort/index.html` | The Last Resort's password screen; it decrypts and shows the real page |
| `the-last-resort/enc/` | Its encrypted page, content, maps and portraits (built from dm-screen-source) |
| `the-last-resort/cover.jpg` | The launcher card's picture (the Shangri-La player handout) |
| `reach-for-the-stars/index.html` | Reach for the Stars' page |
| `reach-for-the-stars/enc/` | Its encrypted content, maps and art (built from dm-screen-source) |
| `archive/the-wild-sheep-chase/` | The first DM screen, kept as it was. Live at https://dm.mgriffioen.com/archive/the-wild-sheep-chase/ |
| `CNAME`, `.nojekyll` | GitHub Pages domain; serve files as-is |

## Reach for the Stars

Same engine as The Last Resort (stat blocks, tap-to-roll, initiative and party, the Echo Show link, the player screen, SpellMaster printing), with:

- **Story pages by floor**: The Job, Ground Floor, Upper Floors, Below, Conclusion. The book's text plus the falling star, the gricks in the deadfall, Elra coming along and Vasil's reward; 🎭 marks open slots to fill in. Each floor's at-a-glance table links every area to its section.
- **Drawer trackers**: Eldritch Surge (roll the d4, the 10-minute clock, the statue in D24, a log), the Ritual in D27 (Markos's steps, the four crystals' HP, faltering), Mansion rooms visited and flags, and Elra's hints.
- **Skins**: *Manor* (candlelit gothic) for the house and *Far Realm* (violet and sick green) for Below. The other skins are still in 🎨.
- The Echo link uses the same address as The Last Resort. The Echo's Sound tab is still The Last Resort's for now.
