"""What stands on the Black Run, in the same clay as the plushies: pines, rocks, a snowman, logs, ramps, lamps, gates, the lodge and the sleds.

One unit is about the width of a sled. Downhill is towards the viewer, which is -Y. Every maker returns
(tilt of the camera in degrees, left, right, bottom, top, pixels per unit, tall groups to hide or None).
"""
import math
import random

import bpy
from kit import Shape, Toy, ball, bow, clay, material, rgb, tube
from mathutils import Vector

SNOW, PALE = '#f4f8ff', '#dfe9fb'
WOOD, DARK, CREAM = '#8d5a3a', '#4a2f28', '#e9c08f'
BRASS, CLARET, IVORY, INK = '#d9a94a', '#8e2438', '#f7ecd4', '#26324a'
SEATS = ['#e9ae3f', '#ec7f95', '#6db9ee', '#86cf74', '#b99bf5', '#f08a4b', '#52cdbd', '#efe6d0']


def glow(color, power):
    def build(nodes, links):
        e = nodes.new('ShaderNodeEmission')
        e.inputs[0].default_value = (*rgb(color), 1)
        e.inputs[1].default_value = power
        return e
    return material(f'glow-{color}-{power}', build)


def own(ob, color, group='all', paint=None):
    ob.data.materials.clear()
    ob.data.materials.append(paint or clay(color, True))
    ob['group'] = group
    return ob


def smooth(ob, bevel=.04, steps=3):
    if bevel:
        soft = ob.modifiers.new('bevel', 'BEVEL')
        soft.width, soft.segments = bevel, steps
    for face in ob.data.polygons:
        face.use_smooth = True
    ob.modifiers.new('even', 'WEIGHTED_NORMAL').keep_sharp = True


def box(center, size, color, bevel=.04, turn=(0, 0, 0), group='all', paint=None):
    bpy.ops.mesh.primitive_cube_add(size=1, location=center, rotation=turn)
    ob = bpy.context.object
    ob.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    smooth(ob, bevel)
    return own(ob, color, group, paint)


def rod(a, b, r, color, group='all', bevel=.02, paint=None):
    a, b = Vector(a), Vector(b)
    bpy.ops.mesh.primitive_cylinder_add(vertices=40, radius=r, depth=(b - a).length, location=(a + b) / 2)
    ob = bpy.context.object
    ob.rotation_euler = (b - a).to_track_quat('Z', 'Y').to_euler()
    smooth(ob, bevel)
    return own(ob, color, group, paint)


def globe(center, r, color, group='all', paint=None):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=40, ring_count=24, radius=1, location=center)
    ob = bpy.context.object
    ob.scale = (r, r, r) if isinstance(r, (int, float)) else r
    smooth(ob, 0)
    return own(ob, color, group, paint)


def prism(points, y, deep, color, bevel=.06, group='all'):
    """A flat outline in x and z, pulled out along y."""
    n = len(points)
    verts = [(x, y - deep / 2, z) for x, z in points] + [(x, y + deep / 2, z) for x, z in points]
    faces = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n)]
    mesh = bpy.data.meshes.new('prism')
    mesh.from_pydata(verts, [], faces)
    mesh.validate()
    ob = bpy.data.objects.new('prism', mesh)
    bpy.context.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    smooth(ob, bevel)
    return own(ob, color, group)


def around(n, r, z, radii, start=0, rng=None, wild=0):
    out = []
    for i in range(n):
        a = start + i / n * 2 * math.pi
        k = 1 + (rng.uniform(-wild, wild) if rng else 0)
        out += ball((math.cos(a) * r * k, math.sin(a) * r * k, z + (rng.uniform(-wild, wild) * .3 if rng else 0)), [v * k for v in radii])
    return out


# ---- what is in the way ----

def pine(seed, tall, wide, snowy):
    rng = random.Random(seed)
    toy = Toy()
    greens = ('#2c6b57', '#317761', '#38856b', '#40937a')
    toy.part('all', tube([(0, 0, 0), (0, 0, .8)], [.24, .2], n=8), DARK, voxel=.03, smooth=4)
    tiers = 4
    for i in range(tiers):
        k = i / (tiers - 1)
        r = wide * (1 - .66 * k)
        z = .62 + (tall - 1.55) * k ** .95
        high = (tall - .3) / tiers * 1.12
        turn = rng.uniform(0, 2)
        lobes = 9 - i
        skirt = around(lobes, r * .68, z, (r * .36, r * .36, high * .26), turn, rng, .07)
        core = tube([(0, 0, z + r * .36), (0, 0, z + high)], [r * .5, r * .2 if i < tiers - 1 else .05], n=12) + ball((0, 0, z + .02), (r * .72, r * .72, high * .3))
        toy.part('all', skirt + core, greens[i], voxel=.03, smooth=7)
        if rng.random() < snowy or i == tiers - 1:
            cap = around(lobes, r * .56, z + high * .17, (r * .33, r * .33, high * .22), turn, rng, .09)
            cone = tube([(0, 0, z + high * .2), (0, 0, z + high * 1.02)], [r * .7, r * .22 if i < tiers - 1 else .075], n=12)
            toy.part('all', cap + cone, SNOW if i % 2 else PALE, voxel=.03, smooth=8)
    toy.part('all', around(7, .34, .02, (.3, .3, .12), 0, rng, .15) + ball((0, 0, .02), (.42, .42, .14)), SNOW, voxel=.03, smooth=10)
    toy.build()
    return 17, -wide - .25, wide + .25, -.5, tall + .1, 105, None


def rock(seed):
    rng = random.Random(seed)
    toy = Toy()
    lumps = ball((0, 0, .3), (.86, .62, .5)) + ball((-.42, -.1, .5), (.5, .46, .46)) + ball((.4, .05, .42), (.54, .48, .42)) + ball((.05, .1, .86), (.44, .4, .4))
    lumps = [((c[0] + rng.uniform(-.26, .26), c[1], c[2] + rng.uniform(-.1, .2)), [v * rng.uniform(.86, 1.12) for v in r], t) for c, r, t in lumps]
    toy.part('all', lumps, '#566382', voxel=.045, smooth=3)
    toy.part('all', [((c[0] * .94, c[1] + .04, c[2] + .2), (r[0] * .84, r[1] * .84, r[2] * .74), t) for c, r, t in lumps[1:]], SNOW, voxel=.03, smooth=10)
    toy.part('all', ball((0, -.04, .0), (1.12, .84, .2)) + around(11, .86, .02, (.34, .26, .17), 0, rng, .15), SNOW, voxel=.03, smooth=10)
    toy.build()
    return 24, -1.35, 1.35, -.62, 1.6, 105, None


def snowman():
    toy = Toy()
    low = toy.part('all', ball((0, 0, .55), (.74, .7, .62)), SNOW)
    top = toy.part('all', ball((0, -.02, 1.4), (.5, .48, .48)), SNOW)
    toy.part('all', tube([(.33, -.36, 1.03), (0, -.53, .98), (-.33, -.36, 1.03), (-.42, 0, 1.06), (0, .4, 1.06), (.42, 0, 1.06), (.33, -.36, 1.03)], [.11, .11], n=60), CLARET, voxel=.02, smooth=3)
    toy.part('all', tube([(.2, -.5, .98), (.27, -.68, .62)], [.1, .13], n=14, flat=.5), CLARET, voxel=.02, smooth=3)
    for s in (-1, 1):
        toy.patch('all', top, s * .17, 1.46, .062, .08, '#1c2233')
        toy.line('all', top, [(s * .1, 1.61), (s * .24, 1.6)], '#1c2233', size=.02)
    toy.line('all', top, bow(0, 1.2, .16, .07), '#1c2233', size=.018)
    for z in (.72, .5):
        toy.patch('all', low, 0, z, .06, .06, '#1c2233')
    toy.build()
    bpy.ops.mesh.primitive_cone_add(vertices=32, radius1=.075, radius2=.012, depth=.42, location=(0, -.66, 1.34), rotation=(math.radians(97), 0, math.radians(10)))
    carrot = bpy.context.object
    smooth(carrot, 0)
    own(carrot, '#f08a3c')
    bpy.ops.mesh.primitive_torus_add(major_radius=.13, minor_radius=.02, location=(-.17, -.5, 1.46), rotation=(math.radians(86), 0, math.radians(-16)))
    smooth(bpy.context.object, 0)
    own(bpy.context.object, BRASS)
    rod((0, .02, 1.78), (.02, .04, 1.86), .5, INK, bevel=.03)
    rod((0, .02, 1.82), (.03, .06, 2.32), .33, INK, bevel=.04)
    rod((0, .02, 1.87), (.004, .024, 1.97), .345, CLARET, bevel=.01)
    for s in (-1, 1):
        rod((s * .6, -.1, .85), (s * 1.08, -.22, 1.22), .04, DARK)
        rod((s * .95, -.19, 1.12), (s * 1.12, -.2, 1.05), .03, DARK)
    return 17, -1.2, 1.2, -.3, 2.5, 105, None


def log():
    half = 6.2
    rng = random.Random(4)
    rod((-half, 0, .4), (half, 0, .4), .43, WOOD, bevel=.05)
    for s in (-1, 1):
        for r, color, out in ((.34, CREAM, .012), (.24, '#c98f5d', .02), (.17, CREAM, .028), (.07, '#c98f5d', .036)):
            rod((s * half, 0, .4), (s * (half + out), 0, .4), r, color, bevel=.004)
    for i in range(26):
        a, x = rng.uniform(math.pi * .9, math.pi * 1.75), rng.uniform(-half + .5, half - .9)
        long = rng.uniform(.4, 1.3)
        y, z = math.cos(a) * .432, .4 + math.sin(a) * .432
        rod((x, y * .985, z * 1), (min(half - .1, x + long), y * .985, z), .018, '#6d4229', bevel=.008)
    toy = Toy()
    x = -half + .5
    while x < half - 1:
        long = rng.uniform(1.2, 2.6)
        toy.part('all', tube([(x, .02, .78), (min(x + long, half - .35), .02, .78)], [.24, .3, .2], n=24, flat=1.15), SNOW, voxel=.04, smooth=9)
        x += long + rng.uniform(.35, .8)
    toy.part('all', tube([(-half - .2, .1, 0), (half + .2, .1, 0)], [.24, .24], n=70), SNOW, voxel=.05, smooth=9)
    toy.build()
    for x in (-2.1, 3.3):
        rod((x, -.2, .55), (x + .16, -.62, .86), .09, WOOD)
        rod((x + .155, -.61, .853), (x + .162, -.628, .866), .07, CREAM, bevel=.004)
    return 27, -half - .45, half + .45, -.4, 1.35, 80, None


def ramp():
    """A kicker: it rises towards the viewer, who sees its front and some of its top."""
    half, long, high = 1.72, 2.5, .78
    verts = [(-half, long / 2, -.02), (half, long / 2, -.02), (half, -long / 2, -.02), (-half, -long / 2, -.02), (half, -long / 2, high), (-half, -long / 2, high)]
    mesh = bpy.data.meshes.new('wedge')
    mesh.from_pydata(verts, [], [(0, 1, 2, 3), (3, 2, 4, 5), (0, 5, 4, 1), (1, 4, 2), (0, 3, 5)])
    ob = bpy.data.objects.new('wedge', mesh)
    bpy.context.collection.objects.link(ob)
    smooth(ob, .05)
    own(ob, SNOW)
    lift = Vector((0, high / math.hypot(long, high), 0))
    slope = math.atan2(high, long)
    for x in (-1.18, 0, 1.18):
        box((x, 0, high / 2 + .012), (.34, long * 1.0, .03), CLARET if x else '#c23a50', bevel=.01, turn=(-slope, 0, 0))
    box((0, -long / 2 - .03, high / 2 - .02), (half * 2 + .06, .1, high), CLARET, bevel=.03)
    for x in (-1.1, 0, 1.1):
        for z in (.2, .46):
            for s in (-1, 1):
                box((x + s * .15, -long / 2 - .1, z), (.36, .05, .1), IVORY, bevel=.015, turn=(0, s * math.radians(34), 0))
    rod((-half - .05, -long / 2 - .03, high), (half + .05, -long / 2 - .03, high), .07, BRASS)
    toy = Toy()
    for s in (-1, 1):
        toy.part('all', tube([(s * (half + .05), long / 2, .0), (s * (half + .08), -long / 2, .12)], [.16, .2], n=20), SNOW, voxel=.04, smooth=9)
    toy.build()
    return 30, -2.2, 2.2, -1.1, 1.7, 100, None


# ---- beside the piste ----

def lamp():
    rod((0, 0, 0), (0, 0, 3.1), .07, '#1d3a33')
    for z, r in ((.1, .2), (.3, .13), (2.95, .12)):
        rod((0, 0, z - .08), (0, 0, z + .08), r, '#1d3a33', bevel=.03)
    globe((0, 0, 3.42), .38, '#ffdf9a', paint=glow('#ffd486', 2.4))
    rod((0, 0, 3.02), (0, 0, 3.12), .24, BRASS, bevel=.03)
    toy = Toy()
    toy.part('all', ball((0, 0, 3.79), (.3, .3, .13)), SNOW)
    toy.part('all', ball((0, 0, .02), (.4, .4, .14)), SNOW)
    toy.build()
    return 17, -.6, .6, -.25, 4.05, 105, None


def pole():
    rod((0, 0, 0), (0, 0, 1.25), .06, '#f07c3a')
    rod((0, 0, .95), (0, 0, 1.3), .066, '#1c2233')
    globe((0, 0, 1.32), .085, '#1c2233')
    globe((0, 0, .0), (.2, .2, .08), SNOW)
    return 17, -.3, .3, -.15, 1.5, 105, None


def gate(finish):
    half, high = 9.6, 4.3
    for s in (-1, 1):
        rod((s * half, 0, 0), (s * half, 0, high), .2, WOOD, bevel=.05)
        rod((s * half, 0, high - .05), (s * half, 0, high + .16), .28, BRASS, bevel=.05)
        globe((s * half, 0, high + .52), .34, '#ffdf9a', paint=glow('#ffd486', 2.2))
        rod((s * half, 0, 1.9), (s * (half + .85), .3, 0), .1, WOOD)
        globe((s * half, 0, 0), (.62, .55, .24), SNOW)
    rod((-half, 0, high - .5), (half, 0, high - .5), .09, BRASS)
    if finish:
        across, size = 24, .74
        for row in range(2):
            for i in range(across):
                box((-across * size / 2 + (i + .5) * size, 0, high - .62 - (row + .5) * size), (size, .07, size), INK if (i + row) % 2 else IVORY, bevel=.006)
        rod((-half, 0, high - .62 - size * 2), (half, 0, high - .62 - size * 2), .05, BRASS)
    else:
        wide, z = 7.4, high - 1.28
        box((0, 0, z), (wide, .16, 1.24), '#1f5243', bevel=.08)
        box((0, -.05, z), (wide - .22, .14, 1.02), '#2a6a57', bevel=.06)
        for s in (-1, 1):
            rod((s * wide / 3, 0, high - .5), (s * wide / 3, 0, z + .6), .03, BRASS)
        box((0, -.16, z), (.62, .1, .62), '#10151f', bevel=.03, turn=(0, math.radians(45), 0))
        for s in (-1, 1):
            box((s * 1.6, -.16, z), (.42, .1, .42), BRASS, bevel=.03, turn=(0, math.radians(45), 0))
            box((s * 2.7, -.16, z), (.28, .1, .28), BRASS, bevel=.03, turn=(0, math.radians(45), 0))
        for i in range(17):
            x = -half + (i + .5) * half * 2 / 17
            if abs(x) > wide / 2 + .2:
                drop = .28 + .22 * abs(math.sin(i * 1.7))
                globe((x, 0, high - .62 - drop), .1, '#ffdf9a', paint=glow('#ffd486', 2.6))
                rod((x, 0, high - .5), (x, 0, high - .56 - drop), .014, INK, bevel=0)
    toy = Toy()
    rng = random.Random(9)
    x = -half + .7
    while x < half - 1.2:
        long = rng.uniform(1.4, 3)
        toy.part('all', tube([(x, 0, high - .37), (min(half - .5, x + long), 0, high - .37)], [.09, .15, .09], n=26), SNOW, voxel=.03, smooth=8)
        x += long + rng.uniform(.5, 1.2)
    toy.build()
    return 17, -half - 1.1, half + 1.1, -.4, high + 1.05, 66, None


def lodge():
    toy = Toy()
    wide, deep, wall, top = 4.4, 4.6, 3.1, 6.1
    timber, trim = '#8a5236', '#5b3428'
    prism([(-wide, 0), (wide, 0), (wide, wall), (0, top - .4), (-wide, wall)], 0, deep, timber, bevel=.05)
    front = -deep / 2
    for z in (.55, 1.1, 1.65, 2.2, 2.75, 3.3, 3.85, 4.4):
        reach = wide if z <= wall else wide * (top - .4 - z) / (top - .4 - wall)
        rod((-reach + .04, front, z), (reach - .04, front, z), .055, trim, bevel=.01)
    for s in (-1, 1):
        rod((s * wide, front, 0), (s * wide, front, wall), .17, trim, bevel=.03)
        run = Vector((-s * (wide + .9), 0, top + .1 - (wall - .55)))
        middle = Vector((s * (wide + .9) / 2, -.1, (top + .1 + wall - .55) / 2))
        turn = (0, math.atan2(run.z, abs(run.x)) * s, 0)
        box(middle, (run.length + .2, deep + 1.5, .2), trim, bevel=.05, turn=turn)
        box(middle + Vector((s * .1, 0, .27)), (run.length + .3, deep + 1.62, .42), SNOW, bevel=.2, turn=turn)
    globe((0, -.1, top + .3), (.5, (deep + 1.5) / 2, .3), SNOW)
    warm = glow('#ffc766', 1.5)
    def window(x, z, w, h):
        box((x, front - .06, z), (w + .3, .14, h + .3), trim, bevel=.03)
        box((x, front - .13, z), (w, .06, h), '#ffffff', bevel=.01, paint=warm)
        box((x, front - .17, z), (.07, .05, h), trim, bevel=.01)
        box((x, front - .17, z), (w, .05, .07), trim, bevel=.01)
        globe((x, front - .2, z - h / 2 - .1), (w / 2 + .22, .16, .11), SNOW)
    for x in (-2.75, 2.75):
        window(x, 1.55, 1.35, 1.25)
    window(0, 4.05, 1.3, 1.0)
    box((0, front - .06, 1.12), (1.7, .16, 2.4), trim, bevel=.04)
    box((0, front - .13, 1.08), (1.35, .12, 2.1), CLARET, bevel=.04)
    globe((.42, front - .24, 1.05), .08, BRASS)
    bpy.ops.mesh.primitive_torus_add(major_radius=.3, minor_radius=.1, location=(0, front - .26, 1.6), rotation=(math.radians(90), 0, 0))
    smooth(bpy.context.object, 0)
    own(bpy.context.object, '#2f7a5f')
    for i in range(23):
        x = (i - 11) / 11 * (wide - .1)
        z = top - .52 - abs(x) / (wide + .9) * (top + .1 - wall + .55) - .16
        globe((x, front - .88, z), .085, '#ffd486', paint=glow(('#ffd486', '#ff8f7a', '#8fd6ff')[i % 3], 2.6))
    box((2.3, .6, 5.5), (.95, .95, 2.4), '#8d6a66', bevel=.06)
    box((2.3, .6, 6.75), (1.2, 1.2, .24), '#6d4f4d', bevel=.05)
    globe((2.3, .6, 6.95), (.62, .62, .2), SNOW)
    toy.part('all', tube([(-wide - .4, front - .15, 0), (-1.3, front - .25, 0)], [.5, .4], n=24), SNOW, voxel=.06, smooth=9)
    toy.part('all', tube([(1.3, front - .25, 0), (wide + .4, front - .15, 0)], [.4, .5], n=24), SNOW, voxel=.06, smooth=9)
    toy.build()
    for s in (-1, 1):
        rod((s * 1.35, front - .55, 0), (s * 1.35, front - .55, 1.5), .06, '#1d3a33')
        globe((s * 1.35, front - .55, 1.7), .22, '#ffdf9a', paint=glow('#ffd486', 2.4))
    return 15, -wide - 1.5, wide + 1.5, -1.3, 7.4, 80, None


def sled(seat):
    """Seen from the front. Its bow is a picture of its own, because it goes in front of the feet."""
    color = SEATS[seat]
    for s in (-1, 1):
        rail = [(s * .62, 1.0, .09), (s * .62, -.7, .09), (s * .62, -1.05, .14), (s * .62, -1.24, .34), (s * .62, -1.2, .56)]
        curve = bpy.data.curves.new('rail', 'CURVE')
        curve.dimensions, curve.bevel_depth, curve.bevel_resolution = '3D', .06, 8
        line = curve.splines.new('BEZIER')
        line.bezier_points.add(len(rail) - 1)
        for point, at in zip(line.bezier_points, rail):
            point.co, point.handle_left_type, point.handle_right_type = at, 'AUTO', 'AUTO'
        ob = bpy.data.objects.new('rail', curve)
        bpy.context.collection.objects.link(ob)
        curve.materials.append(clay(BRASS, True))
        ob['group'] = 'rail'
        for y in (-.55, .55):
            rod((s * .62, y, .1), (s * .55, y, .36), .05, DARK, group='back')
    for i in range(5):
        x = (i - 2) * .29
        box((x, .05, .4), (.26, 2.0, .09), color if i % 2 == 0 else IVORY, bevel=.03, group='back')
    for i in range(5):
        x = (i - 2) * .29
        for k in range(7):
            a = k / 6 * math.radians(125)
            y, z = -.95 - math.sin(a) * .3, .4 + (1 - math.cos(a)) * .27
            box((x, y, z), (.26, .16, .09), color if i % 2 == 0 else IVORY, bevel=.03, turn=(-a, 0, 0), group='front')
    rod((-.78, -1.12, .88), (.78, -1.12, .88), .06, BRASS, group='front')
    return 15, -1.05, 1.05, -.42, 1.2, 150, ('front', 'rail')


def snowball():
    rng = random.Random(2)
    toy = Toy()
    lumps = ball((0, 0, 1), (.92, .92, .92))
    for _ in range(46):
        a, b = rng.uniform(0, 2 * math.pi), math.acos(rng.uniform(-1, 1))
        lumps += ball((math.sin(b) * math.cos(a) * .84, math.sin(b) * math.sin(a) * .84, 1 + math.cos(b) * .84), [rng.uniform(.14, .26)] * 3)
    toy.part('all', lumps, SNOW, voxel=.03, smooth=5)
    toy.build()
    return 17, -1.15, 1.15, -.15, 2.15, 105, None


MAKERS = {
    'pine-0': lambda: pine(1, 3.5, 1.2, 1), 'pine-1': lambda: pine(5, 3.0, 1.22, .7), 'pine-2': lambda: pine(8, 3.9, 1.16, .85),
    'rock-0': lambda: rock(1), 'rock-1': lambda: rock(7), 'snowman': snowman, 'log': log, 'ramp': ramp, 'lamp': lamp, 'pole': pole,
    'start': lambda: gate(False), 'finish': lambda: gate(True), 'lodge': lodge, 'snowball': snowball,
    **{f'sled-{seat}': (lambda seat=seat: sled(seat)) for seat in range(8)},
}
