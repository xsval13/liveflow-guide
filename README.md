# LiveFlow TV Web 0.6.0

This release is based on the 0.5.20 TV interface. It keeps draggable columns, font scaling, Picture-in-Picture, Manager sync, EPG and logos.

## Use

Pair with your existing Manager key. Sign-in is session-only unless Remember key is explicitly selected. Saving the key permits access to the playlist from this browser profile. Sync → Sign out and forget this device removes the local key and player history without deleting the Manager or TV profile. Autoplay defaults to off and can be enabled in Settings. Stop other devices first if your provider allows one active stream.

- Click a station to start. Click the video for fullscreen. In fullscreen, browse with arrows and confirm with Enter.
- Space stops or resumes. M mutes. P opens Picture-in-Picture. V opens VLC through Helper 3.
- Info shows the active transport. MPEG-TS audio conversion is optional in Audio. HLS keeps its original audio and uses the audio tracks published in the playlist.
- The player samples TS timestamps and video payloads on the active stream. Fragmented MP4 and other streams without readable TS timestamps use player counters or metadata when available.

## Release and helper

The Worker serves a reviewed Git revision from ASSETS_REV. Configure PLAYBACK_DIGEST with a dedicated SHA-256 playback verifier, separate from the Manager verifier. Keep keys, tokens and credentials out of the repository. Provider requests to the relay use POST with a scoped authorization header. The old URL-token routes are disabled. The provider still receives its normal Xtream requests. Prefer HTTPS.

The optional Windows Helper 3 listens on loopback port 47801. It uses installed VLC for AAC conversion and external playback. Earlier helper versions use the retired protocol. Build the helper with Go for Windows and the same playback verifier supplied to the main.auth linker variable. No FFmpeg download or embedded codec binary is needed. The helper accepts requests from the configured player origin. Do not expose it on a network interface.

Only play streams you are authorised to access. HLS playback uses hls.js and TS playback uses mpegts.js (Apache-2.0). See LOGO-CREDITS.txt for logo credits.
