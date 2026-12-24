"""Pictures of a plushie in each mood: the whole toy, and its head alone for small icons.

node tools/guard.mjs blender -b --factory-startup --python tools/plush/render.py -- <folder> <moods> <toy> [toy ...]
"""
import importlib
import sys
import time
from pathlib import Path

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
import kit  # noqa: E402

folder, moods, *names = sys.argv[sys.argv.index('--') + 1:]


def shoot(file):
    bpy.context.scene.render.filepath = str(Path(folder).resolve() / file)
    bpy.ops.render.render(write_still=True)


for name in names:
    start, maker = time.time(), importlib.import_module(name)
    for mood in moods.split(','):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        kit.studio(64)
        toy = maker.make(mood)
        _, size = toy.bounds('head')
        toy.build(maker.POSES.get(mood))
        kit.frame(640, 704, (0, 0, 1.02), 2.31)
        shoot(f'{name}-{mood}.webp')
        for ob in bpy.data.objects:
            ob.hide_render = ob.get('group', 'head') != 'head'
        middle, _ = toy.bounds('head')
        kit.frame(288, 288, middle, size * 1.13)
        shoot(f'{name}-{mood}-head.webp')
    print(f'{name}: {time.time() - start:.0f}s')
