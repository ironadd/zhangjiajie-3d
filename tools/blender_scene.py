"""Build a portable Cycles scene and JPEG from a mountain GLB in Blender 5.3.

  blender -b --factory-startup -P tools/blender_scene.py -- --glb exports/zhangjiajie-3d.glb

The default output directory is exports/ at the project root. Supply --out to
choose another directory, and --terrain to use a matching alternate terrain.bin.
"""
import argparse
import json
import math
from pathlib import Path
import struct
import sys

import bpy
from mathutils import Vector
import numpy as np


def options():
    root = Path(__file__).resolve().parent.parent
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--glb", type=Path)
    parser.add_argument("--terrain", type=Path, default=root / "public" / "terrain.bin")
    parser.add_argument("--out", type=Path, default=root / "exports")
    parser.add_argument("--samples", type=int, default=32)
    parser.add_argument("--width", type=int, default=1600)
    parser.add_argument("--preview-only", action="store_true")
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
    if args.glb is None:
        site = json.loads((root / "package.json").read_text(encoding="utf-8"))["name"]
        args.glb = root / "exports" / (site + ".glb")
    args.out.mkdir(exist_ok=True, parents=True)
    return args


def load_model(path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    bpy.ops.import_scene.gltf(filepath=str(path.resolve()), import_pack_images=True)
    with path.open("rb") as stream:
        stream.seek(12)
        length, kind = struct.unpack("<I4s", stream.read(8))
        if kind != b"JSON":
            raise ValueError("Expected GLB 2.0 JSON chunk")
        info = json.loads(stream.read(length))
    notice = info["asset"].get("copyright")
    if notice:
        bpy.data.texts.new("LICENSE & DATA").write(notice)
    cameras = [obj for obj in scene.objects if obj.type == 'CAMERA']
    if len(cameras) < 21:
        raise ValueError("Expected at least twenty-one preset cameras")
    scene.camera = next(c for c in cameras if c.name == "乾坤柱全景")
    scene.name = "张家界 · 武陵源"
    for obj in cameras:
        obj.data.clip_start = 0.08
        obj.data.clip_end = 60000
        obj.data.display_size = .64
    return scene


def node(tree, kind, x, y, title=""):
    result = tree.nodes.new(kind)
    result.location = x, y
    result.label = title
    return result


def mountains(scene, path):
    """Extend the GLB's detailed central tiles with the same public DEM."""
    if not path.exists():
        print("No outer elevation file supplied. Keeping the GLB extent.")
        return
    grid = np.fromfile(path, dtype="<i2").reshape((1537, 1537))
    edge = 3072
    step = 16
    # Keep the original vertex spacing along the join. In the distant hills
    # 128 m samples are sufficient. Blender +Y is north, opposite DEM rows.
    axis = np.concatenate((np.arange(-18432, -edge, 128),
                           np.arange(-edge, edge, step),
                           np.arange(edge, 18433, 128)))
    u, v = np.meshgrid(axis, axis)
    x, y = u / 24 + 768, 768 - v / 24
    i, j = np.minimum(x.astype(int), 1535), np.minimum(y.astype(int), 1535)
    a, b = x-i, y-j
    z = ((1-a)*((1-b)*grid[j,i] + b*grid[j+1,i])
         + a*((1-b)*grid[j,i+1] + b*grid[j+1,i+1])) * .25
    for obj in scene.objects:
        if obj.type != 'MESH' or not obj.name.startswith("地形 "):
            continue
        co = np.empty(len(obj.data.vertices) * 3, dtype=np.float32)
        obj.data.vertices.foreach_get("co", co)
        co = co.reshape((-1, 3))
        boundary = co[np.abs(co[:, :2]).max(axis=1) == edge]
        z[np.searchsorted(axis, boundary[:, 1]), np.searchsorted(axis, boundary[:, 0])] = boundary[:, 2]
    w = len(axis)
    keep = np.maximum(abs(u), abs(v)) >= edge
    id_grid = np.full(z.shape, -1, dtype=int)
    id_grid[keep] = np.arange(keep.sum())
    valid = keep[:-1,:-1] & keep[:-1,1:] & keep[1:,:-1] & keep[1:,1:]
    r, c = np.nonzero(valid)
    faces = np.column_stack((id_grid[r,c], id_grid[r,c+1], id_grid[r+1,c+1], id_grid[r+1,c]))
    positions = np.column_stack((u[keep], v[keep], z[keep]))
    mesh = bpy.data.meshes.new("远山 · DEM")
    mesh.from_pydata(positions.tolist(), [], faces.tolist(), shade_flat=False)
    mesh.update()
    distant = bpy.data.objects.new("远山 · DEM", mesh)
    scene.collection.objects.link(distant)
    mat = bpy.data.materials.new("远山 · 林线")
    mesh.materials.append(mat)
    tree = mat.node_tree
    bsdf = next(n for n in tree.nodes if n.type == 'BSDF_PRINCIPLED')
    bsdf.inputs["Base Color"].default_value = (.063, .103, .052, 1)
    bsdf.inputs["Roughness"].default_value = .96


def cloud_sea(scene):
    # Exponential radial spacing keeps high-frequency detail near the summit.
    # A relief surface renders quickly when the camera looks across the inversion.
    phi = np.linspace(0, 2*np.pi, 641)[:-1]
    r = np.geomspace(36, 18000, 265)[:, None]
    x, y = np.cos(phi)*r, np.sin(phi)*r
    z = np.full_like(x, -261.)
    rng = np.random.default_rng(1000)
    for size, height in [(860, 73), (370, 43), (140, 34), (62, 18), (24, 8), (10, 4)]:
        field = rng.uniform(-1, 1, (256, 256))
        u, v = x/size, y/size
        i, j = np.floor(u).astype(int), np.floor(v).astype(int)
        a, b = u-i, v-j
        a, b = a*a*(3-2*a), b*b*(3-2*b)
        n = ((1-a)*((1-b)*field[j%256,i%256] + b*field[(j+1)%256,i%256])
             + a*((1-b)*field[j%256,(i+1)%256] + b*field[(j+1)%256,(i+1)%256]))
        z += height * (.33 - abs(n)) * np.minimum(1., 58*size/r)
    # Recess cloud relief below the creek and around the upper station.
    z -= 382*np.clip((x-1570)/540, 0, 1)
    z -= 374*np.clip((-y-160)/260, 0, 1)
    positions = np.column_stack((x.ravel(), y.ravel(), z.ravel()))
    ids = np.arange(z.size).reshape(z.shape)
    following = np.roll(ids, -1, axis=1)
    faces = np.column_stack([p.ravel() for p in
                             (ids[:-1], ids[1:], following[1:], following[:-1])])
    mesh = bpy.data.meshes.new("云海")
    mesh.from_pydata(positions.tolist(), [], faces.tolist(), shade_flat=False)
    mesh.update()
    clouds = bpy.data.objects.new("云海", mesh)
    scene.collection.objects.link(clouds)
    mat = bpy.data.materials.new("云海 · 晨晖")
    mesh.materials.append(mat)
    tree = mat.node_tree
    bsdf = next(n for n in tree.nodes if n.type == 'BSDF_PRINCIPLED')
    bsdf.inputs["Roughness"].default_value = 1
    bsdf.inputs["Base Color"].default_value = (.92, .88, .85, 1)
    bsdf.inputs["Emission Color"].default_value = (.81, .64, .61, 1)
    bsdf.inputs["Emission Strength"].default_value = .38
    coords = node(tree, "ShaderNodeTexCoord", -760, -70)
    wisps = node(tree, "ShaderNodeTexNoise", -500, -70)
    wisps.inputs["Scale"].default_value = .028
    wisps.inputs["Detail"].default_value = 5
    bump = node(tree, "ShaderNodeBump", -240, -70)
    bump.inputs["Strength"].default_value = .65
    bump.inputs["Distance"].default_value = 3.8
    tree.links.new(coords.outputs["Object"], wisps.inputs[0])
    tree.links.new(wisps.outputs[0], bump.inputs["Height"])
    tree.links.new(bump.outputs[0], bsdf.inputs["Normal"])
    haze(mat, 300, 14000, (.77, .85, .98, 1))


def haze(mat, start, end, fog):
    # Only the mountain surfaces receive this economical distance haze.
    tree = mat.node_tree
    output = next(n for n in tree.nodes if n.type == 'OUTPUT_MATERIAL')
    previous = output.inputs["Surface"].links[0].from_socket
    x, y = output.location
    output.location.x += 550
    distance = node(tree, "ShaderNodeCameraData", x-240, y+430)
    fade = node(tree, "ShaderNodeMapRange", x, y+440, "大气透视 · 米")
    fade.inputs["From Min"].default_value = start
    fade.inputs["From Max"].default_value = end
    fade.inputs["To Max"].default_value = .825
    fade.interpolation_type = 'SMOOTHSTEP'
    fade.clamp = True
    air = node(tree, "ShaderNodeEmission", x, y-180, "天际")
    air.inputs["Color"].default_value = fog
    mix = node(tree, "ShaderNodeMixShader", x+300, y)
    tree.links.new(distance.outputs["View Distance"], fade.inputs[0])
    tree.links.new(fade.outputs[0], mix.inputs[0])
    tree.links.new(previous, mix.inputs[1])
    tree.links.new(air.outputs[0], mix.inputs[2])
    tree.links.new(mix.outputs[0], output.inputs["Surface"])


def surface_details():
    for mat in bpy.data.materials:
        if mat.name.startswith(("山体", "远山", "石英砂岩", "节理面", "风化岩", "林冠", "石苔", "小枝", "条石", "苍松", "老枝")):
            haze(mat, 90, 3280, (.55, .70, .85, 1))
        if mat.name.startswith("林冠"):
            tree = mat.node_tree
            bsdf = next(n for n in tree.nodes if n.type == 'BSDF_PRINCIPLED')
            location = node(tree, "ShaderNodeTexCoord", -1050, -590)
            noise = node(tree, "ShaderNodeTexNoise", -810, -590)
            tree.links.new(location.outputs["Object"], noise.inputs["Vector"])
            noise.inputs["Scale"].default_value = 1.21
            noise.inputs["Detail"].default_value = 4.7
            noise.inputs["Roughness"].default_value = .86
            bump = node(tree, "ShaderNodeBump", -340, -580)
            bump.inputs["Strength"].default_value = .81
            bump.inputs["Distance"].default_value = .72
            tree.links.new(noise.outputs["Fac"], bump.inputs["Height"])
            tree.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
        if mat.name.startswith(("山体", "远山")):
            tree = mat.node_tree
            bsdf = next(n for n in tree.nodes if n.type == 'BSDF_PRINCIPLED')
            location = node(tree, "ShaderNodeTexCoord", -1050, -590)
            detail = node(tree, "ShaderNodeTexNoise", -810, -590)
            tree.links.new(location.outputs["Object"], detail.inputs["Vector"])
            detail.inputs["Scale"].default_value = .095
            detail.inputs["Detail"].default_value = 5.3
            detail.inputs["Roughness"].default_value = .65
            bump = node(tree, "ShaderNodeBump", -340, -580)
            bump.inputs["Strength"].default_value = .69
            bump.inputs["Distance"].default_value = 1.82
            tree.links.new(detail.outputs["Fac"], bump.inputs["Height"])
            tree.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
            if mat.name.startswith("远山"):
                ramp = node(tree, "ShaderNodeValToRGB", -519, 420)
                ramp.color_ramp.elements[0].position = .21
                ramp.color_ramp.elements[1].position = .77
                ramp.color_ramp.elements[0].color = (.017, .037, .018, 1.)
                ramp.color_ramp.elements[1].color = (.147, .157, .109, 1.)
                tree.links.new(detail.outputs["Fac"], ramp.inputs["Fac"])
                tree.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])


def daylight(scene):
    scene.world = bpy.data.worlds.new("张家界 · 午后")
    tree = scene.world.node_tree
    tree.nodes.clear()
    output = node(tree, "ShaderNodeOutputWorld", 360, 0)
    sky = node(tree, "ShaderNodeTexSky", -380, 0, "高山大气")
    env = node(tree, "ShaderNodeBackground", 0, 0)
    altitude = math.radians(32)
    azimuth = math.radians(226)
    sky.sky_type = 'MULTIPLE_SCATTERING'
    sky.altitude = 1000
    sky.sun_disc = False
    sky.sun_elevation = altitude
    sky.sun_rotation = azimuth
    sky.aerosol_density = 1.02
    env.inputs["Strength"].default_value = .286
    tree.links.new(sky.outputs[0], env.inputs[0])
    tree.links.new(env.outputs[0], output.inputs[0])
    sun = bpy.data.lights.new("日光", 'SUN')
    sun.energy = 4.15
    sun.color = (1, .887, .765)
    sun.angle = math.radians(1.19)
    light = bpy.data.objects.new("日光", sun)
    scene.collection.objects.link(light)
    direction = Vector((math.cos(altitude)*math.sin(azimuth),
                        math.cos(altitude)*math.cos(azimuth), math.sin(altitude)))
    light.location = direction * 1220
    light.rotation_euler = (-direction).to_track_quat('-Z', 'Y').to_euler()
    # Diffuse skylight bouncing between the narrow walls of the gorge.
    for i, (x, y, z) in enumerate([(311, -965, -432), (422, -825, -441),
                                   (881, -622, -461), (1283, -512, -478),
                                   (1535, -463, -485), (1529, -561, -470),
                                   (2432, -68, -512), (2327, 589, -512)]):
        panel = bpy.data.lights.new("谷地天光", 'AREA')
        panel.energy = 3800
        panel.shape = 'DISK'
        panel.size = 30
        panel.color = (.942, .958, 1.)
        panel.use_shadow = False
        lamp = bpy.data.objects.new("谷地天光 " + str(i+1), panel)
        lamp.location = (x+4, y, z+16)
        scene.collection.objects.link(lamp)


def render_settings(scene, args):
    scene.render.engine = 'CYCLES'
    cycles = scene.cycles
    prefs = bpy.context.preferences.addons['cycles'].preferences
    for backend in ('OPTIX', 'CUDA', 'METAL', 'HIP', 'ONEAPI'):
        try:
            prefs.compute_device_type = backend
            prefs.get_devices()
        except (TypeError, RuntimeError):
            continue
        if any(d.type == backend for d in prefs.devices):
            for device in prefs.devices:
                device.use = device.type == backend
            cycles.device = 'GPU'
            break
    cycles.samples = args.samples
    cycles.use_denoising = True
    cycles.use_adaptive_sampling = True
    cycles.adaptive_threshold = .045
    cycles.max_bounces = 5
    cycles.diffuse_bounces = 2
    cycles.glossy_bounces = 3
    cycles.transparent_max_bounces = 12
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
    scene.view_settings.exposure = .32
    scene.render.resolution_x = args.width
    scene.render.resolution_y = round(args.width * 9/16)
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "JPEG"
    scene.render.image_settings.quality = 95
    scene.render.filepath = "//" + args.glb.stem + ".jpg"
    for screen in bpy.data.screens:
        for area in screen.areas:
            for space in area.spaces:
                # Do not store the workstation's home folder in the Shading
                # workspace file browser, even in the unused directory buffer.
                if space.type == 'FILE_BROWSER' and space.params:
                    space.params.directory = b"//" + b"./" * 250
                    space.params.directory = b"//"
            if area.type != "VIEW_3D":
                continue
            space = area.spaces.active
            space.clip_end = 60000
            space.clip_start = .08
            space.camera = scene.camera
            space.overlay.show_overlays = False
            space.region_3d.view_perspective = 'CAMERA'
            space.shading.type = 'MATERIAL'
            space.shading.use_scene_lights = True
            space.shading.use_scene_world = True


def main():
    args = options()
    scene = load_model(args.glb)
    mountains(scene, args.terrain)
    cloud_sea(scene)
    surface_details()
    daylight(scene)
    render_settings(scene, args)
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.view_layer.objects.active = scene.camera
    bpy.ops.file.pack_all()
    for image in bpy.data.images:
        if image.source == 'FILE' and not image.packed_file:
            raise RuntimeError("Texture not packed: " + image.name)
        if image.packed_file:
            suffix = '.jpg' if image.file_format == 'JPEG' else '.png'
            image.filepath_raw = "//textures/" + image.name + suffix
            for entry in image.packed_files:
                entry.filepath = image.filepath_raw
    if not args.preview_only:
        bpy.context.preferences.filepaths.save_version = 0
        bpy.ops.wm.save_as_mainfile(filepath=str((args.out / args.glb.name).with_suffix('.blend').resolve()),
                                    compress=True, relative_remap=False)
    scene.render.filepath = str((args.out / args.glb.name).with_suffix('.jpg').resolve())
    bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    main()
