import base64, io, json, sys
from pathlib import Path
from PIL import Image

SRC = Path(__file__).resolve().parents[1] / 'art'

def enc(path, maxpx=None, colors=None):
    im = Image.open(path)
    im = im.convert('RGBA') if im.mode in ('P', 'LA', 'RGBA') else im.convert('RGB')
    if maxpx and max(im.size) > maxpx:
        s = maxpx / max(im.size)
        im = im.resize((max(1, round(im.width * s)), max(1, round(im.height * s))), Image.LANCZOS)
    buf = io.BytesIO()
    if colors and im.mode == 'RGBA':
        im = im.quantize(colors, method=Image.Quantize.FASTOCTREE)
    im.save(buf, 'PNG', optimize=True)
    return 'data:image/png;base64,' + base64.b64encode(buf.getvalue()).decode(), len(buf.getvalue())

def collect(theme, limits=None, skip=()):
    limits = limits or {}
    out = {}
    total = 0
    for p in sorted((SRC / theme / 'assets').glob('*.png')):
        name = p.stem
        if name in skip:
            continue
        uri, n = enc(p, limits.get(name))
        out[name] = uri
        total += n
    return out, total

if __name__ == '__main__':
    if len(sys.argv) > 1:
        import json
        limits = json.loads(sys.argv[2]) if len(sys.argv) > 2 else {}
        out, total = collect(sys.argv[1], limits)
        print(json.dumps(out))
    else:
        for t in ['mirc']:
            out, total = collect(t)
            print(t, len(out), total)
