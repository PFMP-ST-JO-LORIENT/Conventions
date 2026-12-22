# Fabrique la version en ligne (gratuit/index.html) à partir de l'application (../index.html).
import pathlib, datetime, html
ici = pathlib.Path(__file__).parent
s = (ici.parent / 'index.html').read_text(encoding='utf-8')
nf = ici / 'nouveautes.txt'
note = nf.read_text(encoding='utf-8').strip().splitlines()[0].strip() if nf.exists() and nf.read_text(encoding='utf-8').strip() else ''
ver = datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
ajout = (f'<meta name="pfmp-version" content="{ver}">\n<meta name="pfmp-note" content="{html.escape(note, quote=True)}">\n'
         '<meta name="robots" content="noindex,nofollow">\n'
         '<link rel="manifest" href="manifest.webmanifest">\n<meta name="theme-color" content="#0a2f6e">\n'
         '<link rel="apple-touch-icon" href="icon-180.png">\n<meta name="apple-mobile-web-app-capable" content="yes">\n'
         '<meta name="mobile-web-app-capable" content="yes">\n<meta name="apple-mobile-web-app-title" content="PFMP">\n'
         '<script src="config.js"></script>\n<script src="supabase.js"></script>\n<script src="hebergement.js"></script>\n')
i = s.index('</head>')  # premier </head> : celui de la page (les suivants sont dans des modèles)
s = s[:i] + ajout + s[i:]
(ici / 'index.html').write_text(s, encoding='utf-8')
print('gratuit/index.html prêt', len(s), 'octets · version', ver, '·', note or '(sans note)')
