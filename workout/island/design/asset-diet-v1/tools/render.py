"""Render one native-size frame per input, using Blender 5.2 and its native glTF importer."""
import argparse
import base64
import json
import math
import struct
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

HERE = Path(__file__).resolve().parent
ISLAND = HERE.parents[2]
SELECTIONS = {
    1: ("slide_straight", .51), 2: ("kick_power", .49), 3: ("v11/keeper_dive_left", .55),
    5: ("throw_in_release", .52), 7: ("shot_volley", .55), 11: ("block_two_hands", .48),
    15: ("kick", .51), 16: ("shoot", .49), 17: ("basket_cut_left", .46)
}


def parts(raw):
    length, = struct.unpack_from("<I", raw, 12)
    return json.loads(raw[20:20+length]), bytearray(raw[28+length:])


def glb(doc, body):
    header = json.dumps(doc, separators=(",", ":")).encode()
    header += b" " * (-len(header) % 4)
    body += bytes(-len(body) % 4)
    size = 28 + len(header) + len(body)
    return struct.pack("<4sIII4s", b"glTF", 2, size, len(header), b"JSON") + header + struct.pack("<I4s", len(body), b"BIN\0") + body


def frame_data(rank, data):
    name, phase = SELECTIONS[rank]
    if "profiles" in data:
        clip = data["clips"][name]
        at = round(phase * (clip["frames"] - 1))
        bones = data["bones"]
        size = len(bones) * 8
        quat = base64.b64decode(clip["quat"])
        rot = {bone: [v / 32767 for v in struct.unpack_from("<4h", quat, at*size+i*8)]
               for i, bone in enumerate(bones)}
        offset = [v / 10000 for v in struct.unpack_from("<3h", base64.b64decode(clip["hips"]), at*6)]
        if offset[1] > 0:
            offset[1] *= (clip.get("jumpScale") or {}).get("guard", 1)
    else:
        if "/" in name:
            lib, key = name.split("/")
            clip = data["libraries"][lib][key]
        else:
            clip = data["states"][name]
        frame = min(clip["keyframes"], key=lambda frame: abs(frame["time"] - phase))
        rot, offset = frame["rotations"], frame.get("hipsOffsetMeters", [0,0,0])
    return rot, offset


def posed_model(rank, data):
    # Make a one-second constant clip on the existing canonical18 review body.
    doc, body = parts((ISLAND / "assets/hoops-tall/guard.glb").read_bytes())
    rot, offset = frame_data(rank, data)

    def accessor(values, shape, count):
        view = len(doc["bufferViews"])
        doc["bufferViews"].append(dict(buffer=0, byteOffset=len(body), byteLength=4*len(values)))
        body.extend(struct.pack("<" + "f"*len(values), *values))
        item = dict(bufferView=view, componentType=5126, count=count, type=shape)
        if shape == "SCALAR":
            item.update(min=[0], max=[1])
        doc["accessors"].append(item)
        return len(doc["accessors"]) - 1

    times = accessor([0,1], "SCALAR", 2)
    samplers, channels = [], []
    for i, node in enumerate(doc["nodes"]):
        bone = node.get("name")
        tracks = []
        if bone in rot:
            q = rot[bone]
            norm = math.sqrt(sum(v*v for v in q))
            tracks.append(("rotation", [v/norm for v in q], "VEC4"))
        if bone == "Hips":
            tracks.append(("translation", [v+w for v,w in zip(node["translation"],offset)], "VEC3"))
        for key, value, shape in tracks:
            channels.append(dict(sampler=len(samplers), target=dict(node=i, path=key)))
            samplers.append(dict(input=times, output=accessor(value*2,shape,2), interpolation="LINEAR"))
    doc["animations"] = [dict(name="Review", samplers=samplers, channels=channels)]
    doc["buffers"][0]["byteLength"] = len(body)
    return glb(doc, body)


def load(rank, path, raw, scratch):
    if path.endswith(".json"):
        raw = posed_model(rank, json.loads(raw))
    else:
        doc, body = parts(raw)
        # Preserve the runtime atlas redirect and make external resources accessible in temp.
        for img in doc.get("images", []):
            uri = img.get("uri")
            if uri and not uri.startswith("data:"):
                target = (ISLAND / path).parent / uri
                if uri.endswith("athlete-atlas.png"):
                    target = ISLAND / "assets/athlete-body-v22/textures/athlete-atlas.png"
                mime = "image/jpeg" if target.suffix == ".jpg" else "image/png"
                img["uri"] = "data:"+mime+";base64,"+base64.b64encode(target.read_bytes()).decode()
        # Capture the authored static model in bind pose. Never apply third-party motion.
        doc.pop("animations", None)
        raw = glb(doc, body)
    model = scratch / f"stage-{rank:02d}.glb"
    model.write_bytes(raw)
    result = bpy.ops.import_scene.gltf(filepath=str(model), import_pack_images=True)
    if "FINISHED" not in result:
        raise RuntimeError(f"Import failed: {path}")
    bpy.context.scene.frame_set(1)


def aim(obj, where):
    obj.rotation_euler = (where-obj.location).to_track_quat("-Z", "Y").to_euler()


def render(rank, row, side, scratch):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    suffix = Path(row["path"]).suffix
    raw = (scratch / f"{rank:02d}.{side}{suffix}").read_bytes()
    load(rank, row["path"], raw, scratch)
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 16
    scene.cycles.seed = 23
    scene.cycles.use_denoising = True
    scene.render.threads_mode = "FIXED"
    scene.render.threads = 6
    scene.world = bpy.data.worlds.new("Neutral studio")
    scene.world.use_nodes = True
    sky = scene.world.node_tree.nodes.get("Background")
    sky.inputs[0].default_value = (.28,.32,.39,1)
    sky.inputs[1].default_value = .8
    scene.view_settings.view_transform = "Standard"
    meshes = [obj for obj in scene.objects if obj.type == "MESH"]
    # The shared athlete stores two superimposed levels plus a ball as source meshes.
    if rank == 6:
        for obj in meshes:
            if "LOD1" in obj.name.upper() or "ball" in obj.name.lower():
                obj.hide_render = True
    deps = bpy.context.evaluated_depsgraph_get()
    points = []
    for obj in meshes:
        if obj.hide_render:
            continue
        evaluated = obj.evaluated_get(deps)
        points.extend(evaluated.matrix_world @ v.co for v in evaluated.data.vertices)
    if not points:
        raise RuntimeError(f"No visible geometry: {row['path']}")
    landscape = rank in (8,26)
    w,h = (800,512) if landscape else (512,640)
    direction = Vector((.55,-1,.73 if landscape else .16)).normalized()
    scene.render.resolution_x, scene.render.resolution_y = w,h
    scene.render.resolution_percentage = 100
    bpy.ops.object.camera_add()
    cam = bpy.context.object
    cam.rotation_euler = (-direction).to_track_quat("-Z","Y").to_euler()
    axes = cam.rotation_euler.to_matrix()
    local = [axes.transposed() @ p for p in points]
    lo = Vector([min(p[i] for p in local) for i in range(3)])
    hi = Vector([max(p[i] for p in local) for i in range(3)])
    center = axes @ ((lo+hi)/2)
    span = max(hi.x-lo.x,(hi.y-lo.y)*w/h)
    scale = span * max(1,h/w) * 1.12
    cam.data.type = "ORTHO"
    cam.data.ortho_scale = scale
    cam.data.clip_end = 15*scale
    cam.location = center + direction*scale*3
    scene.camera = cam
    for xyz, energy in [((1,-2,2.4),80), ((-2,-.5,1.2),38)]:
        bpy.ops.object.light_add(type="AREA",location=center+Vector(xyz)*scale)
        lamp = bpy.context.object
        lamp.data.energy = energy*scale**2
        lamp.data.shape = "DISK"
        lamp.data.size = 1.5*scale
        aim(lamp,center)
    scene.render.image_settings.file_format = "PNG"
    # Frame the rendered silhouette. Armature helpers and transparent atlas cards can
    # extend beyond the visible body and distort a vertex-only camera fit.
    matte = scratch / f"matte-{rank:02d}.png"
    scene.render.film_transparent = True
    scene.render.resolution_percentage = 25
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.filepath = str(matte)
    bpy.ops.render.render(write_still=True)
    preview = bpy.data.images.load(str(matte), check_existing=False)
    pw, ph = preview.size
    pixels = np.empty(pw*ph*4, dtype=np.float32)
    preview.pixels.foreach_get(pixels)
    yy, xx = np.where(pixels.reshape(ph,pw,4)[:,:,3] > .10)
    bpy.data.images.remove(preview)
    if len(xx) < 12:
        raise ValueError(f"Empty silhouette: {row['path']}")
    width, height = scale*w/max(w,h), scale*h/max(w,h)
    cam.location += axes @ Vector((((xx.max()+xx.min()+1)/(2*pw)-.5)*width,
                                   ((yy.max()+yy.min()+1)/(2*ph)-.5)*height, 0))
    cam.data.ortho_scale *= 1.12*max((xx.max()-xx.min()+1)/pw, (yy.max()-yy.min()+1)/ph)
    scene.render.film_transparent = False
    scene.render.resolution_percentage = 100
    scene.render.image_settings.color_mode = "RGB"
    scene.render.filepath = str(scratch / f"{rank:02d}.{side}.png")
    bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("scratch",type=Path)
    parser.add_argument("ranks",type=int,nargs="*")
    args = parser.parse_args(sys.argv[sys.argv.index("--")+1:])
    rows = json.loads((HERE.parent/"verification/sizes.json").read_bytes())
    for row in rows:
        rank = row["rank"]
        if args.ranks and rank not in args.ranks:
            continue
        for side in ("before", "after"):
            render(rank, row, side, args.scratch)
