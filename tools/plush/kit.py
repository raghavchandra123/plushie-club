"""Builds simple cartoon plushies in Blender: smooth rounded shapes, flat colours, big clear faces.

A toy faces -Y and sits on z = 0, about 2 units tall. Every piece belongs to a group (head, arm-l ...)
so a pose can tilt or lift that group with its face still attached.
"""
import math

import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector
from mathutils.bvhtree import BVHTree


def rgb(code):
    c = np.array([int(code[i:i + 2], 16) / 255 for i in (1, 3, 5)])
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)


def ball(center, radii, turn=(0, 0, 0)):
    return [(center, radii, turn)]


def curve(points, n):
    """A smooth curve through some points."""
    p = np.array(points, float)
    t = np.linspace(0, len(p) - 1, n)
    i = np.minimum(t.astype(int), len(p) - 2)
    f = (t - i)[:, None]
    q = np.concatenate([[2 * p[0] - p[1]], p, [2 * p[-1] - p[-2]]])
    a, b, c, d = q[i], q[i + 1], q[i + 2], q[i + 3]
    return .5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f ** 2 + (3 * b - a - 3 * c + d) * f ** 3)


def tube(points, radii, n=26, flat=1):
    size = np.interp(np.linspace(0, len(radii) - 1, n), range(len(radii)), radii)
    return [(tuple(x), (s, s * flat, s), (0, 0, 0)) for x, s in zip(curve(points, n), size)]


def flip(prims):
    return [((-c[0], c[1], c[2]), r, (t[0], -t[1], -t[2])) for c, r, t in prims]


def bow(x, z, w, deep):
    """Points along a round arc: a smile when deep is above zero, a hill when it is below."""
    return [(x + w * u, z - deep * math.cos(u * math.pi / 2)) for u in np.linspace(-1, 1, 7)]


SIDES = (('l', 1, lambda prims: prims), ('r', -1, flip))


class Shape:
    """A closed smooth shape made by melting balls together."""

    def __init__(self, prims, voxel=.02, smooth=12):
        verts, faces, n = [], [], 0
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=4, radius=1)
        ico = bpy.context.object
        v0 = np.array([v.co for v in ico.data.vertices])
        f0 = np.array([p.vertices for p in ico.data.polygons])
        bpy.data.objects.remove(ico)
        for center, radii, turn in prims:
            m = np.array(Euler(turn).to_matrix())
            verts.append((v0 * radii) @ m.T + center)
            faces.append(f0 + n)
            n += len(v0)
        mesh = bpy.data.meshes.new('raw')
        mesh.from_pydata(np.concatenate(verts).tolist(), [], np.concatenate(faces).tolist())
        ob = bpy.data.objects.new('raw', mesh)
        bpy.context.collection.objects.link(ob)
        melt = ob.modifiers.new('melt', 'REMESH')
        melt.mode, melt.voxel_size = 'VOXEL', voxel
        soft = ob.modifiers.new('soft', 'SMOOTH')
        soft.factor, soft.iterations = .5, smooth
        ob.modifiers.new('tri', 'TRIANGULATE')
        done = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
        self.P = np.zeros(len(done.vertices) * 3)
        done.vertices.foreach_get('co', self.P)
        self.P = self.P.reshape(-1, 3)
        self.T = np.zeros(len(done.polygons) * 3, int)
        done.polygons.foreach_get('vertices', self.T)
        self.T = self.T.reshape(-1, 3)
        bpy.data.objects.remove(ob)
        self.tree = BVHTree.FromPolygons(self.P.tolist(), self.T.tolist())

    def front(self, x, z):
        """The point on the front of the shape at this x and z, and which way it faces."""
        p, n, _, _ = self.tree.ray_cast(Vector((x, -6, z)), Vector((0, 1, 0)))
        if p is None:
            raise ValueError(f'nothing in front at {x:.2f}, {z:.2f}')
        return np.array(p), np.array(n)


class Toy:
    def __init__(self):
        self.parts = []

    def part(self, group, what, color, voxel=.02, smooth=12):
        """A solid piece."""
        shape = what if isinstance(what, Shape) else Shape(what, voxel, smooth)
        self.parts.append((group, shape.P, shape.T, color, True))
        return shape

    def patch(self, group, shape, x, z, w, h, color, turn=0, lift=.006, edge=None):
        """A flat oval laid on the front of a shape. edge(angle) can bend its outline."""
        rings, around = 7, 48
        points = [shape.front(x, z)]
        c, s = math.cos(math.radians(turn)), math.sin(math.radians(turn))
        for r in range(1, rings + 1):
            for a in np.linspace(0, 2 * math.pi, around, endpoint=False):
                k = r / rings * (edge(a) if edge else 1)
                u, v = math.cos(a) * w * k, math.sin(a) * h * k
                points.append(shape.front(x + u * c - v * s, z + u * s + v * c))
        P = np.array([p + n * lift for p, n in points])
        T = [(0, 1 + i, 1 + (i + 1) % around) for i in range(around)]
        for r in range(rings - 1):
            a, b = 1 + r * around, 1 + (r + 1) * around
            for i in range(around):
                j = (i + 1) % around
                T += [(a + i, b + i, b + j), (a + i, b + j, a + j)]
        self.parts.append((group, P, np.array(T), color, False))

    def line(self, group, shape, xz, color, size=.016, lift=.004):
        """A thick drawn line on the front of a shape."""
        P = np.array([p + n * lift for p, n in (shape.front(x, z) for x, z in curve(xz, max(16, len(xz) * 9)))])
        rod = Shape(tube(P, [size, size], n=len(P) * 2), size * .42, 3)
        self.parts.append((group, rod.P, rod.T, color, False))

    # ---- faces ----

    def eyes(self, group, shape, x, z, size, mood):
        dark = '#2b1a1c'
        for s in (-1, 1):
            if mood in ('joy', 'sleepy'):
                deep = size * (-.95 if mood == 'joy' else .75)
                self.line(group, shape, bow(s * x, z + deep * .5, size, deep), dark, size=size * .22)
                continue
            look = (size * .22, size * .3) if mood == 'think' else (0, 0)
            self.patch(group, shape, s * x, z, size * .82, size * 1.08, dark)
            self.patch(group, shape, s * x - size * .24 + look[0], z + size * .38 + look[1] * .4, size * .30, size * .34, '#ffffff', lift=.012)
            self.patch(group, shape, s * x + size * .30 + look[0] * .5, z - size * .42, size * .13, size * .15, '#ffffff', lift=.012)
            if mood == 'oops':
                self.line(group, shape, [(s * (x - size * .7), z + size * 1.9), (s * (x + size * .75), z + size * 1.5)], dark, size=size * .17)
            if mood == 'think' and s > 0:
                self.line(group, shape, [(x - size * .7, z + size * 1.75), (x, z + size * 2.05), (x + size * .7, z + size * 1.8)], dark, size=size * .17)

    def mouth(self, group, shape, z, w, mood, color='#2b1a1c', size=.015, stem=None):
        """A smile. With a stem it is the split mouth of a dog or a koala, hanging from the nose."""
        if stem:
            self.line(group, shape, [(0, stem), (0, z)], color, size)
        if mood in ('shh', 'joy'):
            w = max(w, .115)
        if mood == 'shh':
            self.line(group, shape, [(-w, z), (0, z - .004), (w, z)], color, size)
            for x in (-w * .68, 0, w * .68):
                for a in (-1, 1):
                    self.line(group, shape, [(x - .021 * a, z - .032), (x + .021 * a, z + .032)], '#e23a4e', .0105, lift=.02)
        elif mood == 'joy':
            def grin(a):
                return 1 if math.sin(a) < 0 else .22 / max(.22, abs(math.sin(a)))
            self.patch(group, shape, 0, z + .01, w * .95, min(w * .95, .125), '#8e2438', lift=.012, edge=grin)
            self.patch(group, shape, 0, z - min(w, .13) * .58, w * .45, min(w, .13) * .25, '#ff7f8e', lift=.018)
        elif mood == 'oops':
            self.line(group, shape, bow(0, z - .04, w * .75, -w * .5), color, size)
        elif mood == 'think':
            self.line(group, shape, [(-w * .35, z - .012), (w * .1, z - .016), (w * .6, z + .014)], color, size)
        elif stem:
            for s in (-1, 1):
                self.line(group, shape, bow(s * w * .5, z, w * .5, w * .42), color, size)
        else:
            self.line(group, shape, bow(0, z + w * .15, w, w * .55), color, size)

    def cheeks(self, group, shape, x, z, size, color):
        for s in (-1, 1):
            self.patch(group, shape, s * x, z, size, size * .72, color, lift=.005)

    # ---- into Blender ----

    def bounds(self, group):
        """The middle and the size of one group."""
        P = np.concatenate([P for g, P, _, _, _ in self.parts if g == group])
        lo, hi = P.min(0), P.max(0)
        return (lo + hi) / 2, max(hi[0] - lo[0], hi[2] - lo[2])

    def build(self, pose=None):
        """pose: { group: (pivot, turn in degrees, move) }"""
        moves = {}
        for group, (pivot, turn, move) in (pose or {}).items():
            pivot = Vector(pivot)
            spin = Euler([math.radians(a) for a in turn]).to_matrix().to_4x4()
            moves[group] = np.array(Matrix.Translation(pivot + Vector(move)) @ spin @ Matrix.Translation(-pivot))
        for i, (group, P, T, color, solid) in enumerate(self.parts):
            m = moves.get(group)
            P = P if m is None else P @ m[:3, :3].T + m[:3, 3]
            self.parts[i] = (group, P, T, color, solid)
            mesh = bpy.data.meshes.new(f'part{i}')
            mesh.from_pydata(P.tolist(), [], T.tolist())
            mesh.polygons.foreach_set('use_smooth', [True] * len(T))
            mesh.materials.append(clay(color, solid))
            ob = bpy.data.objects.new(mesh.name, mesh)
            ob['group'] = group
            bpy.context.collection.objects.link(ob)


# ---- materials ----

def material(name, build):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nodes, links = m.node_tree.nodes, m.node_tree.links
    nodes.clear()
    out = nodes.new('ShaderNodeOutputMaterial')
    links.new(build(nodes, links).outputs[0], out.inputs['Surface'])
    return m


def clay(color, solid):
    def build(nodes, links):
        p = nodes.new('ShaderNodeBsdfPrincipled')
        p.inputs['Base Color'].default_value = (*rgb(color), 1)
        p.inputs['Roughness'].default_value = .62 if solid else .4
        p.inputs['Specular IOR Level'].default_value = .3
        p.inputs['Sheen Weight'].default_value = .15 if solid else 0
        return p
    return material(f'clay-{color}-{solid}', build)


# ---- the camera ----

def frame(width, tall, aim, reach):
    """Points the camera. reach is the size of the longer side of the picture."""
    scene = bpy.context.scene
    scene.render.resolution_x, scene.render.resolution_y = width, tall
    cam, aim, tilt = scene.camera, Vector(aim), math.radians(4)
    cam.data.ortho_scale = reach
    cam.location = aim + Vector((0, -10 * math.cos(tilt), 10 * math.sin(tilt)))
    cam.rotation_euler = (aim - cam.location).to_track_quat('-Z', 'Y').to_euler()


def studio(samples):
    scene = bpy.context.scene
    world = bpy.data.worlds.new('room')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs[0].default_value = (1, .97, .94, 1)
    world.node_tree.nodes['Background'].inputs[1].default_value = .66
    scene.world = world
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.denoising_use_gpu = False
    scene.render.threads_mode, scene.render.threads = 'FIXED', 6
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = 'WEBP'
    scene.render.image_settings.quality = 90
    scene.render.image_settings.color_mode = 'RGBA'
    scene.view_settings.view_transform = 'Standard'
    for at, size, power in (((-3, -4.6, 4.8), 3.2, 250), ((4, -4, 2), 4, 50)):
        data = bpy.data.lights.new('lamp', 'AREA')
        data.shape, data.size, data.energy = 'DISK', size, power
        ob = bpy.data.objects.new('lamp', data)
        ob.location = at
        ob.rotation_euler = (Vector((0, 0, .95)) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()
        bpy.context.collection.objects.link(ob)
    cam = bpy.data.cameras.new('cam')
    cam.type = 'ORTHO'
    scene.camera = bpy.data.objects.new('cam', cam)
    bpy.context.collection.objects.link(scene.camera)
