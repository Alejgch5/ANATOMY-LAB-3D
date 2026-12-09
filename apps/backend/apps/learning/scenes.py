"""Escenas del visor en las actividades didácticas (ADR 0030).

Una escena describe qué muestra el visor en un paso. Todas las claves son opcionales::

    {
        "view": "ANTERIOR",               # vista de la cámara (CameraView)
        "focus": ["<uuid>", ...],         # estructuras que encuadra la cámara
        "select": ["<uuid>", ...],        # selección (la ficha muestra la primera)
        "hide": ["<uuid>", ...],          # estructuras ocultas
        "isolate": {"ids": ["<uuid>"], "mode": "hide" | "ghost"},
        "dissection_level": 0,            # capas retiradas por el control de disección
        "labels": "none" | "selection" | "all",
    }

Aquí solo se comprueba la forma. Que las estructuras estén en el modelo 3D de la actividad
se comprueba al enviarla a revisión (validation.py); el visor vuelve a sanear la escena al
recibirla (packages/viewer-core, sanitizeScene).
"""

import uuid
from typing import Any

from django.utils.translation import gettext as _

from .choices import CameraView

ID_LISTS = ("focus", "select", "hide")
SCENE_KEYS = frozenset({*ID_LISTS, "view", "isolate", "dissection_level", "labels"})
ISOLATION_MODES = ("hide", "ghost")
LABEL_MODES = ("none", "selection", "all")
MAX_IDS = 100
MAX_DISSECTION_LEVEL = 20


def _is_uuid(value: Any) -> bool:
    try:
        uuid.UUID(str(value))
    except (TypeError, ValueError, AttributeError):
        return False
    return isinstance(value, str)


def _id_list_errors(name: str, value: Any) -> list[str]:
    if not isinstance(value, list) or not all(_is_uuid(item) for item in value):
        return [_("“%(key)s” must be a list of structure identifiers.") % {"key": name}]
    if len(value) > MAX_IDS:
        return [_("“%(key)s” admits at most %(max)d structures.") % {"key": name, "max": MAX_IDS}]
    return []


def scene_shape_errors(scene: Any) -> list[str]:
    """Errores de forma de una escena (lista vacía si es válida o no hay escena)."""
    if scene is None:
        return []
    if not isinstance(scene, dict):
        return [_("The scene must be a JSON object.")]
    errors = []
    unknown = sorted(set(scene) - SCENE_KEYS)
    if unknown:
        errors.append(_("Unknown scene keys: %(keys)s.") % {"keys": ", ".join(unknown)})
    view = scene.get("view")
    if view is not None and view not in CameraView.values:
        errors.append(_("Unknown camera view: %(view)s.") % {"view": view})
    for name in ID_LISTS:
        if name in scene:
            errors.extend(_id_list_errors(name, scene[name]))
    isolate = scene.get("isolate")
    if isolate is not None:
        if not isinstance(isolate, dict) or set(isolate) - {"ids", "mode"}:
            errors.append(_("“isolate” must be an object with “ids” and “mode”."))
        else:
            errors.extend(_id_list_errors("isolate.ids", isolate.get("ids", [])))
            if isolate.get("mode", "hide") not in ISOLATION_MODES:
                errors.append(_("The isolation mode must be “hide” or “ghost”."))
    level = scene.get("dissection_level")
    if level is not None and (
        isinstance(level, bool)
        or not isinstance(level, int)
        or not 0 <= level <= MAX_DISSECTION_LEVEL
    ):
        errors.append(
            _("“dissection_level” must be a whole number from 0 to %(max)d.")
            % {"max": MAX_DISSECTION_LEVEL}
        )
    labels = scene.get("labels")
    if labels is not None and labels not in LABEL_MODES:
        errors.append(_("“labels” must be “none”, “selection” or “all”."))
    return errors


def scene_structure_ids(scene: dict[str, Any] | None) -> set[str]:
    """Identificadores de estructura que menciona una escena (ya validada)."""
    if not scene:
        return set()
    ids = {str(value) for name in ID_LISTS for value in scene.get(name, [])}
    ids.update(str(value) for value in (scene.get("isolate") or {}).get("ids", []))
    return ids


def _unique(values: list[str]) -> list[str]:
    return list(dict.fromkeys(str(uuid.UUID(value)) for value in values))


def normalize_scene(scene: dict[str, Any] | None) -> dict[str, Any] | None:
    """Escena con identificadores canónicos, sin duplicados ni claves vacías."""
    if not scene:
        return None
    result: dict[str, Any] = {}
    if scene.get("view"):
        result["view"] = scene["view"]
    for name in ID_LISTS:
        values = _unique(scene.get(name, []))
        if values:
            result[name] = values
    isolate = scene.get("isolate")
    if isolate and isolate.get("ids"):
        result["isolate"] = {"ids": _unique(isolate["ids"]), "mode": isolate.get("mode", "hide")}
    if scene.get("dissection_level") is not None:
        result["dissection_level"] = scene["dissection_level"]
    if scene.get("labels"):
        result["labels"] = scene["labels"]
    return result or None
