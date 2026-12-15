#!/usr/bin/env python3
"""PROTOTYPE for #389: what changed on screen while the see-through screen waited, counted, and each case's pictures
side by side. usage: pictures.py <out folder>"""
import json, subprocess, sys
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw

out = Path(sys.argv[1])
said = {}
for folder in sorted(p for p in out.iterdir() if p.is_dir()):
    shots = {}
    for shot in sorted(folder.glob("*.png")):
        try:
            shots[shot.stem] = Image.open(shot).convert("RGB")
        except Exception as wrong:
            print(shot, wrong)
    before = shots.get("0-before")
    for name in ("2-waiting-a", "2-waiting-b"):
        now = shots.get(name)
        if not before or not now or before.size != now.size:
            continue
        w, h = now.size
        changed = ImageChops.difference(before, now).convert("L").point(lambda v: 255 if v > 4 else 0)
        bar = 160
        below = changed.crop((0, bar, w, h))
        said[f"{folder.name} {name}"] = {
            "status bar px changed": sum(1 for v in changed.crop((0, 0, w, bar)).getdata() if v),
            "below it px changed": sum(1 for v in below.getdata() if v),
            "of": w * (h - bar),
            "where": below.getbbox(),
        }
    if shots:
        wide = 300
        small = [(n, i.resize((wide, i.height * wide // i.width))) for n, i in shots.items()]
        sheet = Image.new("RGB", ((wide + 10) * len(small), max(i.height for _, i in small) + 24), "white")
        for at, (n, i) in enumerate(small):
            sheet.paste(i, (at * (wide + 10), 24))
            ImageDraw.Draw(sheet).text((at * (wide + 10) + 4, 6), n, fill="black")
        sheet.save(out / f"sheet-{folder.name}.png")
    for shot in folder.glob("*.png"):
        if shot.stem in shots:
            i = shots[shot.stem]
            i.resize((540, i.height * 540 // i.width)).save(shot.with_suffix(".webp"), quality=80)
            shot.unlink()
    film = folder / "film.mp4"
    if film.exists() and film.stat().st_size:
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", str(film), "-vf", "fps=5,scale=180:-1,tile=15x10", "-frames:v", "1", str(out / f"frames-{folder.name}.png")])
(out / "changed.json").write_text(json.dumps(said, indent=1))
print(json.dumps(said, indent=1))
