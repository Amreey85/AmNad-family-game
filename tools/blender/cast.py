"""
Little Explorers World - character pipeline (Blender 4.x/5.x, runs headless via `bpy`).

Builds the original cast as organic sculpted forms (metaball surfaces, curve
tubes, subdivided details), paints them with soft vertex-colour regions and
exports each one twice:
  * public/models/<id>.json         - compact rig format the game loads offline (geometry as base64)
  * <out>/glb/<id>.glb               - standard glTF for other apps (e.g. AmNad)

Coordinates are authored in the game's space (Babylon: x right, y up, -z front)
and converted to Blender (x, -?): Blender = (x, z, y). The exporter converts back.

Run:  python3 tools/blender/cast.py [outdir]
"""
import base64
import json, math, os, struct, sys
import bpy, bmesh
from mathutils import Vector, Matrix

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT_GAME = os.path.join(ROOT, 'public', 'models')
OUT_EXTRA = sys.argv[1] if len(sys.argv) > 1 and not sys.argv[1].startswith('-') else os.path.join(ROOT, 'build', 'blender-out')

def B(x, y, z):
    """Game (Babylon) coordinates -> Blender coordinates."""
    return Vector((x, z, y))

def hexcol(h):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return c

_uid = [0]
def uid(p):
    """Unique names with no trailing digits: Blender groups metaballs into one
    family by the name without its trailing number, so 'mb1' and 'mb2' would merge."""
    _uid[0] += 1
    n, tag = _uid[0], ''
    while True:
        tag = chr(97 + n % 26) + tag
        n //= 26
        if not n:
            break
    return f'{p}_{tag}'

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)

# ---------------------------------------------------------------- primitives

class Part:
    """A rig node: an empty at a pivot, plus the mesh objects that move with it."""
    def __init__(self, name, parent, pos):
        self.name = name
        self.parent = parent
        self.local = Vector(pos)            # game coords, relative to parent pivot
        self.objs = []                      # (object, base colour, regions)

    @property
    def world(self):
        p = self.local.copy()
        q = self.parent
        while q:
            p += q.local
            q = q.parent
        return p

    def to_world(self, x, y, z):
        w = self.world
        return B(w.x + x, w.y + y, w.z + z)

def add_obj(part, obj, colour, regions=None):
    part.objs.append((obj, colour, regions or []))
    return obj

def blob(part, colour, elements, regions=None, res=0.022, thresh=0.6):
    """Organic form: overlapping ellipsoids fused into one surface with a voxel
    remesh, then relaxed so the joins flow like clay (sculpt-style blocking).
    elements: (kind, (x,y,z), radius, (sx,sy,sz), stiffness, negative)."""
    objs = []
    for e in elements:
        kind, (x, y, z), r = e[0], e[1], e[2]
        size = e[3] if len(e) > 3 and e[3] else (1, 1, 1)
        if len(e) > 5 and e[5]:
            continue  # carving elements are not used by the remesh approach
        bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=1.0, location=part.to_world(x, y, z))
        o = bpy.context.active_object
        sx, sy, sz = size
        o.scale = (r * sx, r * sz, r * sy)
        objs.append(o)
    if not objs:
        return None
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()
    obj = bpy.context.active_object
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    obj.name = uid('blob')
    rm = obj.modifiers.new('remesh', 'REMESH')
    rm.mode = 'VOXEL'
    dims = Vector(obj.dimensions)
    rm.voxel_size = max(0.007, min(0.03, max(dims) / 46))
    obj['blob'] = True
    rm.adaptivity = 0.0
    sm = obj.modifiers.new('relax', 'SMOOTH')
    sm.factor = 0.6
    sm.iterations = 6
    obj.data.shade_smooth() if hasattr(obj.data, 'shade_smooth') else None
    return add_obj(part, obj, colour, regions)

def sphere(part, colour, x, y, z, sx, sy=None, sz=None, seg=24, regions=None, rot=None):
    sy = sx if sy is None else sy
    sz = sx if sz is None else sz
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=max(8, seg // 2), radius=0.5, location=part.to_world(x, y, z))
    o = bpy.context.active_object
    o.scale = (sx, sz, sy)
    if rot:
        o.rotation_euler = rot
    bpy.ops.object.shade_smooth()
    return add_obj(part, o, colour, regions)

def tube(part, colour, pts, radii, bevel=0.1, res=12, caps=True, regions=None):
    """Smooth tapered tube along points (game coords relative to part). radii scale the bevel."""
    name = uid('tb')
    cu = bpy.data.curves.new(name, 'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth = bevel
    cu.bevel_resolution = 6
    cu.resolution_u = res
    cu.use_fill_caps = caps
    sp = cu.splines.new('NURBS')
    sp.points.add(len(pts) - 1)
    for i, (p, r) in enumerate(zip(pts, radii)):
        v = part.to_world(*p)
        sp.points[i].co = (v.x, v.y, v.z, 1)
        sp.points[i].radius = r
    sp.use_endpoint_u = True
    sp.order_u = min(4, len(pts))
    obj = bpy.data.objects.new(name, cu)
    bpy.context.collection.objects.link(obj)
    return add_obj(part, obj, colour, regions)

def torus(part, colour, x, y, z, major, minor, sy=1.0, tilt=0.0, regions=None, seg=40):
    bpy.ops.mesh.primitive_torus_add(major_radius=major, minor_radius=minor, major_segments=seg, minor_segments=14, location=part.to_world(x, y, z))
    o = bpy.context.active_object
    o.scale = (1, 1, sy)
    o.rotation_euler = (tilt, 0, 0)
    bpy.ops.object.shade_smooth()
    return add_obj(part, o, colour, regions)

def cyl(part, colour, x, y, z, r_top, r_bot, h, seg=32, bevel=0.015, sz=1.0, tilt=0.0, regions=None):
    bpy.ops.mesh.primitive_cone_add(vertices=seg, radius1=r_bot, radius2=r_top, depth=h, location=part.to_world(x, y, z))
    o = bpy.context.active_object
    o.scale = (1, sz, 1)
    o.rotation_euler = (tilt, 0, 0)
    if bevel:
        m = o.modifiers.new('bev', 'BEVEL')
        m.width = bevel
        m.segments = 3
        m.limit_method = 'ANGLE'
    bpy.ops.object.shade_smooth()
    o.data.shade_smooth()
    return add_obj(part, o, colour, regions)

def star(part, colour, x, y, z, size, depth=0.05, face=(math.pi / 2, 0, 0)):
    """Puffy 5-point star badge facing the camera (-z)."""
    name = uid('st')
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    pts = []
    for i in range(10):
        a = math.pi / 2 + i * math.pi / 5
        r = 0.5 if i % 2 == 0 else 0.22
        pts.append(bm.verts.new((math.cos(a) * r, math.sin(a) * r, 0)))
    f = bm.faces.new(pts)
    ext = bmesh.ops.extrude_face_region(bm, geom=[f])
    for v in [e for e in ext['geom'] if isinstance(e, bmesh.types.BMVert)]:
        v.co.z += depth / size
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    o.location = part.to_world(x, y, z)
    o.scale = (size, size, size)
    o.rotation_euler = face
    m = o.modifiers.new('bev', 'BEVEL')
    m.width = 0.035
    m.segments = 3
    o.modifiers.new('sub', 'SUBSURF').levels = 1
    return add_obj(part, o, colour)

def eye(part, iris='#5B3A1E', s=1.0, side=1):
    """Glossy cartoon eye centred on the part pivot (blink scales the part)."""
    sphere(part, '#FFFFFF', 0, 0, 0, 0.18 * s, 0.22 * s, 0.08 * s)
    sphere(part, iris, side * -0.012 * s, -0.014 * s, -0.03 * s, 0.135 * s, 0.165 * s, 0.05 * s)
    sphere(part, '#140E1F', side * -0.014 * s, -0.016 * s, -0.047 * s, 0.085 * s, 0.11 * s, 0.035 * s)
    sphere(part, '#FFFFFF', side * -0.04 * s, 0.035 * s, -0.068 * s, 0.055 * s, 0.06 * s, 0.02 * s, seg=12)
    sphere(part, '#FFFFFF', side * 0.022 * s, -0.048 * s, -0.066 * s, 0.024 * s, seg=10)

# ---------------------------------------------------------------- characters

def rig_parts():
    vis = Part('visual', None, (0, 0, 0))
    return vis

def hero(spec):
    reset()
    vis = Part('visual', None, (0, 0, 0))
    body = Part('body', vis, (0, 0.36, 0))
    parts = [vis, body]
    fur, dark, muz = spec['fur'], spec['furDark'], spec['muzzle']
    # Torso: pear-shaped, shirt on top, shorts below, belt line.
    blob(body, spec['shirt'], [
        ('ELLIPSOID', (0, 0.17, 0), 0.34, (0.88, 0.62, 0.8)),
        ('ELLIPSOID', (0, 0.36, 0), 0.3, (0.74, 0.62, 0.72)),
        ('BALL', (0, 0.5, 0), 0.16),
    ], regions=[('box', (0, -1, 0), (2, 0.075, 2), spec['trousers'], 0.02),
                ('box', (0, 0.08, 0), (2, 0.022, 2), '#5A3A26', 0.006)])
    cyl(body, '#FFD43B', 0, 0.08, -0.255, 0.055, 0.055, 0.03, seg=20, tilt=math.pi / 2 - 0.15)
    star(body, '#FFD43B', -0.12, 0.33, -0.27, 0.15)
    neck_col = spec.get('scarf') or spec['shirt']
    torus(body, neck_col, 0, 0.55, 0, 0.17, 0.055, sy=1.0)
    if spec.get('scarf'):
        tube(body, spec['scarf'], [(0.06, 0.53, -0.17), (0.1, 0.44, -0.24), (0.13, 0.33, -0.24)], [1, 0.9, 0.75], bevel=0.045)
    # Legs (pivot at hip) with chunky shoes.
    for side, nm in ((-1, 'legL'), (1, 'legR')):
        leg = Part(nm, body, (side * 0.13, 0.02, 0))
        tube(leg, spec['trousers'], [(0, 0.02, 0), (0, -0.12, 0), (0, -0.25, 0)], [1, 0.95, 0.9], bevel=0.088)
        blob(leg, '#3A2A2A', [('ELLIPSOID', (0, -0.31, -0.05), 0.15, (0.72, 0.5, 1.0))],
             regions=[('box', (0, -0.42, 0), (2, 0.045, 2), '#F2E6D8', 0.01)], res=0.016)
        parts.append(leg)
    # Arms (pivot at shoulder) with mitten paws.
    for side, nm in ((-1, 'armL'), (1, 'armR')):
        arm = Part(nm, body, (side * 0.31, 0.46, 0))
        tube(arm, spec['shirt'], [(0, 0.02, 0), (side * 0.02, -0.12, 0), (side * 0.035, -0.24, 0)], [1, 0.92, 0.85], bevel=0.078)
        blob(arm, fur, [('BALL', (side * 0.035, -0.33, 0), 0.105), ('BALL', (side * -0.03, -0.3, -0.05), 0.05)], res=0.014)
        parts.append(arm)
    # Tail.
    tail = Part('tail', body, (0, 0.12, 0.24))
    tube(tail, fur, [(0, 0, 0), (0, 0.1, 0.1), (0, 0.24, 0.13)], [1, 0.85, 0.45], bevel=0.06)
    parts.append(tail)
    # Head: one seamless sculpt for skull, cheeks and muzzle.
    head = Part('head', body, (0, 0.62, 0))
    blob(head, fur, [
        ('ELLIPSOID', (0, 0.37, 0), 0.5, (0.92, 0.84, 0.84)),
        ('ELLIPSOID', (-0.2, 0.25, -0.16), 0.2, (1, 0.8, 0.9)),
        ('ELLIPSOID', (0.2, 0.25, -0.16), 0.2, (1, 0.8, 0.9)),
        ('ELLIPSOID', (0, 0.23, -0.3), 0.26, (1.0, 0.72, 0.78)),
    ], regions=[('ell', (0, 0.22, -0.36), (0.27, 0.2, 0.25), muz, 0.06),
                ('ell', (0, 0.62, -0.25), (0.2, 0.12, 0.2), spec.get('patch', fur), 0.05)], res=0.02)
    sphere(head, '#2A1E3B', 0, 0.335, -0.49, 0.16, 0.115, 0.12)
    sphere(head, '#FFFFFF', -0.03, 0.365, -0.545, 0.045, 0.025, 0.02, seg=10)
    tube(head, '#7A2E3A', [(-0.075, 0.215, -0.455), (-0.035, 0.18, -0.475), (0, 0.19, -0.48), (0.035, 0.18, -0.475), (0.075, 0.215, -0.455)], [1, 1, 1, 1, 1], bevel=0.016)
    sphere(head, '#FF7A8E', 0, 0.172, -0.462, 0.06, 0.035, 0.03, seg=12)
    for side in (-1, 1):
        sphere(head, '#FF9FB5', side * 0.27, 0.235, -0.305, 0.13, 0.08, 0.05, seg=16)
        tube(head, dark, [(side * 0.1, 0.6, -0.38), (side * 0.16, 0.625, -0.37), (side * 0.22, 0.61, -0.34)], [0.8, 1, 0.8], bevel=0.02)
    parts.append(head)
    for side, nm in ((-1, 'eyeL'), (1, 'eyeR')):
        e = Part(nm, head, (side * 0.155, 0.47, -0.385))
        eye(e, spec.get('iris', '#5B3A1E'), 1.0, side)
        parts.append(e)
    # Ears.
    for side, nm in ((-1, 'earL'), (1, 'earR')):
        if spec['earStyle'] == 'pointy':
            ear = Part(nm, head, (side * 0.24, 0.66, 0.02))
            blob(ear, spec['ear'], [('ELLIPSOID', (side * 0.02, 0.1, 0), 0.16, (0.9, 1.3, 0.45)), ('BALL', (side * 0.05, 0.26, 0), 0.06)],
                 regions=[('ell', (side * 0.03, 0.12, -0.07), (0.07, 0.13, 0.05), '#F2B9B9', 0.02)], res=0.014)
        else:
            long = spec['earStyle'] == 'long'
            ear = Part(nm, head, (side * 0.4, 0.58, 0.02))
            ln = 0.32 if long else 0.25
            blob(ear, spec['ear'], [('ELLIPSOID', (side * 0.04, -0.06, 0), 0.14, (0.9, 0.8, 0.45)),
                                    ('ELLIPSOID', (side * 0.07, -ln, 0), 0.15, (0.85, 1.3 if long else 1.0, 0.42))], res=0.016)
        parts.append(ear)
    # Hats.
    h = spec['hat']
    if h == 'cowboy':
        blob(head, spec['hatColour'], [('ELLIPSOID', (0, 0.73, 0.02), 0.58, (0.95, 0.07, 0.78)),
                                      ('ELLIPSOID', (-0.46, 0.79, 0.02), 0.12, (0.4, 0.4, 1.2)),
                                      ('ELLIPSOID', (0.46, 0.79, 0.02), 0.12, (0.4, 0.4, 1.2))], res=0.018, thresh=0.5)
        blob(head, spec['hatColour'], [('ELLIPSOID', (0, 0.9, 0.04), 0.3, (0.9, 0.62, 0.95)), ('ELLIPSOID', (0, 1.03, 0.04), 0.1, (1.6, 0.5, 2.2), None, True)],
             regions=[('box', (0, 0.79, 0), (2, 0.035, 2), spec['hatBand'], 0.008)], res=0.018)
        star(head, '#FFD43B', 0, 0.9, -0.28, 0.2)
    elif h == 'cap':
        blob(head, spec['hatColour'], [('ELLIPSOID', (0, 0.66, 0.02), 0.45, (0.98, 0.55, 0.96))],
             regions=[('box', (0, 0.715, 0), (2, 0.03, 2), spec['hatBand'], 0.006)], res=0.018)
        blob(head, spec['hatColour'], [('ELLIPSOID', (0, 0.665, -0.4), 0.28, (0.9, 0.08, 0.7))], res=0.014, thresh=0.5)
        sphere(head, spec['hatBand'], 0, 0.9, 0.02, 0.08)
        star(head, '#FFD43B', 0, 0.8, -0.41, 0.18)
    else:
        blob(head, spec['hatColour'], [('ELLIPSOID', (0.05, 0.74, 0.02), 0.48, (0.98, 0.34, 0.94))], res=0.018)
        sphere(head, spec['hatBand'], 0.1, 0.92, 0.02, 0.1)
        star(head, '#FFD43B', -0.12, 0.75, -0.44, 0.16)
    if spec.get('bow'):
        sphere(head, spec['bow'], 0.3, 0.68, -0.1, 0.17, 0.13, 0.09)
        sphere(head, spec['bow'], 0.45, 0.7, -0.06, 0.17, 0.13, 0.09)
        sphere(head, '#FF8A3D', 0.375, 0.69, -0.1, 0.075)
    return parts

def critter(kind):
    reset()
    pal = {
        'duck': dict(fur='#FFE14D', dark='#F5C518', belly='#FFF3A8', cloth='#5CB85C'),
        'bunny': dict(fur='#FFFFFF', dark='#EADFE6', belly='#FFF5F8', cloth='#9B8CFF'),
        'owl': dict(fur='#B98A62', dark='#8E6444', belly='#F2DCC2', cloth='#3FA7D6'),
    }[kind]
    vis = Part('visual', None, (0, 0, 0))
    body = Part('body', vis, (0, 0.32, 0))
    parts = [vis, body]
    beak = '#FF9F1C'
    # Body: soft egg with a lighter tummy and a coloured waistcoat.
    if kind == 'owl':
        blob(body, pal['fur'], [('ELLIPSOID', (0, 0.26, 0), 0.4, (0.86, 0.9, 0.8))],
             regions=[('ell', (0, 0.22, -0.22), (0.24, 0.27, 0.2), pal['belly'], 0.05)], res=0.02)
        # Feather chevrons on the tummy.
        for i, (fx, fy) in enumerate([(-0.08, 0.3), (0.08, 0.3), (0, 0.2), (-0.1, 0.12), (0.1, 0.12)]):
            tube(body, '#D9B48F', [(fx - 0.035, fy + 0.02, -0.33), (fx, fy, -0.345), (fx + 0.035, fy + 0.02, -0.33)], [1, 1, 1], bevel=0.012)
        torus(body, pal['cloth'], 0, 0.5, 0, 0.15, 0.045)
        cyl(body, '#E94F64', 0.0, 0.46, -0.15, 0.0, 0.07, 0.1, seg=3, bevel=0.01, tilt=-0.3)
    else:
        blob(body, pal['cloth'], [('ELLIPSOID', (0, 0.26, 0), 0.38, (0.88, 0.88, 0.8))],
             regions=[('ell', (0, 0.24, -0.26), (0.22, 0.24, 0.2), pal['belly'], 0.05)], res=0.02)
    for side, nm in ((-1, 'legL'), (1, 'legR')):
        leg = Part(nm, body, (side * 0.13, 0, 0))
        fc = beak if kind in ('duck', 'owl') else pal['fur']
        tube(leg, fc, [(0, 0, 0), (0, -0.1, 0), (0, -0.2, 0)], [1, 1, 1], bevel=0.05)
        if kind == 'duck':
            blob(leg, fc, [('ELLIPSOID', (0, -0.28, -0.08), 0.15, (0.9, 0.3, 1.2))], res=0.014)
        elif kind == 'owl':
            for t in (-1, 0, 1):
                tube(leg, fc, [(0, -0.24, 0), (t * 0.05, -0.27, -0.1), (t * 0.07, -0.29, -0.14)], [1, 0.9, 0.6], bevel=0.025)
        else:
            blob(leg, pal['fur'], [('ELLIPSOID', (0, -0.27, -0.06), 0.14, (0.8, 0.55, 1.15))],
                 regions=[('ell', (0, -0.3, -0.16), (0.06, 0.05, 0.05), '#FFC6D6', 0.01)], res=0.014)
        parts.append(leg)
    for side, nm in ((-1, 'armL'), (1, 'armR')):
        arm = Part(nm, body, (side * 0.3, 0.38, 0))
        if kind in ('duck', 'owl'):
            blob(arm, pal['dark'], [('ELLIPSOID', (side * 0.05, -0.13, 0.02), 0.22, (0.5, 1.2, 0.95)),
                                    ('ELLIPSOID', (side * 0.07, -0.3, 0.03), 0.1, (0.6, 1.0, 0.9))], res=0.016)
        else:
            tube(arm, pal['fur'], [(0, 0, 0), (side * 0.02, -0.12, 0), (side * 0.03, -0.24, 0)], [1, 0.95, 0.9], bevel=0.068)
            sphere(arm, pal['fur'], side * 0.035, -0.3, 0, 0.17)
        parts.append(arm)
    tail = Part('tail', body, (0, 0.12, 0.26))
    if kind == 'bunny':
        blob(tail, '#FFFFFF', [('BALL', (0, 0.03, 0.04), 0.13), ('BALL', (0.05, 0.07, 0.02), 0.08), ('BALL', (-0.05, 0.0, 0.03), 0.08)], res=0.014)
    else:
        for i, a in enumerate((-0.3, 0, 0.3)):
            blob(tail, pal['dark'], [('ELLIPSOID', (a * 0.25, 0.05, 0.05), 0.12, (0.6, 0.35, 1.3))], res=0.014)
    parts.append(tail)
    head = Part('head', body, (0, 0.56, 0))
    face_regions = []
    if kind == 'owl':
        face_regions = [('ell', (-0.15, 0.37, -0.3), (0.17, 0.18, 0.16), pal['belly'], 0.04),
                        ('ell', (0.15, 0.37, -0.3), (0.17, 0.18, 0.16), pal['belly'], 0.04)]
    elif kind == 'bunny':
        face_regions = [('ell', (0, 0.2, -0.33), (0.2, 0.15, 0.15), pal['belly'], 0.04)]
    blob(head, pal['fur'], [('ELLIPSOID', (0, 0.32, 0), 0.46, (0.9, 0.82, 0.84)),
                            ('ELLIPSOID', (-0.17, 0.22, -0.14), 0.18, (1, 0.8, 0.9)),
                            ('ELLIPSOID', (0.17, 0.22, -0.14), 0.18, (1, 0.8, 0.9))],
         regions=face_regions, res=0.02)
    if kind == 'duck':
        blob(head, beak, [('ELLIPSOID', (0, 0.25, -0.38), 0.24, (0.85, 0.32, 0.85)),
                          ('ELLIPSOID', (0, 0.19, -0.36), 0.2, (0.75, 0.25, 0.8))], res=0.014, thresh=0.55)
        # Little sailor cap.
        blob(head, pal['cloth'], [('ELLIPSOID', (0, 0.64, 0.02), 0.34, (0.92, 0.34, 0.9))], res=0.016)
        torus(head, '#FFFFFF', 0, 0.6, 0.02, 0.27, 0.03)
        eyes_at, s = (0.15, 0.41, -0.365), 1.0
    elif kind == 'owl':
        blob(head, beak, [('ELLIPSOID', (0, 0.26, -0.4), 0.09, (0.8, 1.2, 0.9)), ('BALL', (0, 0.2, -0.41), 0.05)], res=0.01)
        # Graduation cap: mortarboard + tassel.
        blob(head, '#2A1E3B', [('ELLIPSOID', (0, 0.74, 0), 0.24, (1.0, 0.55, 1.0))], res=0.016)
        bpy.ops.mesh.primitive_cube_add(size=1, location=head.to_world(0, 0.84, 0))
        board = bpy.context.active_object
        board.scale = (0.64, 0.64, 0.05)
        board.rotation_euler = (0, 0, math.radians(45))
        bm_ = board.modifiers.new('bev', 'BEVEL'); bm_.width = 0.02; bm_.segments = 3
        add_obj(head, board, '#2A1E3B')
        tube(head, '#FFD23F', [(0, 0.87, 0), (0.18, 0.86, -0.12), (0.25, 0.74, -0.16)], [1, 1, 1], bevel=0.012)
        sphere(head, '#FFD23F', 0.25, 0.71, -0.16, 0.06, 0.09, 0.06, seg=12)
        # Round glasses.
        for side in (-1, 1):
            torus(head, '#2A1E3B', side * 0.15, 0.37, -0.44, 0.13, 0.016, tilt=math.pi / 2)
        tube(head, '#2A1E3B', [(-0.03, 0.39, -0.46), (0, 0.4, -0.47), (0.03, 0.39, -0.46)], [1, 1, 1], bevel=0.012)
        eyes_at, s = (0.15, 0.37, -0.39), 1.2
    else:
        blob(head, pal['belly'], [('ELLIPSOID', (0, 0.2, -0.28), 0.2, (1.0, 0.65, 0.7))], res=0.014)
        sphere(head, '#FF7A9C', 0, 0.27, -0.42, 0.1, 0.07, 0.07)
        tube(head, '#7A2E3A', [(-0.05, 0.17, -0.42), (0, 0.14, -0.44), (0.05, 0.17, -0.42)], [1, 1, 1], bevel=0.012)
        for side in (-1, 1):
            sphere(head, '#FFFFFF', side * 0.028, 0.11, -0.42, 0.05, 0.07, 0.03, seg=10)
        # Flower behind one ear.
        for i in range(5):
            a = i * 2 * math.pi / 5
            sphere(head, '#FF5D8F', 0.3 + math.cos(a) * 0.07, 0.62 + math.sin(a) * 0.07, -0.05, 0.11, 0.11, 0.05, seg=12)
        sphere(head, '#FFD23F', 0.3, 0.62, -0.08, 0.07, seg=12)
        eyes_at, s = (0.15, 0.38, -0.365), 1.0
    for side in (-1, 1):
        if kind != 'owl':
            sphere(head, '#FFB3C6', side * 0.25, 0.2, -0.27, 0.12, 0.07, 0.05, seg=14)
    parts.append(head)
    ex, ey, ez = eyes_at
    for side, nm in ((-1, 'eyeL'), (1, 'eyeR')):
        e = Part(nm, head, (side * ex, ey, ez))
        eye(e, '#3B2A1A' if kind != 'owl' else '#B5651D', s, side)
        parts.append(e)
    for side, nm in ((-1, 'earL'), (1, 'earR')):
        ear = Part(nm, head, (side * 0.22, 0.6, 0))
        if kind == 'bunny':
            blob(ear, pal['fur'], [('ELLIPSOID', (0, 0.3, 0), 0.32, (0.32, 1.0, 0.22)), ('BALL', (0, 0.05, 0), 0.08)],
                 regions=[('ell', (0, 0.3, -0.05), (0.06, 0.24, 0.05), '#FFB3C6', 0.02)], res=0.014)
        elif kind == 'owl':
            blob(ear, pal['dark'], [('ELLIPSOID', (side * 0.04, 0.1, 0), 0.12, (0.6, 1.2, 0.5)), ('BALL', (side * 0.08, 0.22, 0), 0.04)], res=0.012)
        parts.append(ear)
    return parts

# ---------------------------------------------------------------- painting + export

def region_weight(p, reg):
    kind, c, r, col, soft = reg
    q = Vector(p)
    if kind == 'ell':
        d = math.sqrt(sum(((q[i] - c[i]) / r[i]) ** 2 for i in range(3)))
        edge = soft / max(min(r), 1e-4)
        return max(0.0, min(1.0, (1 - d) / edge + 0.5)) if edge > 0 else float(d < 1)
    # box: half extents in r; soft is distance
    out = max(abs(q[i] - c[i]) - r[i] for i in range(3))
    return max(0.0, min(1.0, 0.5 - out / max(soft, 1e-4)))

BUDGET = {'MBALL': 1400, 'CURVE': 260, 'MESH': 420}

def evaluated_tris(obj):
    """Triangles of the evaluated object, decimated to a mobile-friendly budget."""
    dg = bpy.context.evaluated_depsgraph_get()
    src = obj.evaluated_get(dg)
    copy = bpy.data.meshes.new_from_object(src)
    # Metaball and curve meshes come out unwelded; weld before decimating.
    bm = bmesh.new()
    bm.from_mesh(copy)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bm.to_mesh(copy)
    bm.free()
    tmp = bpy.data.objects.new(uid('dec'), copy)
    bpy.context.collection.objects.link(tmp)
    tmp.matrix_world = src.matrix_world.copy()
    tris = sum(len(p.vertices) - 2 for p in copy.polygons)
    size = Vector(src.dimensions).length
    base = 1100 if obj.get('blob') else BUDGET.get(obj.type, 400)
    budget = int(base * max(0.4, min(2.0, size / 0.6)))
    if tris > budget:
        d = tmp.modifiers.new('dec', 'DECIMATE')
        d.ratio = budget / tris
    for poly in copy.polygons:
        poly.use_smooth = True
    dg = bpy.context.evaluated_depsgraph_get()
    ev = tmp.evaluated_get(dg)
    me = ev.to_mesh()
    me.calc_loop_triangles()
    mw = ev.matrix_world.copy()
    nm = mw.to_3x3().inverted().transposed()
    corner_normals = me.corner_normals if hasattr(me, 'corner_normals') else None
    out = []
    for tri in me.loop_triangles:
        tv = []
        for k in range(3):
            li = tri.loops[k]
            vi = tri.vertices[k]
            co = mw @ me.vertices[vi].co
            if corner_normals is not None and len(corner_normals):
                n = corner_normals[li].vector
            else:
                n = me.loops[li].normal
            n = (nm @ Vector(n)).normalized()
            tv.append((co, n))
        out.append(tv)
    ev.to_mesh_clear()
    return out

def export(char_id, parts):
    os.makedirs(OUT_GAME, exist_ok=True)
    os.makedirs(os.path.join(OUT_EXTRA, 'glb'), exist_ok=True)
    nodes, chunks = [], []
    offset = 0
    tri_total = 0
    blob_bin = bytearray()
    for part in parts:
        pw = part.world
        verts, index = [], {}
        idx = []
        for obj, colour, regions in part.objs:
            base = hexcol(colour)
            for tv in evaluated_tris(obj):
                # Blender -> game coords, relative to the part pivot. Swapping y/z flips
                # handedness, which matches Babylon's left-handed winding as-is.
                for co, n in (tv[0], tv[1], tv[2]):
                    g = (co.x, co.z, co.y)
                    col = base
                    if regions:
                        col = list(base)
                        for reg in regions:
                            w = region_weight((g[0] - 0, g[1], g[2]), (reg[0], tuple(pw[i] + reg[1][i] for i in range(3)), reg[2], reg[3], reg[4]))
                            if w > 0:
                                rc = hexcol(reg[3])
                                col = [col[i] * (1 - w) + rc[i] * w for i in range(3)]
                    lp = (g[0] - pw.x, g[1] - pw.y, g[2] - pw.z)
                    gn = (n.x, n.z, n.y)
                    key = (round(lp[0], 4), round(lp[1], 4), round(lp[2], 4),
                           round(col[0], 2), round(col[1], 2), round(col[2], 2))
                    i = index.get(key)
                    if i is None:
                        i = len(verts)
                        index[key] = i
                        verts.append((lp, gn, col))
                    idx.append(i)
        node = {'name': part.name, 'parent': part.parent.name if part.parent else None,
                'pos': [round(v, 4) for v in part.local]}
        if verts:
            nv = len(verts)
            node['mesh'] = {'vertexCount': nv, 'indexCount': len(idx), 'offset': len(blob_bin), 'index32': nv > 65535}
            for lp, gn, col in verts:
                blob_bin += struct.pack('<3f', *lp)
            for lp, gn, col in verts:
                blob_bin += struct.pack('<3b', *[max(-127, min(127, int(round(c * 127)))) for c in gn])
                blob_bin += b'\x00'
            for lp, gn, col in verts:
                blob_bin += bytes([max(0, min(255, int(round(c * 255)))) for c in col])
            fmt = '<I' if nv > 65535 else '<H'
            for i in idx:
                blob_bin += struct.pack(fmt, i)
            while len(blob_bin) % 4:
                blob_bin += b'\x00'
            tri_total += len(idx) // 3
        nodes.append(node)
    # Geometry rides inside the JSON as base64, so each character is one plain
    # JSON file that any static host (and the artifact host) will serve.
    meta = {'id': char_id, 'version': 2, 'author': 'Little Explorers World (Blender)', 'triangles': tri_total, 'nodes': nodes,
            'data': base64.b64encode(bytes(blob_bin)).decode('ascii')}
    with open(os.path.join(OUT_GAME, f'{char_id}.json'), 'w') as f:
        json.dump(meta, f, separators=(',', ':'))
    export_glb(char_id)
    print(f'{char_id}: {tri_total} triangles, {len(blob_bin)/1024:.0f} KB')

def export_glb(char_id):
    """Rebuild the game-ready (decimated, vertex-coloured) rig in a clean scene and
    save it as a standard .glb with the same node hierarchy, for use in other apps."""
    meta = json.load(open(os.path.join(OUT_GAME, f'{char_id}.json')))
    buf = base64.b64decode(meta['data']) if 'data' in meta else open(os.path.join(OUT_GAME, meta['bin']), 'rb').read()
    reset()
    mat = bpy.data.materials.new(f'{char_id}_toon')
    mat.use_nodes = True
    nt = mat.node_tree
    vc_node = nt.nodes.new('ShaderNodeVertexColor')
    vc_node.layer_name = 'Col'
    bsdf = nt.nodes['Principled BSDF']
    nt.links.new(vc_node.outputs['Color'], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = 0.45
    objs = {}
    for n in meta['nodes']:
        p = n['pos']
        if 'mesh' in n:
            vc, ic, o = n['mesh']['vertexCount'], n['mesh']['indexCount'], n['mesh']['offset']
            ps = struct.unpack_from(f'<{vc * 3}f', buf, o)
            cs = buf[o + vc * 16:o + vc * 19]
            idx = struct.unpack_from(f"<{ic}{'I' if n['mesh']['index32'] else 'H'}", buf, o + vc * 19)
            me = bpy.data.meshes.new(n['name'])
            me.from_pydata([(ps[i * 3], ps[i * 3 + 2], ps[i * 3 + 1]) for i in range(vc)], [], [(idx[i], idx[i + 2], idx[i + 1]) for i in range(0, ic, 3)])
            ca = me.color_attributes.new('Col', 'BYTE_COLOR', 'POINT')
            for i in range(vc):
                ca.data[i].color = (cs[i * 3] / 255, cs[i * 3 + 1] / 255, cs[i * 3 + 2] / 255, 1)
            for poly in me.polygons:
                poly.use_smooth = True
            me.materials.append(mat)
            ob = bpy.data.objects.new(n['name'], me)
        else:
            ob = bpy.data.objects.new(n['name'], None)
        bpy.context.collection.objects.link(ob)
        ob.location = (p[0], p[2], p[1])
        if n['parent']:
            ob.parent = objs[n['parent']]
        objs[n['name']] = ob
    os.makedirs(os.path.join(OUT_EXTRA, 'glb'), exist_ok=True)
    kw = dict(filepath=os.path.join(OUT_EXTRA, 'glb', f'{char_id}.glb'), export_format='GLB', export_yup=True)
    try:
        bpy.ops.export_scene.gltf(export_vertex_color='ACTIVE', **kw)
    except TypeError:
        bpy.ops.export_scene.gltf(**kw)

HEROES = {
    'biscuit': dict(fur='#F4B860', furDark='#D68A36', muzzle='#FFE6BF', ear='#C9772E', earStyle='floppy', shirt='#4FA9EE', trousers='#2F5FA8',
                    hat='cowboy', hatColour='#A65E2E', hatBand='#FFCF3D', scarf='#FF5A5A'),
    'pepper': dict(fur='#6B7286', furDark='#4C5263', muzzle='#EBCFA8', ear='#4C5263', earStyle='pointy', shirt='#FFD23F', trousers='#2E8B66',
                   hat='cap', hatColour='#2E9E70', hatBand='#FFFFFF', scarf='#2E9E70'),
}

def load_heroes_from_ts():
    """Read the third hero (and any edits) from src/characters/heroes.ts so colours stay in sync."""
    src = open(os.path.join(ROOT, 'src', 'characters', 'heroes.ts')).read()
    import re
    out = {}
    for m in re.finditer(r"\n  (\w+): \{(.*?)\n  \},", src, re.S):
        hid, body = m.group(1), m.group(2)
        d = dict(re.findall(r"(\w+): '([^']*)'", body))
        d['id'] = hid
        out[hid] = d
    return out

if __name__ == '__main__':
    which = [a for a in sys.argv[1:] if a.startswith('--only=')]
    only = which[0].split('=', 1)[1].split(',') if which else None
    specs = load_heroes_from_ts()
    for hid, spec in specs.items():
        if only and hid not in only:
            continue
        export(hid, hero(spec))
    for kind, cid in (('owl', 'hoot'), ('bunny', 'bunbun'), ('duck', 'dottie')):
        if only and cid not in only:
            continue
        export(cid, critter(kind))
