#!/usr/bin/env python3
"""vision-motive.py — Motivsatz fürs Vision Board erzeugen (Higgsfield) und als WebP ablegen.

  python3 scripts/vision-motive.py --roh <ordner>   # erzeugt fehlende Rohbilder, baut WebP + register.json

Gegenstände: gpt_image_2 (3,5 Credits, trifft das Motiv), Landschaften: soul_location (0,12 Credits).
Bremse: höchstens MAX_NEU neue Aufträge je Lauf. Rohbilder bleiben im --roh-Ordner (nie im Repo).
"""
import argparse, concurrent.futures as cf, datetime, json, re, subprocess, sys, urllib.request
from pathlib import Path
from PIL import Image

WURZEL = Path(__file__).resolve().parent.parent / 'vision-board'
MAX_NEU = 40
MAX_BYTES = 120_000
NAH = ('Close-up photograph, the subject large and centered, filling most of the frame. Early morning before sunrise, '
       'soft warm first light from a window on the side, deep forest-green shadows, honest and calm, natural film look. '
       'No people, no text, no letters, no numbers, no logos, no brands')
WEIT = ('Photograph, quiet early morning before sunrise in the Bavarian Alps, deep forest-green shadows, first warm golden '
        'light, calm and honest, natural film look. No people, no text, no logos, no brands')

# (name, bereich, art nah|weit, motiv, alt_de, alt_en)
MOTIVE = [
    ('disziplin-schuhe', 'disziplin', 'nah', 'A pair of running shoes on a wooden floor by the door, laces loose, ready to go', 'Laufschuhe an der Tür', 'Running shoes by the door'),
    ('disziplin-wecker', 'disziplin', 'nah', 'An old analog alarm clock on a wooden nightstand, hands at ten to five, plain face without numbers', 'Wecker kurz vor fünf', 'Alarm clock just before five'),
    ('disziplin-klimmzug', 'disziplin', 'nah', 'A black steel pull-up bar clearly visible across a wooden doorway, seen from below, a towel hanging over one end', 'Klimmzugstange im Türrahmen', 'Pull-up bar in a doorway'),
    ('disziplin-kettlebell', 'disziplin', 'nah', 'A cast iron kettlebell on a worn wooden floor', 'Kettlebell auf dem Holzboden', 'Kettlebell on a wooden floor'),
    ('disziplin-seil', 'disziplin', 'nah', 'A coiled jump rope on a wooden floor', 'Springseil auf dem Boden', 'Jump rope on the floor'),
    ('disziplin-stoppuhr', 'disziplin', 'nah', 'A simple stopwatch on a wooden bench', 'Stoppuhr auf der Bank', 'Stopwatch on a bench'),
    ('disziplin-jacke', 'disziplin', 'nah', 'A folded training jacket and a glass of cold water on a wooden chair', 'Trainingsjacke und Wasserglas', 'Training jacket and a glass of water'),
    ('disziplin-pfad', 'disziplin', 'weit', 'A narrow forest trail with frost on the ground, first light between the trees', 'Waldweg mit Raureif', 'Forest trail with frost'),
    ('glaube-bibel', 'glaube', 'nah', 'An open old Bible on a wooden table next to a cup of black coffee', 'Offene Bibel und Kaffee', 'Open Bible and coffee'),
    ('glaube-kerze', 'glaube', 'nah', 'A single candle burning on a frosted windowsill', 'Kerze am gefrorenen Fenster', 'Candle at a frosted window'),
    ('glaube-gipfelkreuz', 'glaube', 'weit', 'A simple wooden summit cross on a mountain top at sunrise, sea of clouds below', 'Gipfelkreuz bei Sonnenaufgang', 'Summit cross at sunrise'),
    ('glaube-kapelle', 'glaube', 'weit', 'A small alpine chapel in snow at dawn, warm light in the window', 'Kapelle im Schnee', 'Chapel in the snow'),
    ('glaube-tagebuch', 'glaube', 'nah', 'A worn leather journal closed with a pencil on top, next to a cup of tea', 'Tagebuch und Tee', 'Journal and tea'),
    ('glaube-bank', 'glaube', 'nah', 'An open book lying on a weathered wooden bench outdoors, golden sunrise light on the pages, mountains soft in the background', 'Bank mit offenem Buch', 'Bench with an open book'),
    ('glaube-laterne', 'glaube', 'nah', 'A lantern glowing on a snowy path', 'Laterne im Schnee', 'Lantern in the snow'),
    ('glaube-fenster', 'glaube', 'nah', 'Morning light falling through a tall church window onto empty wooden pews', 'Licht auf Kirchenbänken', 'Light on church pews'),
    ('koerper-haferflocken', 'koerper', 'nah', 'A bowl of oats with berries and nuts on a wooden table', 'Haferflocken mit Beeren', 'Oats with berries'),
    ('koerper-linsen', 'koerper', 'nah', 'A cast iron pot of lentil stew on a wooden table', 'Linseneintopf im Topf', 'Lentil stew in a pot'),
    ('koerper-wasser', 'koerper', 'nah', 'A glass of water with a slice of lemon on a windowsill', 'Wasser mit Zitrone', 'Water with lemon'),
    ('koerper-hanteln', 'koerper', 'nah', 'A pair of dumbbells next to a rolled exercise mat on a wooden floor', 'Hanteln und Matte', 'Dumbbells and a mat'),
    ('koerper-gemuese', 'koerper', 'nah', 'Fresh vegetables and greens on a wooden cutting board', 'Gemüse auf dem Brett', 'Vegetables on a board'),
    ('koerper-teller', 'koerper', 'nah', 'A plate of roasted vegetables and chickpeas', 'Teller mit Ofengemüse', 'Plate of roasted vegetables'),
    ('koerper-laufweg', 'koerper', 'weit', 'A gravel running path through a meadow towards the mountains at sunrise', 'Laufweg zu den Bergen', 'Running path to the mountains'),
    ('koerper-bach', 'koerper', 'weit', 'A clear cold mountain stream over stones in a forest', 'Klarer Bergbach', 'Clear mountain stream'),
    ('bauen-werkbank', 'bauen', 'nah', 'Hand tools and a sketch notebook with a pencil on a wooden workbench', 'Werkzeug und Skizzenbuch', 'Tools and a sketchbook'),
    ('bauen-laptop', 'bauen', 'nah', 'A closed laptop and a cup of coffee on a wooden desk', 'Laptop und Kaffee', 'Laptop and coffee'),
    ('bauen-buecher', 'bauen', 'nah', 'A stack of books with plain spines next to a desk lamp', 'Bücherstapel und Lampe', 'Books and a lamp'),
    ('bauen-regal', 'bauen', 'nah', 'A half-built wooden shelf with clamps and a saw', 'Halb gebautes Regal', 'Half-built shelf'),
    ('bauen-setzling', 'bauen', 'nah', 'A small green seedling in a clay pot on a windowsill', 'Setzling im Topf', 'Seedling in a pot'),
    ('bauen-plaene', 'bauen', 'nah', 'Rolled-up paper plans and a wooden ruler on a table', 'Pläne und Lineal', 'Plans and a ruler'),
    ('bauen-kamera', 'bauen', 'nah', 'A camera on a small tripod in a quiet room', 'Kamera auf dem Stativ', 'Camera on a tripod'),
    ('bauen-ziegel', 'bauen', 'nah', 'A neat stack of bricks with a trowel', 'Ziegel und Kelle', 'Bricks and a trowel'),
    ('eigenes-see', 'eigenes', 'weit', 'A mountain lake at dawn, mist on the water, dark green forest, peaks catching first light', 'Bergsee im Morgennebel', 'Mountain lake in morning mist'),
    ('eigenes-wolkenmeer', 'eigenes', 'weit', 'View from a summit at sunrise over a sea of clouds', 'Wolkenmeer vom Gipfel', 'Sea of clouds from a summit'),
    ('eigenes-huette', 'eigenes', 'weit', 'A wooden cabin in a snowy forest with warm light in the window', 'Hütte mit Licht im Fenster', 'Cabin with a lit window'),
    ('eigenes-strasse', 'eigenes', 'weit', 'An empty country road through meadows towards the mountains', 'Landstraße zu den Bergen', 'Country road to the mountains'),
    ('eigenes-winterwald', 'eigenes', 'weit', 'A winter forest with fresh snow and the first sun between the trunks', 'Winterwald mit erster Sonne', 'Winter forest with first sun'),
    ('eigenes-bank', 'eigenes', 'weit', 'A wooden bench overlooking a wide valley', 'Bank über dem Tal', 'Bench above the valley'),
    ('eigenes-rucksack', 'eigenes', 'weit', 'A hiking backpack resting on a summit rock', 'Rucksack am Gipfel', 'Backpack on a summit'),
    ('eigenes-sterne', 'eigenes', 'weit', 'A starry sky over dark mountains just before dawn', 'Sternenhimmel über den Bergen', 'Stars over the mountains'),
]


def prompt(art, motiv):
    return f'{motiv}. {NAH if art == "nah" else WEIT}'


def modell(art):
    return 'gpt_image_2' if art == 'nah' else 'soul_location'


def erzeugen(roh, eintrag):
    name, _, art, motiv, *_ = eintrag
    ziel = roh / f'{name}.png'
    if ziel.exists():
        return name, 'da'
    args = ['higgsfield', 'generate', 'create', modell(art), '--prompt', prompt(art, motiv), '--aspect_ratio', '3:4', '--wait', '--json']
    if art == 'nah':
        args += ['--resolution', '1k']
    aus = subprocess.run(args, capture_output=True, text=True, timeout=900)
    urls = [u for u in re.findall(r'https://d8j0ntlcm91z4[^"\s]+\.(?:png|jpe?g|webp)', aus.stdout) if '_min' not in u]
    if aus.returncode or not urls:
        return name, f'fehler rc={aus.returncode} {aus.stderr[-200:]}'
    urllib.request.urlretrieve(urls[0], ziel)
    return name, 'neu'


def webp(quelle, ziel):
    im = Image.open(quelle).convert('RGB')
    w, h = im.size
    zh = int(w * 4 / 3)
    if zh > h:
        zw = int(h * 3 / 4); im = im.crop(((w - zw) // 2, 0, (w - zw) // 2 + zw, h))
    else:
        im = im.crop((0, (h - zh) // 2, w, (h - zh) // 2 + zh))
    im = im.resize((900, 1200), Image.LANCZOS)
    for q in (80, 72, 64, 56, 48):
        im.save(ziel, 'WEBP', quality=q, method=6)
        if ziel.stat().st_size < MAX_BYTES:
            return
    raise SystemExit(f'{ziel.name}: auch bei Qualität 48 über {MAX_BYTES} B')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--roh', required=True, type=Path)
    a = ap.parse_args()
    a.roh.mkdir(parents=True, exist_ok=True)
    fehlen = [m for m in MOTIVE if not (a.roh / f'{m[0]}.png').exists()]
    if len(fehlen) > MAX_NEU:
        raise SystemExit(f'{len(fehlen)} neue Aufträge > Bremse {MAX_NEU}')
    with cf.ThreadPoolExecutor(4) as pool:
        for name, stand in pool.map(lambda m: erzeugen(a.roh, m), MOTIVE):
            print(name, stand)
    rot = [m[0] for m in MOTIVE if not (a.roh / f'{m[0]}.png').exists()]
    if rot:
        raise SystemExit(f'fehlen noch: {rot}')
    (WURZEL / 'motive').mkdir(exist_ok=True)
    heute = datetime.date.today().isoformat()
    reg_datei = WURZEL / 'motive' / 'register.json'
    alt = {m['datei']: m for m in json.loads(reg_datei.read_text())} if reg_datei.exists() else {}
    register = []
    for name, bereich, art, motiv, alt_de, alt_en in MOTIVE:
        webp(a.roh / f'{name}.png', WURZEL / 'motive' / f'{name}.webp')
        register.append({'datei': f'motive/{name}.webp', 'bereich': bereich, 'alt_de': alt_de, 'alt_en': alt_en,
                         'prompt': prompt(art, motiv), 'modell': modell(art),
                         # Datum der Erzeugung: bleibt, solange Prompt und Modell gleich sind (sonst ist es ein neues Bild)
                         'datum': (alt.get(f'motive/{name}.webp', {}).get('datum') if alt.get(f'motive/{name}.webp', {}).get('prompt') == prompt(art, motiv)
                                   and alt.get(f'motive/{name}.webp', {}).get('modell') == modell(art) else None) or heute})
    (WURZEL / 'motive' / 'register.json').write_text(json.dumps(register, ensure_ascii=False, indent=1) + '\n')
    print(f'{len(register)} Motive, register.json geschrieben')


if __name__ == '__main__':
    sys.exit(main())
