"""
Descartes' study, Meditation I: "seated by the fire, clothed in a winter dressing gown,
holding this piece of paper". Built in Blender from code plus CC0 Poly Haven props.

  blender -b -P study.py -- --variant real  --out renders/real.png  [--depth renders/depth.png]
  variants: real | dream | empty

real   the study at night, fire lit
dream  the same room with things that cannot be: daylight in the window at night,
       a candle flame burning downward, an apple resting on nothing
empty  every object doubted away: no fire, no furniture, only walls and moonlight
"""
import bpy, math, sys, os, random
from mathutils import Vector

A = "/home/claude/assets/ph"
argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
def arg(k, d): return argv[argv.index(k) + 1] if k in argv else d
VARIANT = arg("--variant", "real")
LIT = VARIANT != "dark"   # 'dark': the same room with the fire and candle out

OUT = arg("--out", "/home/claude/skep/blender/renders/real.png")
DEPTH = arg("--depth", "")
SAMPLES = int(arg("--samples", "48")); PCT = int(arg("--pct", "100"))
random.seed(3)
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene

# ------------------------------------------------------------------ materials
def img(p, nc=False):
    i = bpy.data.images.load(p, check_existing=True)
    if nc: i.colorspace_settings.name = "Non-Color"
    return i

def pbr(name, tex, scale=1.0, tint=None, mix=0.0, rough_add=0.0, bump=1.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    N = m.node_tree.nodes; L = m.node_tree.links
    b = N["Principled BSDF"]
    tc = N.new("ShaderNodeTexCoord"); mp = N.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (scale, scale, scale)
    L.new(tc.outputs["UV"], mp.inputs[0])
    d = N.new("ShaderNodeTexImage"); d.image = img(f"{A}/tex/{tex}/{tex}_diff_2k.jpg")
    r = N.new("ShaderNodeTexImage"); r.image = img(f"{A}/tex/{tex}/{tex}_rough_2k.jpg", True)
    n = N.new("ShaderNodeTexImage"); n.image = img(f"{A}/tex/{tex}/{tex}_nor_gl_2k.jpg", True)
    for t in (d, r, n): L.new(mp.outputs[0], t.inputs[0])
    if tint:
        mx = N.new("ShaderNodeMix"); mx.data_type = "RGBA"; mx.blend_type = "MULTIPLY"
        ins = [i for i in mx.inputs if i.type == "RGBA"]; out = [o for o in mx.outputs if o.type == "RGBA"][0]
        mx.inputs[0].default_value = mix; ins[1].default_value = (*tint, 1)
        L.new(d.outputs[0], ins[0]); L.new(out, b.inputs["Base Color"])
    else:
        L.new(d.outputs[0], b.inputs["Base Color"])
    ra = N.new("ShaderNodeMath"); ra.operation = "ADD"; ra.inputs[1].default_value = rough_add; ra.use_clamp = True
    L.new(r.outputs[0], ra.inputs[0]); L.new(ra.outputs[0], b.inputs["Roughness"])
    nm = N.new("ShaderNodeNormalMap"); nm.inputs["Strength"].default_value = bump
    L.new(n.outputs[0], nm.inputs["Color"]); L.new(nm.outputs[0], b.inputs["Normal"])
    return m

def flat(name, rgb, rough=0.5, emit=None, strength=0.0, metal=0.0, sss=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*rgb, 1); b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if sss: b.inputs["Subsurface Weight"].default_value = sss; b.inputs["Subsurface Radius"].default_value = (0.8, 0.5, 0.2)
    if emit: b.inputs["Emission Color"].default_value = (*emit, 1); b.inputs["Emission Strength"].default_value = strength
    return m

def glow(name, rgb, strength):
    """Pure light, no surface: for the sky outside the window and the moon."""
    m = bpy.data.materials.new(name); m.use_nodes = True
    N = m.node_tree.nodes; N.clear()
    e = N.new("ShaderNodeEmission"); e.inputs["Color"].default_value = (*rgb, 1); e.inputs["Strength"].default_value = strength
    o = N.new("ShaderNodeOutputMaterial"); m.node_tree.links.new(e.outputs[0], o.inputs[0])
    return m

def flame_mat(name, strength=18.0):
    """A flame: emission that fades to nothing at the tip and the edges, wavering with noise."""
    m = bpy.data.materials.new(name); m.use_nodes = True
    N = m.node_tree.nodes; L = m.node_tree.links; N.clear()
    out = N.new("ShaderNodeOutputMaterial")
    em = N.new("ShaderNodeEmission"); tr = N.new("ShaderNodeBsdfTransparent"); mix = N.new("ShaderNodeMixShader")
    tc = N.new("ShaderNodeTexCoord"); sep = N.new("ShaderNodeSeparateXYZ"); L.new(tc.outputs["UV"], sep.inputs[0])
    noise = N.new("ShaderNodeTexNoise"); noise.inputs["Scale"].default_value = 3.2; noise.inputs["Detail"].default_value = 3
    L.new(tc.outputs["UV"], noise.inputs[0])
    # shape: bright core at the bottom centre, gone by the top
    cx = N.new("ShaderNodeMath"); cx.operation = "SUBTRACT"; cx.inputs[1].default_value = 0.5; L.new(sep.outputs["X"], cx.inputs[0])
    ax = N.new("ShaderNodeMath"); ax.operation = "ABSOLUTE"; L.new(cx.outputs[0], ax.inputs[0])
    w = N.new("ShaderNodeMath"); w.operation = "MULTIPLY"; w.inputs[1].default_value = 2.2; L.new(ax.outputs[0], w.inputs[0])
    y = N.new("ShaderNodeMath"); y.operation = "ADD"; L.new(sep.outputs["Y"], y.inputs[0]); L.new(w.outputs[0], y.inputs[1])
    jit = N.new("ShaderNodeMath"); jit.operation = "MULTIPLY"; jit.inputs[1].default_value = 0.45; L.new(noise.outputs["Fac"], jit.inputs[0])
    y2 = N.new("ShaderNodeMath"); y2.operation = "ADD"; L.new(y.outputs[0], y2.inputs[0]); L.new(jit.outputs[0], y2.inputs[1])
    ramp = N.new("ShaderNodeValToRGB"); L.new(y2.outputs[0], ramp.inputs[0])
    ramp.color_ramp.elements[0].position = 0.35; ramp.color_ramp.elements[0].color = (1, 1, 1, 1)
    ramp.color_ramp.elements[1].position = 1.15 if False else 1.0; ramp.color_ramp.elements[1].color = (0, 0, 0, 1)
    col = N.new("ShaderNodeValToRGB"); L.new(y2.outputs[0], col.inputs[0])
    col.color_ramp.elements[0].position = 0.3; col.color_ramp.elements[0].color = (1.0, 0.78, 0.38, 1)
    col.color_ramp.elements[1].position = 0.95; col.color_ramp.elements[1].color = (0.9, 0.18, 0.02, 1)
    L.new(col.outputs[0], em.inputs["Color"]); em.inputs["Strength"].default_value = strength
    L.new(ramp.outputs[0], mix.inputs[0]); L.new(tr.outputs[0], mix.inputs[1]); L.new(em.outputs[0], mix.inputs[2])
    L.new(mix.outputs[0], out.inputs[0])
    m.blend_method = "BLEND" if hasattr(m, "blend_method") else None
    return m

def night_sky():
    """Deep blue at the top, a little lighter at the horizon, with sparse stars."""
    m = bpy.data.materials.new("Night sky"); m.use_nodes = True
    N = m.node_tree.nodes; L = m.node_tree.links; N.clear()
    o = N.new("ShaderNodeOutputMaterial"); e = N.new("ShaderNodeEmission")
    tc = N.new("ShaderNodeTexCoord"); sep = N.new("ShaderNodeSeparateXYZ"); L.new(tc.outputs["Generated"], sep.inputs[0])
    grad = N.new("ShaderNodeValToRGB"); L.new(sep.outputs["Y"], grad.inputs[0])
    grad.color_ramp.elements[0].position = 0.25; grad.color_ramp.elements[0].color = (0.035, 0.05, 0.09, 1)
    grad.color_ramp.elements[1].position = 0.7; grad.color_ramp.elements[1].color = (0.004, 0.008, 0.022, 1)
    vor = N.new("ShaderNodeTexVoronoi"); vor.inputs["Scale"].default_value = 70; vor.feature = "F1"
    L.new(tc.outputs["Generated"], vor.inputs["Vector"])
    star = N.new("ShaderNodeValToRGB"); L.new(vor.outputs["Distance"], star.inputs[0])
    star.color_ramp.elements[0].position = 0.0; star.color_ramp.elements[0].color = (1.6, 1.6, 1.8, 1)
    star.color_ramp.elements[1].position = 0.045; star.color_ramp.elements[1].color = (0, 0, 0, 1)
    # only some cells get a star
    cell = N.new("ShaderNodeValToRGB"); L.new(vor.outputs["Color"], cell.inputs[0])
    cell.color_ramp.interpolation = "CONSTANT"
    cell.color_ramp.elements[0].color = (0, 0, 0, 1); cell.color_ramp.elements[1].position = 0.86; cell.color_ramp.elements[1].color = (1, 1, 1, 1)
    mul = N.new("ShaderNodeMix"); mul.data_type = "RGBA"; mul.blend_type = "MULTIPLY"; mul.inputs[0].default_value = 1.0
    ins = [i for i in mul.inputs if i.type == "RGBA"]; mo = [x for x in mul.outputs if x.type == "RGBA"][0]
    L.new(star.outputs[0], ins[0]); L.new(cell.outputs[0], ins[1])
    add = N.new("ShaderNodeMix"); add.data_type = "RGBA"; add.blend_type = "ADD"; add.inputs[0].default_value = 1.0
    ai = [i for i in add.inputs if i.type == "RGBA"]; ao = [x for x in add.outputs if x.type == "RGBA"][0]
    L.new(grad.outputs[0], ai[0]); L.new(mo, ai[1])
    L.new(ao, e.inputs["Color"]); e.inputs["Strength"].default_value = 1.0
    L.new(e.outputs[0], o.inputs[0])
    return m

M = {
    "wall": pbr("Plaster", "plastered_wall_04", 1.0, (0.62, 0.48, 0.34), 0.75, 0.05, 0.9),
    "floor": pbr("Floor", "old_wood_floor", 0.6, (0.7, 0.55, 0.42), 0.35, 0.0, 1.0),
    "stone": pbr("Stone", "large_sandstone_blocks_01", 1.4, (0.9, 0.82, 0.7), 0.3, 0.0, 1.2),
    "wood": pbr("Dark wood", "dark_wooden_planks", 1.0, (0.55, 0.4, 0.3), 0.3, 0.0, 0.8),
    "soot": flat("Soot", (0.02, 0.018, 0.016), 0.95),
    "ember": flat("Ember", (0.05, 0.02, 0.01), 0.9, emit=(1.0, 0.25, 0.04), strength=6.0),
    "log": flat("Log", (0.025, 0.016, 0.012), 0.95),
    "wax": flat("Beeswax", (0.86, 0.6, 0.22), 0.45, sss=0.6),
    "candle": flat("Candle", (0.93, 0.89, 0.8), 0.5, sss=0.4),
    "paper": flat("Paper", (0.86, 0.82, 0.72), 0.8),
    "ink": flat("Ink", (0.05, 0.045, 0.04), 0.6),
    "glass": flat("Night glass", (0.02, 0.03, 0.05), 0.05),
    "night": None,
    "day": glow("Day sky", (0.5, 0.68, 0.95), 1.1),
    "moon": glow("Moon", (0.85, 0.9, 1.0), 30.0),
    "flame": flame_mat("Fire", 4.5),
    "rug": pbr("Rug", "quatrefoil_jacquard_fabric", 1.6, (0.42, 0.3, 0.26), 1.0, 0.15, 1.0),
    "candleflame": flame_mat("Candle flame", 40.0),
}

# the rug texture is a vivid red; knock it back to an old, faded oxblood
_n = M["rug"].node_tree.nodes; _l = M["rug"].node_tree.links
_img = [n for n in _n if n.type == "TEX_IMAGE" and "diff" in n.image.name][0]
_hs = _n.new("ShaderNodeHueSaturation"); _hs.inputs["Saturation"].default_value = 0.5; _hs.inputs["Value"].default_value = 0.55
_tgt = _img.outputs[0].links[0].to_socket
_l.new(_img.outputs[0], _hs.inputs["Color"]); _l.new(_hs.outputs[0], _tgt)

# ------------------------------------------------------------------ helpers
def box(name, c, s, mat, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=c, rotation=rot)
    o = bpy.context.active_object; o.name = name; o.scale = s
    bpy.ops.object.transform_apply(scale=True)
    bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.uv.cube_project(cube_size=1.0); bpy.ops.object.mode_set(mode="OBJECT")
    o.data.materials.append(mat); return o

def cyl(name, c, r, d, mat, rot=(0, 0, 0), v=24):
    bpy.ops.mesh.primitive_cylinder_add(vertices=v, radius=r, depth=d, location=c, rotation=rot)
    o = bpy.context.active_object; o.name = name; o.data.materials.append(mat)
    for p in o.data.polygons: p.use_smooth = True
    return o

def plane(name, c, w, h, mat, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_plane_add(size=1, location=c, rotation=rot)
    o = bpy.context.active_object; o.name = name; o.scale = (w, h, 1); o.data.materials.append(mat); return o

def gltf(m, loc, rot_z=0.0, scale=1.0):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=f"{A}/models/{m}/{m}_1k.gltf")
    new = [o for o in bpy.data.objects if o not in before]
    root = bpy.data.objects.new(m + "_root", None); S.collection.objects.link(root)
    for o in new:
        if o.parent is None: o.parent = root
    root.location = loc; root.rotation_euler = (0, 0, math.radians(rot_z)); root.scale = (scale,) * 3
    return root

def light(name, kind, loc, energy, color, size=0.1, rot=None):
    d = bpy.data.lights.new(name, kind); d.energy = energy; d.color = color
    if kind == "AREA": d.size = size
    else: d.shadow_soft_size = size
    o = bpy.data.objects.new(name, d); S.collection.objects.link(o); o.location = loc
    o.visible_camera = False; o.visible_glossy = False
    if rot: o.rotation_euler = rot
    return o

# ------------------------------------------------------------------ the room
W, D, H = 6.0, 5.0, 3.1          # x from -3 to 3, y from -3.2 (camera side) to 1.8 (back wall)
BACK, LEFT = 1.8, -2.6
floor = box("floor", (0, -0.7, -0.05), (W, D, 0.1), M["floor"])
ceil = box("ceiling", (0, -0.7, H + 0.05), (W, D, 0.1), M["wall"])
# back wall with a window opening on the right (x 1.55 to 2.45, z 0.95 to 2.35)
box("back_l", (-0.85 - 0.075, BACK + 0.1, H / 2), (4.15, 0.2, H), M["wall"])             # x -3 .. 1.15
box("back_mid", (1.35, BACK + 0.1, H / 2), (0.4, 0.2, H), M["wall"])                       # x 1.15 .. 1.55
box("back_r", (2.75, BACK + 0.1, H / 2), (0.6, 0.2, H), M["wall"])                         # x 2.45 .. 3.05
box("back_sill", (2.0, BACK + 0.1, 0.475), (0.9, 0.2, 0.95), M["wall"])
box("back_head", (2.0, BACK + 0.1, (2.35 + H) / 2), (0.9, 0.2, H - 2.35), M["wall"])
box("left", (LEFT - 0.1, -0.7, H / 2), (0.2, D, H), M["wall"])
box("skirting", (0, BACK - 0.01, 0.07), (W, 0.03, 0.14), M["wood"])
# window: frame, glazing bars, the sky outside
for x in (1.55, 2.0, 2.45):
    box("mullion", (x, BACK + 0.12, 1.65), (0.05, 0.08, 1.4), M["wood"])
for z in (0.95, 1.65, 2.35):
    box("transom", (2.0, BACK + 0.12, z), (0.95, 0.08, 0.05), M["wood"])
box("sill", (2.0, BACK - 0.04, 0.93), (1.05, 0.16, 0.05), M["wood"])
M["night"] = night_sky()
sky = plane("sky", (2.0, BACK + 3.0, 1.8), 9, 6, M["day" if VARIANT == "dream" else "night"], rot=(math.radians(90), 0, 0))
if VARIANT != "dream":
    moon = bpy.ops.mesh.primitive_uv_sphere_add(radius=0.085, location=(1.86, BACK + 2.9, 2.22)); bpy.context.active_object.data.materials.append(M["moon"])

PROPS = []   # everything that goes in the empty room
def prop(o): PROPS.append(o); return o

# fireplace on the back wall
FX = -0.95
prop(box("hearth", (FX, BACK - 0.45, 0.03), (1.9, 0.55, 0.06), M["stone"]))
prop(box("jamb_l", (FX - 0.65, BACK - 0.15, 0.6), (0.32, 0.34, 1.2), M["stone"]))
prop(box("jamb_r", (FX + 0.65, BACK - 0.15, 0.6), (0.32, 0.34, 1.2), M["stone"]))
prop(box("lintel", (FX, BACK - 0.15, 1.08), (1.62, 0.36, 0.26), M["stone"]))
prop(box("mantel", (FX, BACK - 0.2, 1.25), (1.95, 0.42, 0.08), M["stone"]))
prop(box("firebox", (FX, BACK - 0.04, 0.5), (1.0, 0.04, 1.0), M["soot"]))
prop(box("firebox_l", (FX - 0.47, BACK - 0.1, 0.48), (0.04, 0.26, 0.96), M["soot"]))
prop(box("firebox_r", (FX + 0.47, BACK - 0.1, 0.48), (0.04, 0.26, 0.96), M["soot"]))
prop(box("firebox_top", (FX, BACK - 0.1, 0.95), (0.98, 0.26, 0.04), M["soot"]))
prop(box("chimney", (FX, BACK - 0.12, 2.2), (1.45, 0.3, 1.85), M["wall"]))
FIRE = []
if VARIANT != "empty":
    for i, (dx, rz, ry) in enumerate(((-0.1, 15, 4), (0.12, -20, -6), (0.0, 80, 2))):
        FIRE.append(prop(cyl(f"log{i}", (FX + dx, BACK - 0.25, 0.14 + (0.1 if i == 2 else 0)), 0.065, 0.62, M["log"],
                             rot=(math.radians(90), math.radians(ry), math.radians(rz)))))
    if LIT:
        FIRE.append(prop(box("embers", (FX, BACK - 0.22, 0.07), (0.6, 0.3, 0.04), M["ember"])))
        for i in range(11):
            f = plane(f"flame{i}", (FX + random.uniform(-0.26, 0.26), BACK - 0.26 + random.uniform(-0.06, 0.06), 0.36 + random.uniform(-0.04, 0.06)),
                      random.uniform(0.12, 0.24), random.uniform(0.4, 0.68), M["flame"], rot=(math.radians(90), 0, math.radians(random.uniform(-40, 40))))
            f.visible_shadow = False
            f.hide_render = "--noflame" in argv
            FIRE.append(prop(f))
        # the fire lights the room, not its own firebox: a wide spot facing out, plus a low glow on the floor
        key = light("fire_key", "SPOT", (FX, BACK - 0.42, 0.36), 420, (1.0, 0.45, 0.14), 0.3, rot=(math.radians(-82), 0, 0))
        key.data.spot_size = math.radians(165); key.data.spot_blend = 0.6
        FIRE.append(prop(key))
        FIRE.append(prop(light("fire_floor", "AREA", (FX, BACK - 0.55, 0.3), 70, (1.0, 0.5, 0.2), 0.7, rot=(math.radians(-70), 0, 0))))
        # a little light inside the firebox so the soot and logs read as lit from the flames
        FIRE.append(prop(light("fire_in", "POINT", (FX, BACK - 0.3, 0.3), 6, (1.0, 0.4, 0.1), 0.2)))

    # mantel: the clock and a marble bust
    prop(gltf("mantel_clock_01", (FX - 0.55, BACK - 0.22, 1.29), 0))
    prop(gltf("marble_bust_01", (FX + 0.6, BACK - 0.22, 1.29), -15))
    # the chair, turned to the fire, and the side table with candle, wax and paper
    prop(gltf("ArmChair_01", (1.05, -0.15, 0), 135))
    prop(gltf("ClassicNightstand_01", (1.6, 0.65, 0), 200))
    prop(gltf("GothicCabinet_01", (LEFT + 0.58, -0.6, 0), 90))
    prop(gltf("book_encyclopedia_set_01", (LEFT + 0.3, -1.0, 2.37), 90, 1.0))
    holder = prop(gltf("brass_candleholders", (1.75, 0.72, 0.70), 200, 0.55))
    # one candle on the table holder, lit
    cz = 0.70 + 0.33
    prop(cyl("candle", (1.63, 0.75, cz + 0.09), 0.022, 0.18, M["candle"]))
    cf = plane("candle_flame", (1.63, 0.75, cz + 0.22 if VARIANT != "dream" else cz + 0.13), 0.035, 0.08, M["candleflame"],
               rot=(math.radians(90 if VARIANT != "dream" else -90), 0, math.radians(30)))
    cf.visible_shadow = False; prop(cf)
    cf.hide_render = not LIT
    if LIT: prop(light("candle_light", "POINT", (1.63, 0.75, cz + 0.24), 18, (1.0, 0.62, 0.3), 0.02))
    prop(box("rug", (0.85, -0.05, 0.006), (2.1, 1.5, 0.012), M["rug"], rot=(0, 0, math.radians(-8))))
    prop(gltf("fancy_picture_frame_01", (0.62, BACK - 0.01, 1.62), 0, 1.25))
    prop(gltf("antique_ceramic_vase_01", (LEFT + 0.45, -0.15, 2.37), 30, 0.9))
    # Descartes' wax and his paper
    wax = prop(box("wax", (1.45, 0.52, 0.725), (0.09, 0.06, 0.05), M["wax"], rot=(0, 0, math.radians(20))))
    paper = prop(box("paper", (1.66, 0.48, 0.703), (0.21, 0.29, 0.002), M["paper"], rot=(0, 0, math.radians(-12))))
    apple_z = 0.705 if VARIANT != "dream" else 0.83
    prop(gltf("food_apple_01", (1.8, 0.42, apple_z), 0))
    prop(gltf("brass_goblets", (FX + 0.05, BACK - 0.2, 1.29), 10, 0.5))

# moonlight through the window, cool, from outside
light("moonlight", "AREA", (2.0, BACK + 0.6, 2.0), 220 if VARIANT != "dream" else 380,
      (0.6, 0.72, 1.0) if VARIANT != "dream" else (1.0, 0.95, 0.85), 1.2, rot=(math.radians(-70), 0, 0))
# a faint bounce so the dark corners still read
light("fill", "AREA", (0.5, -2.6, 2.6), 3, (1.0, 0.8, 0.6), 3.0, rot=(math.radians(40), 0, 0))

# ------------------------------------------------------------------ camera and render
cd = bpy.data.cameras.new("cam"); cd.lens = 26; cd.dof.use_dof = True; cd.dof.focus_distance = 3.4; cd.dof.aperture_fstop = 4.0
cam = bpy.data.objects.new("cam", cd); S.collection.objects.link(cam); S.camera = cam
cam.location = (2.55, -2.9, 1.45)
look = Vector((-0.15, 1.0, 0.85)) - cam.location
cam.rotation_mode = "QUATERNION"; cam.rotation_quaternion = look.to_track_quat("-Z", "Y")

w = bpy.data.worlds.new("w"); S.world = w; w.use_nodes = True
w.node_tree.nodes["Background"].inputs[0].default_value = (0.004, 0.005, 0.008, 1)

S.render.engine = "CYCLES"; S.cycles.device = "CPU"; S.cycles.samples = SAMPLES; S.cycles.use_denoising = True
S.cycles.max_bounces = 6; S.cycles.transparent_max_bounces = 16
S.render.resolution_x = 1920; S.render.resolution_y = 1080; S.render.resolution_percentage = PCT
S.view_settings.view_transform = "AgX"; S.view_settings.look = "AgX - Medium High Contrast"
S.view_settings.exposure = float(arg("--exposure", "0.35"))
S.render.image_settings.file_format = "PNG"
vl = S.view_layers[0]; vl.use_pass_z = True

# compositor: the picture, plus a depth map (near = white) for the browser's parallax
S.use_nodes = True
N = S.node_tree.nodes; L = S.node_tree.links; N.clear()
rl = N.new("CompositorNodeRLayers"); comp = N.new("CompositorNodeComposite")
glare = N.new("CompositorNodeGlare"); glare.glare_type = "FOG_GLOW"; glare.threshold = 1.0; glare.size = 7; glare.mix = -0.7
L.new(rl.outputs["Image"], glare.inputs[0]); L.new(glare.outputs[0], comp.inputs[0])
if DEPTH:
    mr = N.new("CompositorNodeMapRange"); mr.inputs[1].default_value = 1.2; mr.inputs[2].default_value = 7.5
    mr.inputs[3].default_value = 1.0; mr.inputs[4].default_value = 0.0; mr.use_clamp = True
    L.new(rl.outputs["Depth"], mr.inputs[0])
    fo = N.new("CompositorNodeOutputFile"); fo.base_path = os.path.dirname(DEPTH)
    fo.file_slots[0].path = os.path.splitext(os.path.basename(DEPTH))[0] + "_"
    fo.format.file_format = "PNG"; fo.format.color_mode = "BW"; fo.format.color_depth = "16"
    L.new(mr.outputs[0], fo.inputs[0])

if VARIANT == "empty":
    S.view_settings.exposure = float(arg("--exposure", "0.9"))

os.makedirs(os.path.dirname(OUT), exist_ok=True)
S.render.filepath = OUT
if "--save" in argv: bpy.ops.wm.save_as_mainfile(filepath=arg("--save", ""))
bpy.ops.render.render(write_still=True)
print("WROTE", OUT)
