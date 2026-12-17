# Builds the single-file web page: inlines css/*.css and js/*.js in the order index.html lists them.
#   python3 build_web.py [out.html]         -> claude.ai artifact page (multiplayer via the artifact room)
#   python3 build_web.py --site [out_dir]   -> public static site (multiplayer peer-to-peer via PeerJS), copies assets
import re, sys, os, shutil
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..') + '/'
args = [a for a in sys.argv[1:] if a != '--site']; site = '--site' in sys.argv
h = open(R + 'public/index.html').read()
def css(m): return '<style>' + open(R + 'public/' + m.group(1)).read().replace('../assets/', 'assets/') + '</style>'
def js(path): return '<script>' + open(R + path).read().replace('</script', '<\\/script') + '</script>'
h = re.sub(r'<link rel="stylesheet" href="([^"]+)">', css, h)
desc = 'Squad Chess: a pixel-art fantasy auto battler tournament for 128 to 1024 contenders, against bots or friends via a 4-digit lobby code or a queue. Pick units, branch them into classes, traits and masteries, collect items, banners and item sets in 8 rarities, choose neutral monster difficulty, beat bosses, climb leagues into the championship.'
meta = '<meta name="description" content="%s">' % desc if site else '<meta name="claude:search" content="%s">' % desc
h = h.replace('<title>Squad Chess</title>', '<title>Squad Chess</title>\n' + meta)
room = (js('vendor/peerjs.min.js') + js('public/peer-room.js') if site else '') + js('public/room-conn.js')
h = h.replace('<script src="/shared/data.js"></script>', '<script>window.AB_OFFLINE=true;</script>' + js('shared/data.js'))
h = h.replace('<script src="/shared/engine.js"></script>', js('shared/engine.js') + room)
h = re.sub(r'<script src="(js/[^"]+)"></script>', lambda m: js('public/' + m.group(1)), h)
body = h.split('<body')[1]
assert '<script src=' not in body, 'external script left'
assert '<link rel="stylesheet"' not in h
if site:
    out = args[0] if args else R + '_site'
    os.makedirs(out + '/assets', exist_ok=True)
    open(out + '/index.html', 'w').write(h)
    for f in os.listdir(R + 'public/assets'): shutil.copy(R + 'public/assets/' + f, out + '/assets/' + f)
    open(out + '/.nojekyll', 'w').write('')
else:
    open(args[0] if args else R + 'web/index.html', 'w').write(h)
print(len(h))
