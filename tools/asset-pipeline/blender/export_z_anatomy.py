"""Exporta la geometría del modelo de Z-Anatomy para tools/asset-pipeline (ADR 0038).

Uso (Blender 4.0.2; ``-Y`` impide que se ejecuten los scripts que trae el archivo):

    blender -b -Y --factory-startup Startup.blend \
        --python tools/asset-pipeline/blender/export_z_anatomy.py -- <carpeta de salida>

Startup.blend está dentro de Z-Anatomy.zip, en la revisión fijada en
apps/backend/apps/anatomy/zanatomy/source.py. Para cada objeto de malla o de curva (sin los
auxiliares de las etiquetas, con sufijo ``.j``, ``.i`` o ``.g``) escribe su geometría evaluada
en coordenadas del mundo: las curvas, con el grosor que les da Z-Anatomy, quedan como tubos.

- ``geometry.bin``: por objeto, sus vértices (float32 x, y, z) y sus triángulos (int32), en
  little-endian, uno tras otro.
- ``index.json``: por objeto, su nombre, tipo, colecciones, desplazamiento en el binario, número
  de vértices y triángulos, materiales y propiedades.

Qué objetos entran en el modelo lo decide después ``python manage.py curate_z_anatomy``.
"""
import json
import re
import sys

from array import array

import bpy

out_dir = sys.argv[sys.argv.index("--") + 1]
AUXILIARY = re.compile(r"\.(j|i|g)$")


def include_all(layer_collection):
    layer_collection.exclude = False
    layer_collection.hide_viewport = False
    for child in layer_collection.children:
        include_all(child)


def plain(value):
    if isinstance(value, (str, int, float, bool)):
        return value
    try:
        return value.to_dict()
    except AttributeError:
        return str(value)


for view_layer in bpy.context.scene.view_layers:
    include_all(view_layer.layer_collection)
for obj in bpy.data.objects:
    obj.hide_viewport = False
    obj.hide_set(False)
bpy.context.view_layer.update()
depsgraph = bpy.context.evaluated_depsgraph_get()

index = []
skipped = []
with open(f"{out_dir}/geometry.bin", "wb") as handle:
    for obj in bpy.data.objects:
        if obj.type not in ("MESH", "CURVE") or AUXILIARY.search(obj.name):
            continue
        evaluated = obj.evaluated_get(depsgraph)
        mesh = evaluated.to_mesh()
        if mesh is None or len(mesh.vertices) == 0:
            skipped.append(obj.name)
            evaluated.to_mesh_clear()
            continue
        mesh.transform(obj.matrix_world)
        mesh.calc_loop_triangles()
        coords = array("f", bytes(4 * 3 * len(mesh.vertices)))
        mesh.vertices.foreach_get("co", coords)
        triangles = array("i", bytes(4 * 3 * len(mesh.loop_triangles)))
        mesh.loop_triangles.foreach_get("vertices", triangles)
        offset = handle.tell()
        handle.write(coords.tobytes())
        handle.write(triangles.tobytes())
        materials = [m for m in obj.data.materials if m] if hasattr(obj.data, "materials") else []
        entry = {
            "name": obj.name,
            "type": obj.type,
            "collections": [c.name for c in obj.users_collection],
            "offset": offset,
            "vertices": len(mesh.vertices),
            "triangles": len(mesh.loop_triangles),
            "materials": [{"name": m.name, "color": list(m.diffuse_color)} for m in materials],
            "properties": {key: plain(obj[key]) for key in obj.keys() if not key.startswith("_")},
        }
        if obj.type == "CURVE":
            entry["bevel_depth"] = obj.data.bevel_depth
        index.append(entry)
        evaluated.to_mesh_clear()

with open(f"{out_dir}/index.json", "w", encoding="utf-8") as handle:
    json.dump({"objects": index, "empty": skipped}, handle)
print("exportados:", len(index), "vacíos:", len(skipped))
