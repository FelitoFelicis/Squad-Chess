# Builds the single-file web page: inlines css/*.css and js/*.js in the order index.html lists them.
#   python3 tools/build_web.py [out.html]         -> claude.ai artifact page (multiplayer via the artifact room)
#   python3 tools/build_web.py --site [out_dir]   -> public static site (multiplayer peer-to-peer via PeerJS), copies assets
#   python3 tools/build_web.py --exe [out_dir]    -> desktop app page (PeerJS online + LAN hub, fonts embedded), copies assets
import re, sys, os, shutil, base64
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..') + '/'  # repo root (this file is in tools/)
args = [a for a in sys.argv[1:] if not a.startswith('--')]; exe = '--exe' in sys.argv; site = '--site' in sys.argv or exe
h = open(R + 'public/index.html').read()
def css(m): return '<style>' + open(R + 'public/' + m.group(1)).read().replace('../assets/', 'assets/') + '</style>'
def js(path): return '<script>' + open(R + path).read().replace('</script', '<\\/script') + '</script>'
h = re.sub(r'<link rel="stylesheet" href="([^"]+)">', css, h)
desc = 'Squad Chess: a pixel-art fantasy auto battler tournament for 128 to 1024 contenders, against bots or friends. Evolve a squad of four Peasants through a 137-unit class tree up to Lv10, collect items in 5 rarities and item sets, pick neutral difficulty, beat bosses, climb leagues into the championship.'
meta = '<meta name="description" content="%s">' % desc if site else '<meta name="claude:search" content="%s">' % desc
h = h.replace('<title>Squad Chess</title>', '<title>Squad Chess</title>\n' + meta)
room = (js('vendor/peerjs.min.js') + js('public/peer-room.js') if site else '') + (js('public/lan-room.js') if exe else '') + js('public/room-conn.js')
if exe:  # offline: Rubik (variable font, every weight) embedded
    font = base64.b64encode(open(R + 'vendor/rubik.woff2', 'rb').read()).decode()
    h = re.sub(r'<link rel="preconnect"[^>]*>\n?', '', h)
    h = re.sub(r'<link href="https://fonts.googleapis.com[^>]*>', "<style>@font-face{font-family:'Rubik';font-weight:300 900;font-display:block;src:url(data:font/woff2;base64,%s) format('woff2');}</style>" % font, h)
    assert 'fonts.googleapis' not in h
h = h.replace('<script src="/shared/data.js"></script>', '<script>window.AB_OFFLINE=true;</script>' + js('shared/data.js'))
h = h.replace('<script src="/shared/engine.js"></script>', js('shared/engine.js') + room)
h = re.sub(r'<script src="(js/[^"]+)"></script>', lambda m: js('public/' + m.group(1)), h)
body = h.split('<body')[1]
assert '<script src=' not in body, 'external script left'
assert '<link rel="stylesheet"' not in h
if site:
    out = args[0] if args else R + ('_exe' if exe else '_site')
    os.makedirs(out + '/assets', exist_ok=True)
    open(out + '/index.html', 'w').write(h)
    for f in os.listdir(R + 'public/assets'): shutil.copy(R + 'public/assets/' + f, out + '/assets/' + f)
    if not exe: open(out + '/.nojekyll', 'w').write('')
else:
    open(args[0] if args else R + '_web/index.html', 'w').write(h)
print(len(h))
