# Koma TV · LG webOS and Samsung Tizen

Standalone TV clients for LG webOS 3.5 and Samsung Tizen 8+ adapted from [Koma](https://github.com/Braedennn/Koma-Stream). Unofficial, MIT licensed. No PC or companion service is needed while watching. The packaged JavaScript service handles metadata on the TV. A browser fallback is subject to CORS. Internet access is needed except for the local decoder check.

## AniList · optional account sync

Choose **AniList → Sign in with QR** on each TV. Scan with a phone browser, compare the six characters, approve on AniList and confirm your account name on the TV. Each code lasts five minutes. Only scan a code on your own TV. A private window or browser that loses session storage during redirects may require another attempt.

- **My list** shows the account list. Choose All statuses to filter it. The default view also includes local partially watched titles. Adult titles are excluded. Open **✓ Saved** on a title to change status or rate it in tenths. Confirm removal only if you want to delete the AniList entry, including progress and rating, across devices.
- **+ My list** adds a title to Planning. Finishing playback updates episode progress and marks a known final episode Completed. Skips to the end can count. Exact resume times stay on that TV. Already completed entries are not reset by replaying an episode.
- Use **AniList → Import local list** after the initial sync to add missing titles. The original local library stays separate. Sign out to return to it. Sign-out removes the TV's token and account cache, including pending edits. It does not revoke access on AniList.
- Sync runs at launch, on resume, on My list, when editing and about every five minutes while browsing. Use **Sync now** for an immediate refresh. List reads are paginated and staged before replacing the cache. Offline changes are queued locally and retried on sync. Newer episode counts take priority. A pending deletion is dropped if the online entry changed. Status and rating edits can overwrite remote values on the next sync. Failed changes remain pending. Storage limits apply, particularly on TVs with very large lists.
- The TV stores a bearer token in app local storage. Anyone with access to that storage, including root, may be able to read it. Only connect trusted TVs. Reauthorise if the token expires. The provider adapters receive no AniList credentials.

### Pairing service

The registered redirect is https://trunten.github.io/lg-anime/login/ and the public client ID lives in login/client.js. The phone uses the AniList OAuth implicit flow with session state checking. The original QR fragment contains a random slot and a separate secret key. The TV keeps a separate random reader capability. TweetNaCl.js 1.0.3 seals the token on the phone. Only encrypted payloads go to the Cloudflare Worker. The TV checks the account directly with AniList. Pairing records are closed after consumption or cancellation, expire in five minutes and are swept every five minutes. Normal sync has no dependency on the Worker.

For a separate deployment, register your own AniList client, change the public client ID, QR destination and relay origins (including the phone CSP), apply pairing/schema.sql to D1, bind it as DB to pairing/worker.mjs and schedule the expiry sweep every five minutes. Deploy Worker changes separately from GitHub Pages. Never commit a client secret or account token. The TV bundles qrcode-generator 1.4.4 and TweetNaCl.js. Keep the phone and TV NaCl files identical.

For an offline integration test, install Playwright, Pillow and zxing-cpp. After building both packages run CHROME=/usr/bin/chromium python3 test_sync.py /path/to/extracted/usr/palm/applications/org.koma.uj. The test decodes the real QR, simulates OAuth and exercises list sync without a real account.

## Playback sources and remote settings

Open Sources to enable or disable a provider, test a sample sub lookup (Cowboy Bebop episode 1, no playback), refresh the feed or switch to built-in settings. With multiple providers enabled, choose which to try first globally or by title. Down during playback skips to the next remaining provider if one exists. Switching stops the current player and uses the usual saved position when the next stream supports seeking. Back cancels a pending lookup.

This build includes Xanime only. Multiple links can still share the same infrastructure. A full outage can prevent playback. AniList handles browsing separately. My list and the saved first Trending page can help during a catalogue outage. The app tries alternate links, then remaining lookup hosts and providers. Each lookup has a 25-second deadline. Errors return to the title when the queue runs out.

The [settings feed](https://trunten.github.io/lg-anime/providers.json) is checked at startup and roughly every six hours while active. It sends no viewing history to Pages. The TV starts with the last valid saved feed or built-in settings. The current playback queue stays unchanged. For a settings-only change, edit providers.json on main, keep schema 1 and increment revision. To roll back, republish the old settings with a higher revision. Keep all installed IDs. Unknown IDs are ignored. Order providers by preference, set enabled to false to suspend one, list up to three approved lookup hosts per provider and put failed media hostnames in blockedMedia. Local opt-outs persist. Use built-in settings pauses feed checks and bypasses remote policy until re-enabled.

Only bundled code runs. Xanime permits xanime.me and a single subdomain for lookup, and only its compiled media domains for results. New domains outside these rules, parser fixes and new adapters require new packages. Add an ES5 module in service/providers, register it in service/core.js and include its settings in the feed. Follow the existing adapter interface for host validation, media validation, referer, episode and caption handling. Keep exact ID checks. Run sh assets.sh before packaging. After building both packages run CHROME=/usr/bin/chromium python3 test_sources.py /path/to/extracted/usr/palm/applications/org.koma.uj with Playwright. The second provider in this test exists only in memory.

### Other sources reviewed

The [original service overview](https://github.com/Braedennn/Koma-Stream/blob/main/servers/README.md) describes local AniVault playback and AllAnime catalogue/audio counts. [AniVault routes](https://github.com/Braedennn/Koma-Stream/blob/main/servers/anivault-scraper/src/routes.ts) list AnimeHeaven, Anikoto and DesiDub. Integrating the whole service would add a local server and proxy dependency. The [extra adapters](https://github.com/Braedennn/Koma-Stream/blob/main/server/stream-providers.js) use Xanime for subs only because of unreliable dub labels and leave Anigato disabled pending permission. These TV builds retain the existing Xanime sub and dub choices. Other possibilities include [Jikan](https://github.com/jikan-me/jikan-rest) for catalogue metadata with MAL ID matching and [Jellyfin](https://jellyfin.org/) for a personal media library. None of the alternatives are enabled or verified for playback here.

## Playback controls · v0.5.1

On LG and Samsung use Up or Down to see elapsed, remaining and total time. Controls hide after five seconds during playback and stay visible while paused. Play hides them immediately.

- Left and Right preview a time without moving playback. Each tap steps ten seconds. Hold to accelerate if the remote sends repeated key presses.
- OK jumps to the marker and preserves the play or pause state. Play jumps and resumes. Back cancels the preview. During playback, five seconds of inactivity also cancels a preview.
- Without a preview, OK toggles playback and Back exits. Try these controls in Diagnostics → Play local test.

## Samsung Tizen 8+ · TV-Store updates

Add this signed source once in Apps2Samsung on your phone or computer.

```text
https://koma.trunten-atp.workers.dev/k.signed
```

The original `/repository.json.signed` URL remains valid. Both paths serve the same signed catalogue directly using the same key. Add only one. The existing source ID and public key are unchanged. The same catalogue also offers Matchday. The two applications have separate package IDs and update independently.

1. Open **Your sources** and add the URL above. Check **Trunten TV** by **trunten** and compare the full key fingerprint below.
2. Select your TV and use **Send sources to TV** under TV-Store or Toolbox. Confirm **Add source** on the TV after checking the fingerprint again.
3. Open TV-Store, find **Koma TV** from the Trunten TV source and install it. If the previous copy was uploaded manually, choose **Install from Trunten TV instead** when offered. Keep the same author certificate and avoid uninstalling first, which can erase local data.
4. Use **Update** or **Update all** in TV-Store for future releases. From Koma 0.5.1 onwards the update prompt can open the app listing directly on TV-Store 0.3.28 or newer. If it opens the main store, choose Koma TV there.

Public key fingerprint (SHA-256)

```text
9235bf34d5fb419ed37ed3c8706d132bb6110677fed18ed85efbde1702d55fb3
```

### Manual installation fallback

[Download Koma TV 0.5.1 for Samsung](https://raw.githubusercontent.com/trunten/lg-anime/main/samsung/Koma_TV_0.5.1.wgt). The standalone widget targets the 2024 QN90D. Hardware testing is pending. It does not require TizenBrew.

1. Save the WGT to your phone or computer on the same Wi-Fi as the TV.
2. In Apps2Samsung TV-Store on the TV, go to Settings → Install your own app. Scan the QR code there or visit http://TV-IP:8077/upload using the TV's local address.
3. Send the file. Confirm Koma TV, package KomaTVqn90, then choose Install on this TV. An armed TV-Store signs the widget locally. Keep the same author certificate for future updates.
4. Open Koma TV from Samsung Apps. In Diagnostics try Play local test and Check connections, then test an episode you have permission to watch. Navigation, AVPlay and installation need verification on the physical TV.

The Samsung build checks its own [release feed](https://trunten.github.io/lg-anime/samsung/latest.json) and shows release notes. The signed source above handles future updates after you select it in TV-Store. The LG Homebrew feed remains separate. A bundled lookup service listens only on the TV's loopback interface. Samsung AVPlay handles streams with HTML video fallback.

To build the Samsung widget, run sh assets.sh and then python3 samsung/build.py at the repository root. Run CHROME=/usr/bin/chromium python3 samsung/test.py with Playwright for the simulated device checks. Keep samsung/config.xml and samsung/latest.json in sync when making a new release and retain previous widgets.

### Publishing Samsung releases

The Samsung build writes the final widget size, SHA-256, Tizen requirement and build date into samsung/latest.json. Commit the versioned widget and generated feed together. Never replace published widget bytes under the same version. Run `node samsung/check_store.mjs` before publishing and `node samsung/check_store.mjs --live` after GitHub refreshes.

The dedicated Cloudflare Worker `koma` runs samsung/store.mjs. It reads the public main-branch Samsung feeds for Koma TV and [Matchday](https://github.com/trunten/matchday), signs on demand in five-minute time windows and serves the Apps2Samsung manifest and adjacent public key. No cron job or PC is needed. Normal releases need no Worker deployment. Preserve the SIGNING_KEY secret and PUBLIC_KEY binding when updating Worker code. The private key was generated in Cloudflare's execution environment and stored as a Worker secret. Losing it requires a new key and source approval. The public copy is in samsung/repository.pem. Protect write access to main, since published builds are trusted by the source.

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
- Only Koma's Xanime lookup is adapted, from server/stream-providers.js. Exact AniList or fallback MAL identifiers are required. The native player requests HLS directly. WebVTT captions are experimental. No AniVault, downloads, automatic intro skipping, manga or upscaling.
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
