"""Pictures of what stands on the Black Run.

node tools/guard.mjs blender -b --factory-startup --python tools/slope/render.py -- <folder> <samples> <name> [name ...]
"""
import json
import math
import sys
import time
from pathlib import Path

import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent / 'plush')]
import kit  # noqa: E402
import props  # noqa: E402

folder, samples, *names = sys.argv[sys.argv.index('--') + 1:]
names = list(props.MAKERS) if names == ['all'] else names


def night():
    """Cool light from the moon on the left, and something warm from the lamps on the right."""
    kit.studio(int(samples))
    scene = bpy.context.scene
    room = scene.world.node_tree.nodes['Background']
    room.inputs[0].default_value, room.inputs[1].default_value = (.62, .74, 1, 1), .62
    for ob in [ob for ob in scene.objects if ob.type == 'LIGHT']:
        bpy.data.objects.remove(ob)
    for turn, power, color, soft in (((38, 0, -42), 2.25, (.93, .96, 1), .2), ((62, 0, 68), 1.1, (1, .76, .48), .3)):
        data = bpy.data.lights.new('sun', 'SUN')
        data.energy, data.color, data.angle = power, color, soft
        ob = bpy.data.objects.new('sun', data)
        ob.rotation_euler = [math.radians(a) for a in turn]
        bpy.context.collection.objects.link(ob)


def frame(tilt, left, right, low, high, dense):
    scene, tilt = bpy.context.scene, math.radians(tilt)
    wide, tall = right - left, (high - low) * math.cos(tilt) + .25 * math.sin(tilt)
    scene.render.resolution_x, scene.render.resolution_y = round(wide * dense), round(tall * dense)
    cam = scene.camera
    cam.data.ortho_scale = max(wide, tall)
    cam.data.clip_end = 200
    middle = Vector(((left + right) / 2, 0, low + tall / 2 / math.cos(tilt)))
    cam.location = middle + Vector((0, -40 * math.cos(tilt), 40 * math.sin(tilt)))
    cam.rotation_euler = (middle - cam.location).to_track_quat('-Z', 'Y').to_euler()
    # Where the point (0, 0, 0) is in the picture, and how many pixels a unit takes.
    foot = tall / 2 + middle.z * math.cos(tilt)
    return {'x': round(-left / wide, 4), 'y': round(foot / tall, 4), 'wide': round(wide, 3), 'tall': round(tall, 3)}


def shoot(file):
    bpy.context.scene.render.filepath = str(Path(folder).resolve() / f'{file}.webp')
    bpy.ops.render.render(write_still=True)


book = Path(folder) / 'sizes.js'
HEAD = 'export default '
sizes = json.loads(book.read_text().removeprefix(HEAD).rstrip(';\n')) if book.exists() else {}
for name in names:
    began = time.time()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    night()
    tilt, left, right, low, high, dense, over = props.MAKERS[name]()
    sizes[name.split('-')[0] if name.startswith('sled') else name] = frame(tilt, left, right, low, high, dense)
    if over:
        things = [ob for ob in bpy.data.objects if 'group' in ob]
        for part, isShown in ((name, lambda ob: ob['group'] not in over), (f'{name}-bow', lambda ob: ob['group'] in over)):
            for ob in things:
                ob.hide_render = not isShown(ob)
            shoot(part)
    else:
        shoot(name)
    print(f'{name}: {time.time() - began:.0f}s')
book.write_text(HEAD + json.dumps(dict(sorted(sizes.items())), indent=1) + ';\n')
