"""Builds the "orbital core" background sculpture and exports it as GLB.

Usage (headless):
    blender -b --python scripts/build-orbital-core.py -- <out.glb> [preview.png]

The asset is a gyroscopic instrument: a faceted core inside a geodesic wire
cage, orbited by three tilted rings with gem satellites. The baked 20 s clip
loops seamlessly and is later scrubbed / blended with scroll in Three.js.
"""

import math
import os
import sys

import bpy
import bmesh
from mathutils import Vector

argv = sys.argv
args = argv[argv.index("--") + 1:] if "--" in argv else []
if not args:
    raise SystemExit("Output GLB path is required")

GLB_PATH = args[0]
PREVIEW_PATH = args[1] if len(args) > 1 else None

FPS = 30
DURATION_S = 20
FRAME_START = 1
FRAME_END = FRAME_START + FPS * DURATION_S
TAU = math.tau


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.fps = FPS
    scene.frame_start = FRAME_START
    scene.frame_end = FRAME_END
    return scene


def make_material(name, color, metallic=0.0, roughness=0.5,
                  emission=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    bsdf = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if emission is not None:
        for key in ("Emission Color", "Emission"):
            if key in bsdf.inputs:
                bsdf.inputs[key].default_value = (*emission, 1.0)
                break
        if "Emission Strength" in bsdf.inputs:
            bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def link_object(obj):
    bpy.context.collection.objects.link(obj)
    return obj


def make_empty(name, parent=None, location=(0, 0, 0), rotation=(0, 0, 0)):
    empty = bpy.data.objects.new(name, None)
    empty.empty_display_size = 0.25
    link_object(empty)
    empty.parent = parent
    empty.location = location
    empty.rotation_euler = rotation
    return empty


def finish_mesh(obj, name, material, parent=None, location=(0, 0, 0),
                scale=(1, 1, 1), rotation=(0, 0, 0), flat=False):
    obj.name = name
    obj.data.name = name
    obj.data.materials.clear()
    obj.data.materials.append(material)
    obj.parent = parent
    obj.location = location
    obj.scale = scale
    obj.rotation_euler = rotation
    if flat:
        for poly in obj.data.polygons:
            poly.use_smooth = False
    return obj


def add_icosphere(name, radius, subdivisions, material, parent,
                  location=(0, 0, 0), scale=(1, 1, 1), rotation=(0, 0, 0),
                  flat=False):
    bpy.ops.mesh.primitive_ico_sphere_add(
        subdivisions=subdivisions, radius=radius, location=(0, 0, 0))
    obj = bpy.context.active_object
    return finish_mesh(obj, name, material, parent, location, scale, rotation, flat)


def add_gem(name, radius, material, parent, location=(0, 0, 0),
            rotation=(0, 0, 0)):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    link_object(obj)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=1, radius=radius)
    bm.to_mesh(mesh)
    bm.free()
    return finish_mesh(obj, name, material, parent, location,
                       rotation=rotation, flat=True)


def add_torus(name, major_radius, minor_radius, material, parent,
              major_segments=256, minor_segments=6):
    bpy.ops.mesh.primitive_torus_add(
        major_radius=major_radius,
        minor_radius=minor_radius,
        major_segments=major_segments,
        minor_segments=minor_segments,
        location=(0, 0, 0),
    )
    obj = bpy.context.active_object
    return finish_mesh(obj, name, material, parent)


def add_monogram(material, parent):
    svg_path = os.path.join(
        os.path.dirname(os.path.abspath(__file__)),
        "assets",
        "iam-monogram.svg",
    )
    before = set(bpy.data.objects)
    bpy.ops.import_curve.svg(filepath=svg_path)
    imported = [
        obj for obj in bpy.data.objects
        if obj not in before and obj.type == "CURVE"
    ]
    if not imported:
        raise RuntimeError("The IAM monogram SVG did not import any curves")

    bpy.ops.object.select_all(action="DESELECT")
    for obj in imported:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = imported[0]
    bpy.ops.object.join()
    mono = bpy.context.active_object
    bpy.ops.object.convert(target="MESH")
    mono = bpy.context.active_object

    bpy.ops.object.origin_set(type="ORIGIN_GEOMETRY", center="BOUNDS")
    mono.location = (0.0, 0.0, 0.0)

    target_width = 1.42
    scale = target_width / max(mono.dimensions.x, 0.0001)
    mono.scale = (scale, scale, scale)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)

    solidify = mono.modifiers.new("Monogram depth", "SOLIDIFY")
    solidify.thickness = 0.06
    solidify.offset = 0.0
    solidify.use_even_offset = True
    bpy.context.view_layer.objects.active = mono
    bpy.ops.object.modifier_apply(modifier=solidify.name)

    bevel = mono.modifiers.new("Monogram bevel", "BEVEL")
    bevel.width = 0.006
    bevel.segments = 1
    bevel.limit_method = "ANGLE"
    bpy.ops.object.modifier_apply(modifier=bevel.name)

    monogram = finish_mesh(
        mono, "Monogram", material, parent,
        location=(0.0, -1.05, 0.0),
        rotation=(math.pi / 2.0, 0.0, 0.0),
        flat=True,
    )
    bpy.ops.object.select_all(action="DESELECT")
    monogram.select_set(True)
    bpy.context.view_layer.objects.active = monogram
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    return monogram


def add_wire_cage(name, radius, thickness, material, parent, subdivisions=2):
    cage = add_icosphere(name, radius, subdivisions, material, parent)
    modifier = cage.modifiers.new("Geodesic wire", "WIREFRAME")
    modifier.thickness = thickness
    modifier.use_even_offset = True
    modifier.use_relative_offset = False
    modifier.use_replace = True
    bpy.context.view_layer.objects.active = cage
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    return cage


def key_rotation(obj, axis, start_value, end_value):
    prefs = bpy.context.preferences.edit
    prefs.keyframe_new_interpolation_type = "LINEAR"
    obj.rotation_mode = "XYZ"
    obj.rotation_euler[axis] = start_value
    obj.keyframe_insert(data_path="rotation_euler", index=axis, frame=FRAME_START)
    obj.rotation_euler[axis] = end_value
    obj.keyframe_insert(data_path="rotation_euler", index=axis, frame=FRAME_END)
    prefs.keyframe_new_interpolation_type = "BEZIER"


def key_float(obj, values, axis=2):
    prefs = bpy.context.preferences.edit
    prefs.keyframe_new_interpolation_type = "BEZIER"
    prefs.keyframe_new_handle_type = "AUTO_CLAMPED"
    for frame, value in values:
        obj.location[axis] = value
        obj.keyframe_insert(data_path="location", index=axis, frame=frame)


def build():
    reset_scene()

    core_mat = make_material(
        "CoreMaterial", (0.024, 0.043, 0.078), metallic=0.35, roughness=0.32,
        emission=(0.0, 0.28, 0.38), emission_strength=0.12)
    wire_mat = make_material(
        "WireMaterial", (0.02, 0.55, 0.68), metallic=0.1, roughness=0.35,
        emission=(0.02, 0.65, 0.8), emission_strength=0.5)
    ring_mat = make_material(
        "RingMaterial", (0.45, 0.62, 0.72), metallic=0.65, roughness=0.25,
        emission=(0.1, 0.45, 0.55), emission_strength=0.18)
    node_mat = make_material(
        "NodeMaterial", (0.35, 0.92, 1.0), metallic=0.1, roughness=0.2,
        emission=(0.2, 0.9, 1.0), emission_strength=2.2)
    monogram_mat = make_material(
        "MonogramMaterial", (0.58, 0.94, 1.0), metallic=0.15, roughness=0.28,
        emission=(0.25, 0.9, 1.0), emission_strength=1.3)

    root = make_empty("OrbitalSculpture")
    add_monogram(monogram_mat, root)

    core = add_icosphere("Core", 0.9, 2, core_mat, root,
                         rotation=(0.22, 0.4, 0.08), flat=True)
    key_rotation(core, 1, 0.4, 0.4 + TAU)

    cage = add_wire_cage("Cage", 1.58, 0.022, wire_mat, root)
    cage.rotation_euler = (0.12, 0.0, 0.08)
    key_rotation(cage, 1, 0.0, -TAU)

    inner_cage = add_wire_cage("InnerCage", 1.16, 0.012, wire_mat, root,
                               subdivisions=1)
    inner_cage.rotation_euler = (0.35, 0.0, -0.2)
    key_rotation(inner_cage, 1, 0.0, TAU * 1.6)

    assemblies = []
    assembly_specs = [
        ("AssemblyA", (0.48, 0.18, 0.0), 2.18, 0.018, 3, 0.065,
         [0.35, 2.45, 4.35], 1.0),
        ("AssemblyB", (-0.62, 0.35, 0.3), 2.62, 0.013, 2, 0.085,
         [1.35, 4.15], -1.0),
        ("AssemblyC", (1.25, -0.22, 0.62), 3.02, 0.009, 1, 0.06,
         [2.9], 0.55),
    ]

    for (name, tilt, radius, tube, node_count, node_size, angles, speed) in assembly_specs:
        assembly = make_empty(name, root, rotation=tilt)
        assemblies.append(assembly)
        add_torus(name.replace("Assembly", "Ring"), radius, tube, ring_mat,
                  assembly, major_segments=288, minor_segments=6)
        for index, angle in enumerate(angles):
            x = math.cos(angle) * radius
            y = math.sin(angle) * radius
            add_gem(
                f"{name.replace('Assembly', 'Node')}{index + 1}",
                node_size, node_mat, assembly,
                location=(x, y, 0.0),
                rotation=(0.6 + index * 0.7, 0.4 * index, angle),
            )
        key_rotation(assembly, 2, 0.0, TAU * speed)

    key_float(root, [
        (FRAME_START, 0.0),
        (FRAME_START + 150, 0.075),
        (FRAME_START + 300, 0.0),
        (FRAME_START + 450, -0.075),
        (FRAME_END, 0.0),
    ], axis=2)
    key_float(root, [
        (FRAME_START, 0.0),
        (FRAME_START + 200, 0.03),
        (FRAME_START + 400, -0.02),
        (FRAME_END, 0.0),
    ], axis=0)

    return core, cage, assemblies


def setup_preview(scene):
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 48
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 1440
    scene.render.resolution_y = 900
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.film_transparent = False

    world = bpy.data.worlds.new("PreviewWorld")
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs["Color"].default_value = (0.004, 0.012, 0.035, 1.0)
    bg.inputs["Strength"].default_value = 0.6
    scene.world = world

    def point_at(obj, target):
        direction = Vector(target) - obj.location
        obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()

    bpy.ops.object.camera_add(location=(4.6, -8.2, 3.4))
    camera = bpy.context.active_object
    camera.data.lens = 58
    point_at(camera, (0, 0, 0))
    scene.camera = camera

    bpy.ops.object.light_add(type="AREA", location=(5.5, -5.0, 7.5))
    key = bpy.context.active_object
    key.data.energy = 900
    key.data.size = 6.0
    key.data.color = (0.82, 0.94, 1.0)
    point_at(key, (0, 0, 0))

    bpy.ops.object.light_add(type="POINT", location=(-3.2, 2.2, 2.4))
    rim = bpy.context.active_object
    rim.data.energy = 260
    rim.data.color = (0.04, 0.72, 1.0)
    rim.data.shadow_soft_size = 1.4

    bpy.ops.object.light_add(type="AREA", location=(1.5, 6.5, 4.0))
    back = bpy.context.active_object
    back.data.energy = 420
    back.data.size = 5.0
    back.data.color = (0.35, 0.55, 1.0)
    point_at(back, (0, 0, 0))

    scene.frame_set(FRAME_START + 210)
    scene.render.filepath = PREVIEW_PATH


def export_glb(path):
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        export_apply=True,
        export_animations=True,
        export_animation_mode="SCENE",
        export_optimize_animation_size=True,
        export_texcoords=False,
        use_selection=False,
    )


def main():
    core, cage, assemblies = build()
    export_glb(GLB_PATH)
    print(f"[orbital-core] exported {GLB_PATH}")

    if PREVIEW_PATH:
        setup_preview(bpy.context.scene)
        bpy.ops.render.render(write_still=True)
        print(f"[orbital-core] preview {PREVIEW_PATH}")


if __name__ == "__main__":
    main()
