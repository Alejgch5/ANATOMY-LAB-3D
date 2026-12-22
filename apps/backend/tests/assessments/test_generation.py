"""Generación de preguntas desde el contenido publicado (ADR 0040). Datos FICTICIOS."""

import random

import pytest
from django.db.models import Q

from apps.anatomy.models import PublishedRelationship, PublishedStructure
from apps.assessments.generation import (
    RELATION_TEMPLATES,
    Content,
    Scope,
    generate,
    review_status,
)
from apps.assessments.normalize import accepted_key, matches, normalize
from apps.core.editorial import AcademicStatus
from tests.assessments.factories import make_lab

pytestmark = pytest.mark.django_db
ALL = ("SYSTEM", "REGION", "RELATION", "IDENTIFY_3D", "SPOTTER")


@pytest.fixture
def lab(editor, reviewer):
    return make_lab(editor, reviewer)


def content(lab, **scope) -> Content:
    defaults = {
        "kinds": ALL,
        "asset_id": str(lab.model.pk),
        "asset_title": lab.model.title,
        "fictitious": True,
    }
    return Content(Scope(**{**defaults, **scope}))


def template(kind: str, asks: str):
    return next(item for item in RELATION_TEMPLATES[kind] if item.asks == asks)


def relation(lab, source: str, kind: str, target: str):
    # Las relaciones simétricas se guardan con el origen de identificador menor (ADR 0014).
    published = PublishedRelationship.objects.get(
        Q(source=lab[source], target=lab[target]) | Q(source=lab[target], target=lab[source]),
        relationship_type_id=kind,
    )
    return next(item for item in content(lab).relations if item.id == str(published.pk))


def option_ids(question, lab) -> set[str]:
    by_name = {lab[key].published.name_es: lab.id(key) for key in lab.structures}
    return {by_name[option["label"]["es"]] for option in question.options}


def correct_label(question) -> str:
    chosen = question.answer_key["options"][0]
    return next(option["label"]["es"] for option in question.options if option["id"] == chosen)


# --- Normalización del spotter ---------------------------------------------------------------


def test_normalization_ignores_case_accents_signs_and_leading_articles() -> None:
    assert normalize("  El Músculo  bíceps-braquial. ") == "musculo biceps braquial"
    assert normalize("The Ulna") == "ulna"
    assert normalize("la") == ""


def test_side_words_are_ignored_only_when_no_accepted_name_has_them() -> None:
    plain = accepted_key(["Ovario", "Ovary"])
    sided = accepted_key(["Arteria coronaria izquierda", "Left coronary artery"])

    assert plain["strip_sides"] is True
    assert matches("ovario izquierdo", plain)
    assert matches("LEFT OVARY", plain)
    assert sided["strip_sides"] is False
    assert matches("arteria coronaria izquierda", sided)
    assert not matches("arteria coronaria derecha", sided)
    assert not matches("arteria coronaria", sided)
    assert not matches("", plain)


# --- Contenido y alcance ------------------------------------------------------------------------


def test_only_content_of_the_same_kind_is_loaded(lab) -> None:
    assert len(content(lab).structures) == len(lab.structures)
    assert content(lab, fictitious=False).structures == {}


def test_content_returned_for_correction_is_not_asked(lab) -> None:
    PublishedStructure.objects.filter(structure=lab["muscle_arm"]).update(
        academic_status=AcademicStatus.CHANGES_REQUESTED
    )
    loaded = content(lab)

    assert lab.id("muscle_arm") not in loaded.structures
    assert all(lab.id("muscle_arm") not in (item.source, item.target) for item in loaded.relations)


def test_scope_filters_by_system_and_by_region_with_subregions(lab) -> None:
    by_system = content(lab, system_codes=("skeletal",))
    by_region = content(lab, region_codes=("upper-limb",))

    assert {by_system.structures[pk].type for pk in by_system.in_scope} == {"BONE"}
    assert lab.id("nerve_hand") in by_region.in_scope  # mano ⊂ miembro superior
    assert lab.id("nerve_thigh") not in by_region.in_scope
    assert lab.id("nerve_nowhere") not in by_region.in_scope


def test_generation_is_reproducible_with_the_same_seed(lab) -> None:
    scope = Scope(
        kinds=ALL, asset_id=str(lab.model.pk), asset_title=lab.model.title, fictitious=True
    )
    first = generate(scope, 8, random.Random(42))
    second = generate(scope, 8, random.Random(42))

    assert [(q.kind, q.subject, q.options) for q in first] == [
        (q.kind, q.subject, q.options) for q in second
    ]
    assert len({question.subject for question in first}) == len(first)
    assert {question.kind for question in first} == set(ALL)


def test_kinds_without_questions_give_way_to_the_others(lab) -> None:
    questions = content(lab, kinds=("IDENTIFY_3D",), asset_id=None).questions(5, random.Random(1))

    assert questions == []
    questions = content(lab, kinds=("IDENTIFY_3D", "SYSTEM"), asset_id=None).questions(
        5, random.Random(1)
    )
    assert {question.kind for question in questions} == {"SYSTEM"}
    assert len(questions) == 5


# --- Sistema y región ------------------------------------------------------------------------


def test_system_question_offers_the_published_system_and_three_others(lab) -> None:
    question = content(lab).system_question(lab.id("bone_arm"), random.Random(3))

    assert question.prompt["es"] == "¿A qué sistema pertenece «[FICTICIO] bone_arm»?"
    assert len(question.options) == 4
    assert correct_label(question) == "Sistema óseo"
    assert question.feedback["correct_options"] == question.answer_key["options"]
    assert question.feedback["explanation"]["es"].endswith("pertenece a: Sistema óseo.")
    assert question.academic_status == AcademicStatus.NOT_APPLICABLE


def test_region_distractors_are_not_the_region_its_ancestors_or_subregions(lab) -> None:
    loaded = content(lab)
    for seed in range(20):
        question = loaded.region_question(lab.id("nerve_arm"), random.Random(seed))
        labels = {option["label"]["es"] for option in question.options}

        assert correct_label(question) == "Brazo"
        assert "Miembro superior" not in labels
        assert len(labels) == 4
    assert loaded.region_question(lab.id("nerve_nowhere"), random.Random(0)) is None


# --- Relaciones -------------------------------------------------------------------------------


def test_relation_distractors_never_share_the_region_of_the_structure_asked(lab) -> None:
    loaded = content(lab)
    item = relation(lab, "nerve_arm", "INNERVATES", "muscle_arm")
    for seed in range(20):
        question = loaded.relation_question(
            item, template("INNERVATES", "source"), random.Random(seed)
        )
        offered = option_ids(question, lab)

        assert question.prompt["es"] == "¿Qué nervio inerva «[FICTICIO] muscle_arm»?"
        assert correct_label(question) == "[FICTICIO] nerve_arm"
        # Ni el brazo, ni su antepasado (miembro superior), ni nervios sin región.
        assert not offered & {
            lab.id("nerve_arm_branch"),
            lab.id("nerve_limb"),
            lab.id("nerve_nowhere"),
        }
        assert question.feedback["explanation"]["es"] == (
            "Relación publicada: «[FICTICIO] nerve_arm» inerva «[FICTICIO] muscle_arm»."
        )
        assert question.feedback["structures"][1]["id"] == lab.id("nerve_arm")


def test_other_correct_answers_are_never_distractors(lab) -> None:
    loaded = content(lab)
    item = relation(lab, "nerve_forearm", "INNERVATES", "muscle_forearm")
    for seed in range(20):
        question = loaded.relation_question(
            item, template("INNERVATES", "source"), random.Random(seed)
        )
        # nerve_hand también inerva muscle_forearm (y está en otra región: la mano).
        assert lab.id("nerve_hand") not in option_ids(question, lab)


def test_branch_questions_exclude_the_whole_chain(lab) -> None:
    loaded = content(lab)
    item = relation(lab, "nerve_arm_branch", "BRANCH_OF", "nerve_arm")

    correct = loaded.correct_answers("BRANCH_OF", lab.id("nerve_arm_branch"), "target")
    question = loaded.relation_question(item, template("BRANCH_OF", "target"), random.Random(5))

    assert correct == {lab.id("nerve_arm"), lab.id("nerve_limb")}
    assert question.prompt["es"] == "¿De qué nervio es rama «[FICTICIO] nerve_arm_branch»?"
    assert lab.id("nerve_limb") not in option_ids(question, lab)


def test_symmetric_relations_are_asked_from_both_ends(lab) -> None:
    loaded = content(lab)
    item = relation(lab, "bone_arm", "ARTICULATES_WITH", "bone_forearm")
    names = {lab.id(key): f"[FICTICIO] {key}" for key in ("bone_arm", "bone_forearm")}

    for asks, subject, answer in (
        ("target", item.source, item.target),
        ("source", item.target, item.source),
    ):
        question = loaded.relation_question(
            item, template("ARTICULATES_WITH", asks), random.Random(1)
        )
        assert question.prompt["es"] == f"¿Con qué hueso se articula «{names[subject]}»?"
        assert correct_label(question) == names[answer]


def test_relations_without_enough_safe_distractors_are_skipped(lab) -> None:
    loaded = content(lab)
    # Origen de un músculo del brazo: valen los huesos del antebrazo, el muslo, la pierna y la
    # cabeza (cuatro), no el del brazo (es la respuesta).
    origin = relation(lab, "muscle_arm", "ORIGINATES_FROM", "bone_arm")
    assert loaded.relation_question(origin, template("ORIGINATES_FROM", "target"), random.Random(0))
    # Sin la región de la estructura preguntada no hay forma de comprobar los distractores.
    PublishedStructure.objects.filter(structure=lab["muscle_head"]).update(region_codes=[])
    loaded = content(lab)
    head = relation(lab, "nerve_head", "INNERVATES", "muscle_head")
    assert (
        loaded.relation_question(head, template("INNERVATES", "source"), random.Random(0)) is None
    )


# --- Modelo 3D --------------------------------------------------------------------------------


def test_identification_accepts_the_structure_and_its_modelled_parts(lab) -> None:
    loaded = content(lab)

    question = loaded.identify_question(lab.id("muscle_arm"), random.Random(0))

    assert question.prompt["es"] == "Señala «[FICTICIO] muscle_arm» en el modelo 3D."
    assert question.answer_key == {"structure_ids": [lab.id("muscle_arm")]}
    assert loaded.identify_question(lab.id("nerve_arm"), random.Random(0)) is None
    assert loaded.identify_question(lab.id("organ"), random.Random(0)) is None
    assert loaded.modelled_parts(lab.id("organ")) == [lab.id("organ"), lab.id("organ_part")]


def test_spotter_accepts_published_names_and_synonyms_but_not_obsolete_ones(lab) -> None:
    question = content(lab).spotter_question(lab.id("muscle_arm"), random.Random(0))

    assert question.highlight == [lab.id("muscle_arm")]
    assert question.feedback["accepted_names"] == {
        "es": ["[FICTICIO] muscle_arm", "[FICTICIO] Músculo del brazo"],
        "en": ["[FICTITIOUS] muscle_arm"],
    }
    assert matches("ficticio músculo del brazo", question.answer_key)
    assert matches("FICTITIOUS muscle arm", question.answer_key)
    assert not matches("ficticio nombre antiguo", question.answer_key)


def test_sources_come_from_the_relationship_or_the_card(lab) -> None:
    questions = content(lab).questions(10, random.Random(9))

    assert all(question.feedback["sources"] for question in questions)
    first = questions[0].feedback["sources"][0]
    assert set(first) == {"title", "citation", "locator", "scope", "url"}
    assert first["title"].startswith("[FICTICIO]")


def test_review_status_is_the_most_demanding_one() -> None:
    assert review_status(["NOT_APPLICABLE"]) == "NOT_APPLICABLE"
    assert review_status(["APPROVED", "APPROVED"]) == "APPROVED"
    assert review_status(["APPROVED", "PENDING"]) == "PENDING"
    assert review_status([]) == "PENDING"
