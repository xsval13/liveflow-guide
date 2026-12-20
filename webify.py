# Web-only text and behaviour changes on top of the LG code (run after copying new LG files in).
# Every change is a plain string replacement; a missing string is reported, an applied one is skipped next time.
import sys, os
D = os.path.dirname(os.path.abspath(__file__))
R = {
 'index.html': [
  ('<button onclick="help()">Remote</button>', '<button onclick="help()">Shortcuts</button>'),
  ('<button onclick="guide()">TV Guide</button>', '<button onclick="guide()">Guide</button>'),
  ('<script src="remote.js"></script>', '<script src="remote.js"></script><script src="web-ui.js"></script>'),
 ],
 'liveflow.js': [
  ('Choose a format to save it on this LG for this channel.', 'Choose a format to save it in this browser for this channel.'),
  ('No additional tracks exposed by LG.', 'No additional audio tracks in this stream.'),
  ('Cloud sync enabled. Open Remote for button shortcuts.', 'Cloud sync enabled. Shortcuts lists the keyboard keys.'),
  ('LG webOS · Login kept for this session only.', 'Web · Login kept for this session only.'),
  ('Network error. Check server address, TV connection and provider access.', 'Network error. Check server address, internet connection and provider access.'),
  ('Fill missing TV guide', 'Fill missing guide'),
  ('popup("TV Guide"', 'popup("Guide"'),
  ('+btn("Adjust persistent delay","delayHelp()","chip")', ''),
  ('OK Select / expand     CH ± Change channel     Back Return', 'Enter Select / expand     PgUp PgDn Change channel     Esc Back'),
  ('↑ ↓ Channels    ← Recent    → Info    OK Return', '↑ ↓ Channels    ← Recent    → Info    Esc Return'),
  # Keep playing when the tab is hidden or the window minimised (needed for the pop-out window).
  ('visibilitychange",()=>{live&&(document.hidden?end():playLive())}', 'visibilitychange",()=>{}'),
 ],
 'remote.js': [
  ('↑ ↓ Browse　 OK Watch　 Back Cancel', '↑ ↓ Browse　 Enter Watch　 Esc Cancel'),
  ('void popup("Exit LiveFlow?",btn("Keep watching","m.close()","on")+btn("Exit","exitTV()"))', 'void 0'),
 ],
 'logos.js': [
  ("' available on this TV</small>", "' built-in logos</small>"),
  ('Select Automatic there to use your local TV choice.', 'Select Automatic there to use the choice made in this browser.'),
  ('Channel logo saved on this TV', 'Channel logo saved in this browser'),
 ],
 'sync.js': [
  ('Connect your TV to LiveFlow Manager to organise channels from your laptop or phone.', 'Connect this browser to LiveFlow Manager to organise channels from your laptop or phone.'),
  ('Disable automatic login on TV', 'Disable automatic login in this browser'),
  ('Loading channels on LG…', 'Loading channels…'),
  ('Select Connect to enable automatic login on this TV.', 'Select Connect to enable automatic login in this browser.'),
 ],
 'media-info.js': [
  ('Bitrate from LG media pipeline', 'Bitrate from the media player'),
  ('LG media info denied', 'Media info unavailable'),
  ('LG media info: listening', 'Media info: listening'),
  ('LG media info: no details sent', 'Media info: no details'),
  ('LG media info: not on webOS', 'Media info: from the web player'),
  ('LG media info: player has no media ID', 'Media info: waiting for player'),
  ('LG media info: waiting for player', 'Media info: waiting for player'),
  ('LG media info: ', 'Media info: '),
  ('TV byte counter', 'Browser byte counter'),
 ],
 'frame-info.js': [
  ('FPS from LG media pipeline', 'FPS from the media player'),
  ('LG API unavailable', 'Player API unavailable'),
  ('LG decoder rate unavailable', 'Decoder rate unavailable'),
  ('LG video status denied', 'Video status unavailable'),
  (' · LG output ', ' · output '),
  ('"media"===t?" · LG":""', '"media"===t?" · player":""'),
 ],
}
bad = 0
# web-ui.css is inlined (the site serves only html/js/png), between markers so it can be refreshed.
p = os.path.join(D, 'index.html'); h = open(p, encoding='utf-8').read()
css = '<style id="lfWebUi">' + open(os.path.join(D, 'web-ui.css'), encoding='utf-8').read() + '</style>'
h = h.replace('<link rel="stylesheet" href="web-ui.css">', '')
if '<style id="lfWebUi">' in h:
    a = h.index('<style id="lfWebUi">'); b = h.index('</style>', a) + 8; h = h[:a] + css + h[b:]
else:
    h = h.replace('</style><script src="web-shim.js">', '</style>' + css + '<script src="web-shim.js">', 1)
open(p, 'w', encoding='utf-8').write(h)
for f, pairs in R.items():
    p = os.path.join(D, f); s = open(p, encoding='utf-8').read(); o = s
    for a, b in pairs:
        if b and b in s: pass
        elif a in s: s = s.replace(a, b)
        elif not b: pass
        else: print('NOT FOUND', f, a[:70]); bad += 1
    if s != o: open(p, 'w', encoding='utf-8').write(s); print('patched', f)
sys.exit(1 if bad else 0)
