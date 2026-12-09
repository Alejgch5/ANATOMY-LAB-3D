"""Procedencia y activos FICTICIOS para las pruebas (dominio reservado example.com)."""

from itertools import count
from typing import Any

from apps.assets.choices import MaterialType, TriState
from apps.assets.models import AnatomicalAsset, AssetFile, ProvenanceRecord

_sequence = count(1)


def make_provenance(**overrides: Any) -> ProvenanceRecord:
    data = {
        "material": "[FICTICIO] Modelo de prueba",
        "material_type": MaterialType.MODEL_3D,
        "author": "Autoría Ficticia",
        "source_url": "https://example.com/modelo-ficticio",
        "license_name": "Licencia ficticia de prueba",
        "license_url": "https://example.com/licencia-ficticia",
        "attribution_text": "[FICTICIO] Atribución de prueba",
        "modifications": "Ninguna.",
        "commercial_use": TriState.YES,
        "share_alike": TriState.NO,
        "redistribution": TriState.YES,
        "material_version": "1.0",
        "is_fictitious": True,
    }
    data.update(overrides)
    return ProvenanceRecord.objects.create(**data)


def make_asset(provenance: ProvenanceRecord, *, with_file: bool = True, **overrides: Any):
    data = {
        "title": f"[FICTICIO] Activo de prueba {next(_sequence)}",
        "region_id": "upper-limb",
        "layer": "MUSCLES",
        "provenance": provenance,
        "is_fictitious": True,
    }
    data.update(overrides)
    asset = AnatomicalAsset.objects.create(**data)
    if with_file:
        AssetFile.objects.create(
            asset=asset, storage_key="ficticio/upper-limb/v1/muscles-high.glb", size_bytes=1024
        )
    return asset
