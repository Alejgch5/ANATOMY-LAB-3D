"""Lectura de la estructura de un GLB (solo su bloque JSON) para la curación del HRA (ADR 0039).

De cada nodo se guarda su nombre, sus antepasados, si tiene malla, el centro de su caja en
coordenadas del mundo y sus triángulos. El centro sale de los mínimos y máximos que glTF exige en
el accesor POSITION de cada primitiva (transformados con la matriz del mundo del nodo): no hace
falta leer la geometría. El archivo se comprueba con su suma SHA-256 antes de analizarlo.
"""

import json
import math
import struct
from dataclasses import dataclass
from pathlib import Path

from ..fma.owl import sha256_of

GLB_MAGIC = b"glTF"
JSON_CHUNK = 0x4E4F534A
TRIANGLES = 4

Matrix = tuple[float, ...]  # 16 valores por columnas, como glTF
IDENTITY: Matrix = (1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0)


class GlbError(Exception):
    """El archivo no es el verificado o no es un GLB válido."""


@dataclass(frozen=True)
class GlbNode:
    name: str
    path: tuple[str, ...]  # antepasados, de la raíz al padre
    has_mesh: bool
    center: tuple[float, float, float] | None
    triangles: int
    # Caja en X del mundo (de los ocho vértices de la caja local transformados).
    x_range: tuple[float, float] | None = None


def multiply(a: Matrix, b: Matrix) -> Matrix:
    """``a · b`` con matrices 4x4 guardadas por columnas."""
    return tuple(
        sum(a[row + 4 * k] * b[k + 4 * column] for k in range(4))
        for column in range(4)
        for row in range(4)
    )


def local_matrix(node: dict) -> Matrix:
    if "matrix" in node:
        return tuple(float(v) for v in node["matrix"])
    tx, ty, tz = node.get("translation", (0.0, 0.0, 0.0))
    qx, qy, qz, qw = node.get("rotation", (0.0, 0.0, 0.0, 1.0))
    sx, sy, sz = node.get("scale", (1.0, 1.0, 1.0))
    rotation = (
        1 - 2 * (qy * qy + qz * qz),
        2 * (qx * qy + qz * qw),
        2 * (qx * qz - qy * qw),
        0.0,
        2 * (qx * qy - qz * qw),
        1 - 2 * (qx * qx + qz * qz),
        2 * (qy * qz + qx * qw),
        0.0,
        2 * (qx * qz + qy * qw),
        2 * (qy * qz - qx * qw),
        1 - 2 * (qx * qx + qy * qy),
        0.0,
        0.0,
        0.0,
        0.0,
        1.0,
    )
    scale = (sx, 0.0, 0.0, 0.0, 0.0, sy, 0.0, 0.0, 0.0, 0.0, sz, 0.0, 0.0, 0.0, 0.0, 1.0)
    translation = (1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, tx, ty, tz, 1.0)
    return multiply(translation, multiply(rotation, scale))


def transform_point(m: Matrix, point: tuple[float, float, float]) -> tuple[float, float, float]:
    x, y, z = point
    return (
        m[0] * x + m[4] * y + m[8] * z + m[12],
        m[1] * x + m[5] * y + m[9] * z + m[13],
        m[2] * x + m[6] * y + m[10] * z + m[14],
    )


def read_json_chunk(path: Path) -> dict:
    with path.open("rb") as handle:
        header = handle.read(12)
        if len(header) != 12 or header[:4] != GLB_MAGIC:
            raise GlbError(f"{path.name} no es un GLB.")
        length, chunk_type = struct.unpack("<II", handle.read(8))
        if chunk_type != JSON_CHUNK:
            raise GlbError(f"{path.name}: el primer bloque no es JSON.")
        return json.loads(handle.read(length).decode("utf-8"))


def read_glb_nodes(path: Path, expected_sha256: str) -> list[GlbNode]:
    """Nodos de la escena por defecto, en orden de recorrido, tras comprobar la suma."""
    try:
        actual = sha256_of(path)
    except OSError as exc:
        raise GlbError(f"No se puede leer {path}: {exc}") from exc
    if actual != expected_sha256:
        raise GlbError(
            f"{path.name}: la suma SHA-256 no coincide con la verificada "
            f"({actual} ≠ {expected_sha256})."
        )
    gltf = read_json_chunk(path)
    nodes = gltf.get("nodes", [])
    meshes = gltf.get("meshes", [])
    accessors = gltf.get("accessors", [])
    scene = gltf["scenes"][gltf.get("scene", 0)]
    result: list[GlbNode] = []

    def mesh_box(index: int):
        low = [math.inf] * 3
        high = [-math.inf] * 3
        triangles = 0
        for primitive in meshes[index]["primitives"]:
            if primitive.get("mode", TRIANGLES) != TRIANGLES:
                raise GlbError(f"Malla {index}: primitiva que no es de triángulos.")
            position = accessors[primitive["attributes"]["POSITION"]]
            for axis in range(3):
                low[axis] = min(low[axis], position["min"][axis])
                high[axis] = max(high[axis], position["max"][axis])
            indices = primitive.get("indices")
            count = accessors[indices]["count"] if indices is not None else position["count"]
            triangles += count // 3
        return low, high, triangles

    def walk(index: int, path: tuple[str, ...], parent: Matrix) -> None:
        node = nodes[index]
        name = node.get("name", "")
        world = multiply(parent, local_matrix(node))
        center = None
        x_range = None
        triangles = 0
        if "mesh" in node:
            low, high, triangles = mesh_box(node["mesh"])
            local_center = tuple((low[axis] + high[axis]) / 2 for axis in range(3))
            center = tuple(round(v, 6) for v in transform_point(world, local_center))
            xs = [
                transform_point(world, (cx, cy, cz))[0]
                for cx in (low[0], high[0])
                for cy in (low[1], high[1])
                for cz in (low[2], high[2])
            ]
            x_range = (round(min(xs), 6), round(max(xs), 6))
        result.append(GlbNode(name, path, "mesh" in node, center, triangles, x_range))
        for child in node.get("children", []):
            walk(child, (*path, name), world)

    for root in scene["nodes"]:
        walk(root, (), IDENTITY)
    names = [node.name for node in result]
    if len(set(names)) != len(names):
        raise GlbError("Hay nodos con el mismo nombre: no servirían de identificador estable.")
    return result
