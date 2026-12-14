"""Casos de uso de procedencia, activos 3D y mapeo de nodos.

- Solo SYSTEM_ADMIN aprueba un registro de procedencia (paso 10 de la sección 14).
- Un activo solo se aprueba con procedencia aprobada que permita el uso comercial.
- Retirar una procedencia retira todos sus activos.
- El manifiesto solo incluye mapeos verificados hacia estructuras publicadas.
"""

from typing import Any

from django.conf import settings
from django.db import transaction
from django.utils import timezone
from django.utils.translation import gettext as _

from apps.accounts.roles import RoleCode
from apps.anatomy.models import PublishedStructure
from apps.anatomy.services.editorial import is_editor
from apps.core import audit
from apps.core.models import AuditAction

from .choices import AssetStatus, MappingStatus, ProvenanceStatus
from .models import AnatomicalAsset, AssetStructureMapping, ProvenanceRecord

MANIFEST_VERSION = 1


class AssetError(Exception):
    def __init__(self, messages: list[str]):
        super().__init__("; ".join(messages))
        self.messages = messages


def _is_system_admin(user: Any) -> bool:
    return bool(user and user.is_authenticated and user.has_role(RoleCode.SYSTEM_ADMIN))


def _require(condition: bool, message: str) -> None:
    if not condition:
        raise AssetError([message])


def _fictitious_guard(obj: Any) -> None:
    if obj.is_fictitious and not settings.ANATOMY_ALLOW_FICTITIOUS_CONTENT:
        raise AssetError([_("Fictitious data cannot be approved in this environment.")])


def _transition(obj: Any, user: Any, previous: str, note: str = "") -> None:
    audit.record(
        user,
        AuditAction.TRANSITION,
        obj,
        changes={"from": previous, "to": obj.status, "note": note},
    )


# --- Procedencia ------------------------------------------------------------------------------


def approve_provenance(record: ProvenanceRecord, user: Any, note: str = "") -> ProvenanceRecord:
    _require(_is_system_admin(user), _("Only a system administrator can approve material."))
    with transaction.atomic():
        record = ProvenanceRecord.objects.select_for_update().get(pk=record.pk)
        _require(
            record.status == ProvenanceStatus.EVALUATING,
            _("Only records under evaluation can be approved."),
        )
        errors = record.approval_errors()
        if errors:
            raise AssetError(errors)
        _fictitious_guard(record)
        previous = record.status
        record.status = ProvenanceStatus.APPROVED
        record.status_reason = note
        record.approved_by, record.approved_at = user, timezone.now()
        record.save()
        _transition(record, user, previous, note)
    return record


def reject_provenance(record: ProvenanceRecord, user: Any, reason: str) -> ProvenanceRecord:
    _require(_is_system_admin(user), _("Only a system administrator can reject material."))
    _require(bool(reason.strip()), _("Explain the reason in the note."))
    with transaction.atomic():
        record = ProvenanceRecord.objects.select_for_update().get(pk=record.pk)
        _require(
            record.status == ProvenanceStatus.EVALUATING,
            _("Only records under evaluation can be rejected."),
        )
        previous = record.status
        record.status = ProvenanceStatus.REJECTED
        record.status_reason = reason.strip()
        record.save()
        _transition(record, user, previous, record.status_reason)
    return record


def withdraw_provenance(record: ProvenanceRecord, user: Any, reason: str) -> ProvenanceRecord:
    """Retira material aprobado (p. ej., por un problema de licencia) y sus activos."""
    _require(_is_system_admin(user), _("Only a system administrator can withdraw material."))
    _require(bool(reason.strip()), _("Explain the reason in the note."))
    with transaction.atomic():
        record = ProvenanceRecord.objects.select_for_update().get(pk=record.pk)
        _require(
            record.status == ProvenanceStatus.APPROVED,
            _("Only approved records can be withdrawn."),
        )
        previous = record.status
        record.status = ProvenanceStatus.WITHDRAWN
        record.status_reason = reason.strip()
        record.save()
        _transition(record, user, previous, record.status_reason)
        for asset in record.assets.exclude(status=AssetStatus.RETIRED):
            asset_previous = asset.status
            asset.status = AssetStatus.RETIRED
            asset.save(update_fields=["status", "updated_at"])
            _transition(asset, user, asset_previous, record.status_reason)
    return record


# --- Activos y mapeo ------------------------------------------------------------------------


def approve_asset(asset: AnatomicalAsset, user: Any) -> AnatomicalAsset:
    _require(is_editor(user), _("Only anatomy editors can approve assets."))
    with transaction.atomic():
        asset = AnatomicalAsset.objects.select_for_update().get(pk=asset.pk)
        _require(asset.status == AssetStatus.PROPOSED, _("Only proposed assets can be approved."))
        errors = asset.approval_errors()
        if errors:
            raise AssetError(errors)
        _fictitious_guard(asset)
        previous = asset.status
        asset.status = AssetStatus.APPROVED
        asset.approved_by, asset.approved_at = user, timezone.now()
        asset.save()
        _transition(asset, user, previous)
    return asset


def retire_asset(asset: AnatomicalAsset, user: Any, reason: str) -> AnatomicalAsset:
    _require(is_editor(user), _("Only anatomy editors can retire assets."))
    _require(bool(reason.strip()), _("Explain the reason in the note."))
    with transaction.atomic():
        asset = AnatomicalAsset.objects.select_for_update().get(pk=asset.pk)
        _require(asset.status != AssetStatus.RETIRED, _("The asset is already retired."))
        previous = asset.status
        asset.status = AssetStatus.RETIRED
        asset.save()
        _transition(asset, user, previous, reason.strip())
    return asset


def set_mapping_status(
    mapping: AssetStructureMapping, user: Any, status: str, note: str = ""
) -> AssetStructureMapping:
    """Verifica o rechaza la correspondencia nodo ↔ estructura (paso 6 de la sección 17)."""
    _require(is_editor(user), _("Only anatomy editors can review node mappings."))
    _require(
        status in (MappingStatus.VERIFIED, MappingStatus.REJECTED),
        _("Unknown mapping status."),
    )
    with transaction.atomic():
        mapping = AssetStructureMapping.objects.select_for_update().get(pk=mapping.pk)
        _require(
            mapping.asset.status != AssetStatus.RETIRED,
            _("The mappings of a retired asset cannot be reviewed."),
        )
        previous = mapping.status
        mapping.status = status
        mapping.verified_by, mapping.verified_at = user, timezone.now()
        if note:
            mapping.notes = note
        mapping.save()
        _transition(mapping, user, previous, note)
    return mapping


# --- Manifiesto ---------------------------------------------------------------------------


def build_manifest(asset: AnatomicalAsset) -> dict[str, Any]:
    """Manifiesto del visor: nodos verificados que apuntan a estructuras publicadas.

    Un nodo sin entrada en el manifiesto no es seleccionable (docs/3D_ENGINE.md).
    """
    mappings = (
        asset.mappings.filter(status=MappingStatus.VERIFIED, structure__is_live=True)
        .select_related("structure")
        .order_by("node_name")
    )
    published = {
        item.structure_id: item
        for item in PublishedStructure.objects.filter(
            structure_id__in=[mapping.structure_id for mapping in mappings]
        )
    }
    files = list(asset.files.all())
    provenance = asset.provenance
    return {
        "manifest_version": MANIFEST_VERSION,
        "asset": {
            "id": str(asset.id),
            "title": asset.title,
            "version": asset.version,
            "region": asset.region_id,
            "layer": asset.layer or None,
            "lods": sorted({file.lod for file in files}),
            "files": [
                {
                    "lod": file.lod,
                    "format": file.file_format,
                    "url": file.url,
                    "size_bytes": file.size_bytes,
                    "checksum_sha256": file.checksum_sha256 or None,
                    "compression": file.compression or None,
                }
                for file in files
            ],
        },
        "provenance": {
            "code": provenance.code,
            "license": provenance.license_label,
            "license_url": provenance.license_url or None,
            "attribution": provenance.attribution_text,
        },
        "nodes": [
            {
                "node": mapping.node_name,
                "structure_id": str(mapping.structure_id),
                "structure_code": published[mapping.structure_id].code,
                "structure_version": published[mapping.structure_id].version,
                "name": {
                    "es": published[mapping.structure_id].name_es,
                    "en": published[mapping.structure_id].name_en,
                    "la": published[mapping.structure_id].name_la,
                },
                "type": published[mapping.structure_id].structure_type,
                "layer": published[mapping.structure_id].layer or None,
                "laterality": mapping.laterality,
                "systems": published[mapping.structure_id].system_codes,
                "regions": published[mapping.structure_id].region_codes,
            }
            for mapping in mappings
            if mapping.structure_id in published
        ],
        "is_fictitious": asset.is_fictitious,
    }
