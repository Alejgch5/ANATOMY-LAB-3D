"""API pública del módulo anatómico: solo contenido publicado, filtros, ficha y relaciones."""

from unittest import mock

import pytest
from django.conf import settings
from rest_framework.throttling import ScopedRateThrottle

from apps.anatomy.choices import NameLanguage, NameType
from apps.anatomy.models import (
    AnatomicalLandmark,
    AnatomicalVariant,
    ContentReport,
    StructureHierarchy,
    StructureRegion,
)
from apps.anatomy.services.editorial import apply_transition
from apps.core.editorial import EditorialAction as A

from .factories import make_relationship, make_structure, publish

pytestmark = pytest.mark.django_db

BASE = "/api/v1/anatomy"


@pytest.fixture
def published(editor, reviewer):
    """Pequeña red ficticia publicada: nervio → músculo, dos huesos articulados."""
    nerve = publish(
        make_structure("Nervio Ácido", structure_type="NERVE", system="peripheral-nervous"),
        editor,
        reviewer,
    )
    muscle = make_structure("Músculo Ejemplo")
    StructureRegion.objects.create(structure=muscle, region_id="arm", is_primary=True)
    muscle = publish(muscle, editor, reviewer)
    bone_a = publish(
        make_structure("Hueso A", structure_type="BONE", system="skeletal"), editor, reviewer
    )
    bone_b = publish(
        make_structure("Hueso B", structure_type="BONE", system="skeletal"), editor, reviewer
    )
    innervation = publish(
        make_relationship(nerve, muscle, "INNERVATES", modality="MOTOR"), editor, reviewer
    )
    joint = publish(make_relationship(bone_a, bone_b, "ARTICULATES_WITH"), editor, reviewer)
    draft = make_structure("Borrador oculto")
    return {
        "nerve": nerve,
        "muscle": muscle,
        "bone_a": bone_a,
        "bone_b": bone_b,
        "innervation": innervation,
        "joint": joint,
        "draft": draft,
    }


# --- Catálogos ------------------------------------------------------------------------------


def test_catalogs_are_public_and_count_published_structures(bare_client, published) -> None:
    systems = bare_client.get(f"{BASE}/systems/").json()
    assert len(systems) == 15
    muscular = next(item for item in systems if item["code"] == "muscular")
    assert muscular["name"] == {"es": "Sistema muscular", "en": "Muscular system", "la": ""}
    assert muscular["structure_count"] == 1  # el borrador no cuenta

    regions = bare_client.get(f"{BASE}/regions/").json()
    arm = next(item for item in regions if item["code"] == "arm")
    assert arm["parent"] == "upper-limb"
    assert arm["structure_count"] == 1

    assert len(bare_client.get(f"{BASE}/disciplines/").json()) == 13
    types = bare_client.get(f"{BASE}/relationship-types/").json()
    innervates = next(item for item in types if item["code"] == "INNERVATES")
    assert innervates["inverse_code"] == "INNERVATED_BY"
    assert innervates["allowed_modalities"] == [
        "MOTOR",
        "PARASYMPATHETIC",
        "SENSORY",
        "SYMPATHETIC",
    ]


def test_region_totals_include_subregions_without_duplicates(
    bare_client, published, editor, reviewer
) -> None:
    # Una estructura en dos subregiones del miembro superior cuenta una sola vez en él.
    shared = make_structure("Compartida")
    StructureRegion.objects.create(structure=shared, region_id="arm", is_primary=True)
    StructureRegion.objects.create(structure=shared, region_id="forearm")
    publish(shared, editor, reviewer)

    regions = {item["code"]: item for item in bare_client.get(f"{BASE}/regions/").json()}

    assert regions["upper-limb"]["structure_count"] == 0
    assert regions["upper-limb"]["total_structure_count"] == 2
    assert regions["arm"]["total_structure_count"] == 2
    assert regions["forearm"]["structure_count"] == 1
    assert regions["forearm"]["total_structure_count"] == 1
    assert regions["lower-limb"]["total_structure_count"] == 0


# --- Listado y filtros ----------------------------------------------------------------------


def codes(response) -> set[str]:
    return {item["code"] for item in response.json()["results"]}


def test_structure_list_only_shows_published_content(bare_client, published) -> None:
    response = bare_client.get(f"{BASE}/structures/")

    assert response.status_code == 200
    body = response.json()
    assert body["count"] == 4
    assert published["draft"].code not in codes(response)
    item = next(item for item in body["results"] if item["code"] == published["muscle"].code)
    assert item["name"]["es"] == "[FICTICIO] Músculo Ejemplo"
    assert item["layer"] == "MUSCLES"
    assert item["is_fictitious"] is True


def test_structure_filters(bare_client, published) -> None:
    nerve, muscle = published["nerve"].code, published["muscle"].code

    assert codes(bare_client.get(f"{BASE}/structures/?type=NERVE&type=MUSCLE")) == {nerve, muscle}
    assert codes(bare_client.get(f"{BASE}/structures/?system=peripheral-nervous")) == {nerve}
    # La región incluye sus subregiones: el músculo está en «brazo».
    assert codes(bare_client.get(f"{BASE}/structures/?region=upper-limb")) == {muscle}
    assert codes(bare_client.get(f"{BASE}/structures/?code={muscle.lower()}")) == {muscle}


def test_search_tolerates_typos_in_long_terms(bare_client, published) -> None:
    nerve = published["nerve"].code

    assert codes(bare_client.get(f"{BASE}/structures/?search=nervo")) == {nerve}
    # Con menos de cuatro letras solo vale el texto exacto: «nrv» no encuentra «nervio».
    assert codes(bare_client.get(f"{BASE}/structures/?search=nrv")) == set()
    assert codes(bare_client.get(f"{BASE}/structures/?search=zzzzzz")) == set()


def test_search_orders_by_relevance_unless_another_order_is_requested(
    bare_client, published, editor, reviewer
) -> None:
    # Alfabéticamente, «Abductor del nervio» va antes que «Nervio Ácido».
    longer = publish(make_structure("Abductor del nervio"), editor, reviewer)
    nerve = published["nerve"]

    def ordered(query: str) -> list[str]:
        response = bare_client.get(f"{BASE}/structures/?{query}")
        return [item["code"] for item in response.json()["results"]]

    assert ordered("search=nervio") == [nerve.code, longer.code]
    assert ordered("search=nervio&ordering=name_es") == [longer.code, nerve.code]
    assert ordered("search=abductor nervio") == [longer.code]


def test_search_ignores_accents_case_and_term_order(bare_client, published) -> None:
    nerve, muscle = published["nerve"].code, published["muscle"].code

    assert codes(bare_client.get(f"{BASE}/structures/?search=ACIDO")) == {nerve}
    assert codes(bare_client.get(f"{BASE}/structures/?search=ejemplo músculo")) == {muscle}
    assert codes(bare_client.get(f"{BASE}/structures/?search=borrador")) == set()


def test_parent_filter_lists_published_children(bare_client, editor, reviewer, published) -> None:
    child = make_structure("Parte del músculo")
    StructureHierarchy.objects.create(parent=published["muscle"], child=child)
    publish(child, editor, reviewer)

    response = bare_client.get(f"{BASE}/structures/?parent={published['muscle'].pk}")

    assert codes(response) == {child.code}


# --- Ficha -----------------------------------------------------------------------------------


def test_card_contains_the_published_content(bare_client, editor, reviewer, published) -> None:
    structure = make_structure("Músculo con ficha")
    landmark = AnatomicalLandmark.objects.create(
        structure=structure, landmark_type="OTHER", name_es="Punto", name_en="Point"
    )
    variant = AnatomicalVariant.objects.create(
        structure=structure, title_es="Variante", description_es="Ficticia.", prevalence_percent=5
    )
    StructureHierarchy.objects.create(parent=published["muscle"], child=structure)
    structure = publish(structure, editor, reviewer)

    card = bare_client.get(f"{BASE}/structures/{structure.pk}/").json()

    assert card["code"] == structure.code
    assert card["names"]["es"]["preferred"] == "[FICTICIO] Músculo con ficha"
    assert card["names"]["en"]["preferred"] == "[FICTITIOUS] Músculo con ficha"
    assert card["landmarks"][0]["id"] == str(landmark.pk)
    assert card["variants"][0]["prevalence_percent"] == "5.00"
    assert set(card["details"] or {}) <= {"kind", "action"}  # solo campos de músculo
    assert card["variants"][0]["id"] == str(variant.pk)
    assert card["parents"][0]["code"] == published["muscle"].code
    assert card["citations"][0]["source"]["url"].startswith("https://example.com/")
    parent_card = bare_client.get(f"{BASE}/structures/{published['muscle'].pk}/").json()
    assert [child["code"] for child in parent_card["children"]] == [structure.code]


def test_drafts_and_revisions_never_reach_the_public_api(bare_client, editor, published) -> None:
    missing = bare_client.get(f"{BASE}/structures/{published['draft'].pk}/")
    assert missing.status_code == 404
    # Formato uniforme, traducido y sin nombres de modelos internos.
    assert missing.json() == {"code": "not_found", "detail": "No encontrado."}

    muscle = apply_transition(published["muscle"], A.REVISE, editor)
    name = muscle.names.get(language=NameLanguage.ES, name_type=NameType.PREFERRED)
    name.text = "[FICTICIO] Cambio sin revisar"
    name.save()

    card = bare_client.get(f"{BASE}/structures/{muscle.pk}/").json()
    assert card["names"]["es"]["preferred"] == "[FICTICIO] Músculo Ejemplo"


# --- Relaciones ------------------------------------------------------------------------------


def test_relations_are_shown_from_both_sides(bare_client, published) -> None:
    from_nerve = bare_client.get(f"{BASE}/structures/{published['nerve'].pk}/relations/").json()
    from_muscle = bare_client.get(f"{BASE}/structures/{published['muscle'].pk}/relations/").json()

    outgoing = from_nerve["results"][0]
    assert (outgoing["type"], outgoing["direction"]) == ("INNERVATES", "outgoing")
    assert outgoing["label"]["es"] == "inerva"
    assert outgoing["modality"] == "MOTOR"
    assert outgoing["related_structure"]["code"] == published["muscle"].code
    incoming = from_muscle["results"][0]
    assert (incoming["type"], incoming["direction"]) == ("INNERVATED_BY", "incoming")
    assert incoming["canonical_type"] == "INNERVATES"
    assert incoming["label"]["es"] == "inervado por"
    assert incoming["related_structure"]["code"] == published["nerve"].code


def test_symmetric_relations_and_filters(bare_client, published) -> None:
    url = f"{BASE}/structures/{published['bone_b'].pk}/relations/"

    relation = bare_client.get(url).json()["results"][0]
    assert (relation["type"], relation["direction"]) == ("ARTICULATES_WITH", "symmetric")
    assert bare_client.get(f"{url}?category=FUNCTIONAL").json()["count"] == 0
    muscle_url = f"{BASE}/structures/{published['muscle'].pk}/relations/"
    assert bare_client.get(f"{muscle_url}?type=INNERVATED_BY").json()["count"] == 1
    assert bare_client.get(f"{muscle_url}?direction=outgoing").json()["count"] == 0


def test_relations_with_an_unpublished_end_stay_hidden(
    bare_client, editor, reviewer, published
) -> None:
    hidden_target = make_structure("Músculo sin publicar")
    publish(make_relationship(published["nerve"], hidden_target, "INNERVATES"), editor, reviewer)

    response = bare_client.get(f"{BASE}/structures/{published['nerve'].pk}/relations/")

    assert response.json()["count"] == 1
    assert bare_client.get(f"{BASE}/structures/{hidden_target.pk}/relations/").status_code == 404


# --- Variantes ------------------------------------------------------------------------------


def test_variants_endpoint_lists_published_variants_with_their_citations(
    bare_client, editor, reviewer
) -> None:
    structure = make_structure("Músculo variable")
    variant = AnatomicalVariant.objects.create(
        structure=structure, title_es="Variante X", description_es="Ficticia."
    )
    structure.citations.create(source=structure.citations.first().source, variant=variant)
    publish(structure, editor, reviewer)

    response = bare_client.get(f"{BASE}/variants/?structure={structure.pk}")

    item = response.json()["results"][0]
    assert item["title"]["es"] == "Variante X"
    assert item["structure"]["code"] == structure.code
    assert len(item["citations"]) == 1
    assert bare_client.get(f"{BASE}/variants/?structure=no-es-uuid").json()["count"] == 0


# --- Reportes de errores --------------------------------------------------------------------


def report(client, target, **extra):
    payload = {
        "target_type": "STRUCTURE",
        "target_id": str(target.pk),
        "category": "TERMINOLOGY",
        "message": "El sinónimo parece incorrecto.",
        **extra,
    }
    return client.post(f"{BASE}/reports/", payload, format="json")


def test_reports_require_authentication(bare_client, published) -> None:
    assert report(bare_client, published["muscle"]).status_code == 401


def test_students_can_report_errors_in_published_content(api_client, student, published) -> None:
    api_client.force_authenticate(student)

    response = report(api_client, published["muscle"])

    assert response.status_code == 201
    assert response.json()["status"] == "OPEN"
    saved = ContentReport.objects.get()
    assert (saved.reporter, saved.structure) == (student, published["muscle"])


def test_reports_only_target_published_content(api_client, student, published) -> None:
    api_client.force_authenticate(student)

    response = report(api_client, published["draft"])
    assert response.status_code == 400
    assert "target_id" in response.json()["errors"]
    assert report(api_client, published["muscle"], message="   ").status_code == 400
    relation = report(
        api_client, published["innervation"], target_type="RELATIONSHIP", category="RELATIONSHIP"
    )
    assert relation.status_code == 201


def test_reports_are_rate_limited(api_client, student, published) -> None:
    api_client.force_authenticate(student)
    rates = {**settings.REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"], "reports": "2/hour"}

    with mock.patch.object(ScopedRateThrottle, "THROTTLE_RATES", rates):
        statuses = [report(api_client, published["muscle"]).status_code for _ in range(3)]

    assert statuses == [201, 201, 429]
