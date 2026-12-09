"""Fuentes citadas en una instantánea publicada (función pura: la usan las proyecciones y
las migraciones)."""

from typing import Any


def snapshot_source_ids(snapshot: dict[str, Any]) -> list[str]:
    """Fuentes de una instantánea: sus citas y, en las estructuras, las de su terminología."""
    ids = []
    for entry in [*snapshot.get("citations", []), *snapshot.get("terminology", [])]:
        source = entry.get("source") if "source" in entry else None
        if isinstance(source, dict) and source.get("id"):
            ids.append(source["id"])
        elif entry.get("id") and "citation" in entry:  # citas de actividades (fuente plana)
            ids.append(entry["id"])
    return list(dict.fromkeys(ids))
