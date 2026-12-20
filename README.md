# LiveFlow TV · web

The browser version of LiveFlow TV, served by the `liveflow-tv` Cloudflare Worker, which reads this branch.
The code is the LG app's (0.5.16) with `web-shim.js` for the browser: the private key typed once, the
provider reached through the Worker's relay, and hls.js / mpegts.js in place of the TV's player.
No personal data: the provider login and the private key are never in these files.

Third-party: `vendor/hls.min.js` (Apache-2.0), `vendor/mpegts.js` (Apache-2.0), channel logos from
tv-logo/tv-logos (see LOGO-CREDITS.txt).
