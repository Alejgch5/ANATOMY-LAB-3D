"""Edición real desde la administración: formularios con tablas en línea y acciones."""

from typing import Any

import pytest
from django.test import Client

from apps.anatomy.models import AnatomicalStructure, ContentReport
from apps.assets.choices import AssetStatus, Laterality, MappingStatus
from apps.assets.models import AssetStructureMapping
from apps.assets.services import approve_asset, approve_provenance, set_mapping_status
from apps.core.models import AuditAction, AuditLog
from tests.assets.factories import make_asset, make_provenance

from .factories import make_structure, publish

pytestmark = pytest.mark.django_db
ADMIN = "/admin"


def client_for(user) -> Client:
    client = Client()
    client.force_login(user)
    return client


def formset(data: dict[str, Any], prefix: str, rows: list[dict[str, Any]], initial: int) -> None:
    data.update(
        {
            f"{prefix}-TOTAL_FORMS": str(len(rows)),
            f"{prefix}-INITIAL_FORMS": str(initial),
            f"{prefix}-MIN_NUM_FORMS": "0",
            f"{prefix}-MAX_NUM_FORMS": "1000",
        }
    )
    for index, row in enumerate(rows):
        data.update({f"{prefix}-{index}-{key}": value for key, value in row.items()})


def structure_form(structure: AnatomicalStructure, extra_names: list[dict]) -> dict[str, Any]:
    """Datos del formulario de cambio tal como los enviaría el navegador."""
    data: dict[str, Any] = {
        "structure_type": structure.structure_type,
        "layer": structure.layer,
        "precision_level": str(structure.precision_level),
        "is_fictitious": "on",
        "description_es": structure.description_es,
    }
    names = [
        {
            "id": str(name.pk),
            "structure": str(structure.pk),
            "language": name.language,
            "name_type": name.name_type,
            "text": name.text,
        }
        for name in structure.names.order_by("language", "name_type", "text")
    ]
    formset(data, "names", names + extra_names, initial=len(names))
    systems = [
        {
            "id": str(link.pk),
            "structure": str(structure.pk),
            "system": link.system_id,
            "is_primary": "on",
        }
        for link in structure.system_links.all()
    ]
    formset(data, "system_links", systems, initial=len(systems))
    citations = [
        {"id": str(item.pk), "structure": str(structure.pk), "source": str(item.source_id)}
        for item in structure.citations.all()
    ]
    formset(data, "citations", citations, initial=len(citations))
    for prefix in ("region_links", "parent_links", "external_ids", "landmarks", "variants"):
        formset(data, prefix, [], initial=0)
    formset(data, "muscledetail", [], initial=0)
    return data


def test_drafts_are_edited_with_their_inlines_and_audited(editor) -> None:
    structure = make_structure("Músculo para editar")
    synonym = {
        "structure": str(structure.pk),
        "language": "es",
        "name_type": "SYNONYM",
        "text": "[FICTICIO] Sinónimo",
    }

    response = client_for(editor).post(
        f"{ADMIN}/anatomy/anatomicalstructure/{structure.pk}/change/",
        structure_form(structure, [synonym]),
    )

    assert response.status_code == 302, response.content.decode()[:3000]
    assert structure.names.filter(text="[FICTICIO] Sinónimo").exists()
    created = AuditLog.objects.filter(
        action=AuditAction.CREATE, target_type="anatomy.structurename"
    )
    assert created.count() == 1


def test_deleting_a_draft_from_the_admin_is_audited(editor) -> None:
    structure = make_structure()

    response = client_for(editor).post(
        f"{ADMIN}/anatomy/anatomicalstructure/{structure.pk}/delete/", {"post": "yes"}
    )

    assert response.status_code == 302
    assert not AnatomicalStructure.objects.filter(pk=structure.pk).exists()
    assert AuditLog.objects.filter(action=AuditAction.DELETE, target_id=str(structure.pk)).exists()


def test_assets_are_approved_and_retired_from_their_page(editor, superuser) -> None:
    asset = make_asset(approve_provenance(make_provenance(), superuser))
    client = client_for(editor)
    base = f"{ADMIN}/assets/anatomicalasset/{asset.pk}"

    page = client.get(f"{base}/change/").content.decode()
    assert f"{base}/action/approve/" in page
    client.post(f"{base}/action/approve/", {"note": ""})
    asset.refresh_from_db()
    assert asset.status == AssetStatus.APPROVED

    client.post(f"{base}/action/retire/", {"note": "Sustituido por una versión nueva."})
    asset.refresh_from_db()
    assert asset.status == AssetStatus.RETIRED


def test_changing_a_mapping_invalidates_its_verification(editor, superuser) -> None:
    asset = approve_asset(make_asset(approve_provenance(make_provenance(), superuser)), editor)
    structure = make_structure()
    mapping = AssetStructureMapping.objects.create(
        asset=asset, node_name="nodo", structure=structure
    )
    set_mapping_status(mapping, editor, MappingStatus.VERIFIED)

    response = client_for(editor).post(
        f"{ADMIN}/assets/assetstructuremapping/{mapping.pk}/change/",
        {
            "asset": str(asset.pk),
            "node_name": "nodo",
            "structure": str(structure.pk),
            "laterality": Laterality.LEFT,
            "notes": "",
        },
    )

    assert response.status_code == 302, response.content.decode()[:2000]
    mapping.refresh_from_db()
    assert mapping.status == MappingStatus.PENDING
    assert mapping.verified_by is None


def test_resolving_a_report_records_who_resolved_it(editor, reviewer, student) -> None:
    structure = publish(make_structure(), editor, reviewer)
    report = ContentReport.objects.create(
        reporter=student, structure=structure, category="TERMINOLOGY", message="Error ficticio."
    )

    response = client_for(editor).post(
        f"{ADMIN}/anatomy/contentreport/{report.pk}/change/",
        {"status": "RESOLVED", "resolution_note": "Corregido en la versión 2."},
    )

    assert response.status_code == 302, response.content.decode()[:2000]
    report.refresh_from_db()
    assert report.resolved_by == editor
    assert report.resolved_at is not None
