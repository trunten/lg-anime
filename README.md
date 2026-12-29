# Koma TV · LG webOS and Samsung Tizen

Standalone TV clients for LG webOS 3.5 and Samsung Tizen 8+ adapted from [Koma](https://github.com/Braedennn/Koma-Stream). Unofficial, MIT licensed. No PC or companion service is needed while watching. The packaged JavaScript service handles metadata on the TV. A browser fallback is subject to CORS. Internet access is needed except for the local decoder check.

## Playback controls · v0.3.0

On LG and Samsung use Up or Down to see elapsed, remaining and total time. Controls hide after five seconds during playback and stay visible while paused. Play hides them immediately.

- Left and Right preview a time without moving playback. Each tap steps ten seconds. Hold to accelerate if the remote sends repeated key presses.
- OK jumps to the marker and preserves the play or pause state. Play jumps and resumes. Back cancels the preview. During playback, five seconds of inactivity also cancels a preview.
- Without a preview, OK toggles playback and Back exits. Try these controls in Diagnostics → Play local test.

## Samsung Tizen 8+ · standalone preview

[Download Koma TV 0.3.0 for Samsung](https://raw.githubusercontent.com/trunten/lg-anime/main/samsung/Koma_TV_0.3.0.wgt). The standalone widget targets the 2024 QN90D. Hardware testing is pending. It does not require TizenBrew.

1. Save the WGT to your phone or computer on the same Wi-Fi as the TV.
2. In Apps2Samsung TV-Store on the TV, go to Settings → Install your own app. Scan the QR code there or visit http://TV-IP:8077/upload using the TV's local address.
3. Send the file. Confirm Koma TV, package KomaTVqn90, then choose Install on this TV. An armed TV-Store signs the widget locally. Keep the same author certificate for future updates.
4. Open Koma TV from Samsung Apps. In Diagnostics try Play local test and Check connections, then test an episode you have permission to watch. Navigation, AVPlay and installation need verification on the physical TV.

The Samsung build checks its own [release feed](https://trunten.github.io/lg-anime/samsung/latest.json) and shows release notes. For updates upload the new widget through TV-Store. The LG Homebrew feed remains separate. A bundled lookup service listens only on the TV's loopback interface. Samsung AVPlay handles streams with HTML video fallback.

To build the Samsung widget, run sh assets.sh and then python3 samsung/build.py at the repository root. Run CHROME=/usr/bin/chromium python3 samsung/test.py with Playwright for the simulated device checks. Keep samsung/config.xml and samsung/latest.json in sync when making a new release and retain previous widgets.

## LG Homebrew Channel on a rooted TV

In Homebrew Channel open Settings → Repositories → Add repository. Enter the complete URL below and keep the default repository enabled.

    https://trunten.github.io/lg-anime/

GitHub Pages publishes from the root of the main branch. The short address serves the contents of apps.json directly. Keep the trailing slash. If your client needs an explicit JSON address or Pages is offline, use the original feed instead.

    https://raw.githubusercontent.com/trunten/lg-anime/main/apps.json

Return to the app list, reopen Homebrew Channel if needed, and select Koma TV → Install. Updates use this same feed. Start with Diagnostics → Play local test, then Check connections. Both checks are independent of live video playback.

The feed requires public access to this GitHub repository. Each app update includes a Homebrew release on main. Keep previous package URLs intact for cached clients.

## Updating Koma TV

For v0.1.0, open Homebrew Channel, select Koma TV and choose Update to get the latest build. From v0.2.0 onwards Koma checks the public GitHub Pages feed at launch and when returning after six hours. A new release shows its notes on Trending or Top rated. Remind me later dismisses the notice until a later check. Diagnostics offers Check for updates and offline Release notes.

Install update asks Homebrew Channel to download and check the versioned IPK on a rooted LG TV. Installation requires a click. Koma may close during the update. Reopen it and check the version in Diagnostics. If direct installation is unavailable, open Homebrew Channel and select Koma TV → Update. If progress times out, check the installed version before retrying. Direct installation is experimental pending hardware testing.

## Publish a Homebrew update

1. Bump the versions in app/appinfo.json, service/package.json and notes.json. Write up to four short release notes in notes.json and rerun sh assets.sh. Build a fresh IPK using the instructions below.
2. Run `python3 release.py org.koma.uj_VERSION_all.ipk` with the actual filename on Linux with dpkg-deb. This checks the embedded metadata, copies the versioned package into homebrew/ and updates apps.json.
3. Commit the source, apps.json and the new IPK together on main. Use `git add -f homebrew/org.koma.uj_VERSION_all.ipk` because the repository ignores build products by default.
4. After the Pages deployment, run `python3 release.py --live`. This checks the public feed and compares the downloaded IPK with the release checksum and local package.

## Install and try via Developer Mode (unrooted TVs)

Enable Developer Mode on the TV and pair it with your computer. Install the IPK with webOS Dev Manager or the webOS CLI using your configured device name.

    ares-install -d mytv org.koma.uj_0.1.0_all.ipk
    ares-launch -d mytv org.koma.uj

Open Diagnostics and choose Play local test. Expect 12 seconds of silent moving colour bars with a running timer. Check connections tests AniList and a sample episode lookup. It doesn't play the stream. Then try a title you have permission to view. If it fails, take a photo of Diagnostics before closing the app. A successful lookup only confirms a link was returned.

Use arrows and OK or the pointer. Back returns to the previous view. Select an episode with the ±1 and ±10 buttons. Sub/Dub and Autoplay are toggles. During playback use OK to pause and left/right to seek by ten seconds. My list includes saved titles and viewing progress.

## Scope and limitations

- New ES5 interface with AniList trending, top rated and search. Local preferences, last trending page and viewing progress are stored on the TV. Search terms are sent to AniList. Selected titles and episode requests go to Xanime. Posters, captions and video are fetched from their respective hosts.
- Only Koma's Xanime lookup is adapted, from server/stream-providers.js. Exact AniList or fallback MAL identifiers are required. The native player requests HLS directly. WebVTT captions are experimental. No AniVault, account sync, downloads, automatic intro skipping, manga or upscaling.
- The catalogue and episode metadata responded in development. One playlist request returned HTTP 403. This build may find episodes that won't play. TV installation, TLS, remote behaviour and streaming remain unverified on hardware. Older TV firmware may reject current certificates or codecs. Certificate verification stays enabled.
- Browser tests use simulated metadata and a generated H.264 test video. They cannot validate the TV service or live video.

## Build from source

Use Linux with modern Node.js, npm, ImageMagick 6, FFmpeg with libx264 and drawtext, and DejaVu Sans. Generated assets include a test video, icons, the browser fallback and Node's public TLS root certificates. Run the script again after changing service/core.js.

    npm install -g @webos-tools/cli@3.2.6
    ares-config --profile tv
    sh assets.sh
    ares-package app service
    ares-package -I org.koma.uj_0.1.0_all.ipk

Optional checks after generating assets. The browser check needs Python Playwright and Chromium with H.264 playback. The live metadata check uses curl and does not download video.

    CHROME=/usr/bin/chromium python smoke.py
    CHROME=/usr/bin/chromium python test_updates.py
    node live.js

## LG 0.2.2 startup fix

If v0.2.1 opens with only the footer visible, use Homebrew Channel → Koma TV → Update. Close and relaunch Koma. The LG 0.2.2 build removes a strict-mode declaration that older JavaScript engines could not parse. That fix is included in subsequent LG releases.

Before publishing LG builds, extract the IPK with dpkg-deb -x and run test_legacy.js with the extraction directory as its argument in an isolated offline V8 3.28 test environment (Node 0.12.18). This checks the packaged JavaScript, menu creation and search without making network requests. Run the browser smoke tests as well.
