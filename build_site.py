"""Build an allowlisted, dependency-free static site. Never copy the workspace."""
import re
from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile, ZIP_DEFLATED
from report import ROOT, write_traces

WEB = '''brand.svg endgame.svg main.css home.css home.js shared.js chess-board.js
xiangqi.html xiangqi-play.html xiangqi.js replay.css replay.js trials.js
arena.html arena.css model-api.js completion.js arena.js engine-worker.js'''.split()
FILES = ['index.html','engine/session.js',*('site/'+name for name in WEB),
         *('tasks/xiangqi/environment/'+name for name in
           ['world.js','vendor/chess.js','vendor/ai.js','vendor/LICENSE','vendor/README.md'])]


def main():
    write_traces(ROOT/'results')
    # Give all scripts, styles and arena links the same revision on each build.
    assets = {path: (ROOT/path).read_bytes() for path in FILES}
    version = sha256(b'\0'.join(assets.values())).hexdigest()[:12].encode()
    with TemporaryDirectory(dir=ROOT) as tmp:
        target = Path(tmp)/'public'
        for path in FILES:
            data = assets[path]
            if path.endswith('.html'):
                data = re.sub(rb'((?:src|href)="[^"?]+\.(?:css|js))"', rb'\1?v='+version+b'"', data)
                data = re.sub(rb'(href="(?:site/)?arena\.html)(\?[^"]*)?"',
                    lambda m: m[1]+(m[2]+b'&amp;' if m[2] else b'?')+b'v='+version+b'"', data)
            if re.search(rb'sk-[A-Za-z0-9_-]{18,}|Bearer [A-Za-z0-9_.-]{16,}',data):
                raise ValueError('Possible credential in '+path)
            out=target/path
            out.parent.mkdir(parents=True,exist_ok=True)
            out.write_bytes(data)
        (target/'.nojekyll').touch()
        with ZipFile(ROOT/'Rehearsal-Bench-pages.zip','w',ZIP_DEFLATED) as package:
            for path in [*FILES,'.nojekyll']:
                package.write(target/path,path)
        public=ROOT/'public'
        if public.exists():
            if not (public/'.nojekyll').is_file() or public.is_symlink():
                raise ValueError('Not a generated public directory')
            public.rename(Path(tmp)/'previous')
        target.rename(public)
    print('Built public/ and Rehearsal-Bench-pages.zip')


if __name__ == '__main__':
    main()
