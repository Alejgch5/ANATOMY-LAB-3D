"""Generación de preguntas desde el contenido publicado (ADR 0040).

Cada pregunta sale de datos publicados y verificables, nunca de texto inventado:

- ``SYSTEM`` y ``REGION``: la clasificación publicada de la estructura (su ficha).
- ``RELATION``: una relación publicada (FMA 5.1.0 en el contenido real), en uno de sus sentidos.
- ``IDENTIFY_3D`` y ``SPOTTER``: los nodos con mapeo verificado del modelo 3D elegido.

Ningún distractor puede ser una respuesta correcta según los datos publicados ni estar
emparentado con una (parte, tipo, rama o tronco). En las relaciones, además, que una relación
falte en los datos no prueba que sea falsa, así que un distractor solo vale si su región no
coincide con la de la estructura preguntada (ni la contiene ni está dentro de ella): un nervio
del pie no inerva un músculo del brazo. Sin distractores suficientes, la pregunta no se genera.

El contenido devuelto para corrección por el revisor académico no se pregunta; el pendiente de
revisión sí, y la pregunta lo indica (ADR 0032).
"""

from __future__ import annotations

import random
from collections import defaultdict
from collections.abc import Callable, Iterable
from dataclasses import dataclass, field
from typing import Any

from apps.anatomy.choices import HierarchyType, NameType
from apps.anatomy.models import (
    AnatomicalRegion,
    AnatomicalSystem,
    PublishedHierarchyEdge,
    PublishedRelationship,
    PublishedStructure,
    PublishedTerm,
    RelationshipType,
)
from apps.assets.choices import MappingStatus
from apps.assets.models import AssetStructureMapping
from apps.core.editorial import AcademicStatus

from .choices import MODEL_KINDS, QuestionKind
from .normalize import accepted_key, normalize

DISTRACTORS = 3
OPTION_IDS = "abcdefgh"

# Tipos de estructura que pueden ser la respuesta de una pregunta de relación, con el nombre
# común que usa el enunciado («¿Qué nervio...?»). Los demás tipos (órganos, tejidos, espacios...)
# agrupan estructuras demasiado distintas para que sus distractores tengan sentido.
NOUNS: dict[str, dict[str, str]] = {
    "MUSCLE": {"es": "músculo", "en": "muscle"},
    "NERVE": {"es": "nervio", "en": "nerve"},
    "PLEXUS": {"es": "plexo", "en": "plexus"},
    "GANGLION": {"es": "ganglio", "en": "ganglion"},
    "BONE": {"es": "hueso", "en": "bone"},
    "CARTILAGE": {"es": "cartílago", "en": "cartilage"},
    "ARTERY": {"es": "arteria", "en": "artery"},
    "VEIN": {"es": "vena", "en": "vein"},
    "LIGAMENT": {"es": "ligamento", "en": "ligament"},
    "TENDON": {"es": "tendón", "en": "tendon"},
    "GLAND": {"es": "glándula", "en": "gland"},
    "FASCIA": {"es": "fascia", "en": "fascia"},
}


@dataclass(frozen=True)
class RelationTemplate:
    """Enunciado de una relación preguntada por uno de sus extremos.

    ``asks`` es el extremo que se responde: ``source`` (la estructura preguntada es el destino)
    o ``target`` (la estructura preguntada es el origen).
    """

    asks: str
    es: str
    en: str


RELATION_TEMPLATES: dict[str, tuple[RelationTemplate, ...]] = {
    "INNERVATES": (
        RelationTemplate(
            "source", "¿Qué {noun} inerva «{subject}»?", "Which {noun} innervates “{subject}”?"
        ),
        RelationTemplate(
            "target",
            "¿Qué {noun} recibe inervación de «{subject}»?",
            "Which {noun} is innervated by “{subject}”?",
        ),
    ),
    "SUPPLIES": (
        RelationTemplate(
            "source", "¿Qué {noun} irriga «{subject}»?", "Which {noun} supplies “{subject}”?"
        ),
        RelationTemplate(
            "target",
            "¿Qué {noun} recibe irrigación de «{subject}»?",
            "Which {noun} is supplied by “{subject}”?",
        ),
    ),
    "DRAINS_TO": (
        RelationTemplate(
            "target",
            "¿En qué {noun} drena «{subject}»?",
            "Into which {noun} does “{subject}” drain?",
        ),
        RelationTemplate(
            "source", "¿Qué {noun} drena en «{subject}»?", "Which {noun} drains into “{subject}”?"
        ),
    ),
    "BRANCH_OF": (
        RelationTemplate(
            "target",
            "¿De qué {noun} es rama «{subject}»?",
            "Which {noun} is “{subject}” a branch of?",
        ),
        RelationTemplate(
            "source",
            "¿Qué {noun} es rama de «{subject}»?",
            "Which {noun} is a branch of “{subject}”?",
        ),
    ),
    "ARTICULATES_WITH": (
        RelationTemplate(
            "target",
            "¿Con qué {noun} se articula «{subject}»?",
            "Which {noun} does “{subject}” articulate with?",
        ),
        RelationTemplate(
            "source",
            "¿Con qué {noun} se articula «{subject}»?",
            "Which {noun} does “{subject}” articulate with?",
        ),
    ),
    "ORIGINATES_FROM": (
        RelationTemplate(
            "target",
            "¿En qué {noun} se origina «{subject}»?",
            "From which {noun} does “{subject}” originate?",
        ),
        RelationTemplate(
            "source",
            "¿Qué {noun} se origina en «{subject}»?",
            "Which {noun} originates from “{subject}”?",
        ),
    ),
    "INSERTS_INTO": (
        RelationTemplate(
            "target",
            "¿En qué {noun} se inserta «{subject}»?",
            "Into which {noun} does “{subject}” insert?",
        ),
        RelationTemplate(
            "source",
            "¿Qué {noun} se inserta en «{subject}»?",
            "Which {noun} inserts into “{subject}”?",
        ),
    ),
}
# Relaciones que se encadenan: si A es rama de B y B es rama de C, A también sale de C.
TRANSITIVE = frozenset({"BRANCH_OF", "DRAINS_TO"})
SYMMETRIC = frozenset({"ARTICULATES_WITH"})


@dataclass(frozen=True)
class Scope:
    """Alcance de un intento. El contenido real y el ficticio no se mezclan nunca."""

    kinds: tuple[str, ...]
    system_codes: tuple[str, ...] = ()
    region_codes: tuple[str, ...] = ()
    asset_id: str | None = None
    asset_title: str = ""
    fictitious: bool = False


@dataclass(frozen=True)
class Structure:
    id: str
    code: str
    type: str
    name: dict[str, str]
    systems: tuple[str, ...]
    regions: tuple[str, ...]
    academic_status: str

    def ref(self) -> dict[str, Any]:
        return {"id": self.id, "code": self.code, "name": dict(self.name)}


@dataclass(frozen=True)
class Relation:
    id: str
    type: str
    source: str
    target: str
    academic_status: str


@dataclass
class Question:
    kind: str
    subject: str
    prompt: dict[str, str]
    answer_key: dict[str, Any]
    feedback: dict[str, Any]
    statuses: list[str]
    relation: str | None = None
    options: list[dict[str, Any]] = field(default_factory=list)
    highlight: list[str] = field(default_factory=list)
    # Clasificación publicada de la estructura preguntada (para las estadísticas).
    systems: tuple[str, ...] = ()
    regions: tuple[str, ...] = ()

    @property
    def academic_status(self) -> str:
        return review_status(self.statuses)


def review_status(statuses: Iterable[str]) -> str:
    """Estado de revisión de una pregunta: el más exigente de los datos de los que sale."""
    values = set(statuses)
    if values and values <= {AcademicStatus.NOT_APPLICABLE}:
        return AcademicStatus.NOT_APPLICABLE
    if values and values <= {AcademicStatus.APPROVED}:
        return AcademicStatus.APPROVED
    return AcademicStatus.PENDING


def _closure(start: Iterable[str], step: Callable[[str], Iterable[str]]) -> set[str]:
    """Todo lo alcanzable desde ``start`` siguiendo ``step`` (sin incluir el inicio)."""
    seen: set[str] = set()
    pending = list(start)
    while pending:
        for following in step(pending.pop()):
            if following not in seen:
                seen.add(following)
                pending.append(following)
    return seen


def _source_entry(citation: dict[str, Any]) -> dict[str, str]:
    source = citation.get("source") or {}
    url = source.get("url") or (f"https://doi.org/{source['doi']}" if source.get("doi") else "")
    return {
        "title": source.get("title", ""),
        "citation": source.get("citation", ""),
        "locator": citation.get("locator") or "",
        "scope": citation.get("scope") or "",
        "url": url,
    }


class Content:
    """Contenido publicado sobre el que se generan las preguntas de un intento."""

    def __init__(self, scope: Scope):
        self.scope = scope
        excluded = AcademicStatus.CHANGES_REQUESTED
        self.structures: dict[str, Structure] = {}
        rows = (
            PublishedStructure.objects.filter(is_fictitious=scope.fictitious)
            .exclude(academic_status=excluded)
            .order_by("code")
            .values_list(
                "structure_id",
                "code",
                "structure_type",
                "name_es",
                "name_en",
                "system_codes",
                "region_codes",
                "academic_status",
            )
        )
        for pk, code, kind, name_es, name_en, systems, regions, status in rows:
            self.structures[str(pk)] = Structure(
                id=str(pk),
                code=code,
                type=kind,
                name={"es": name_es, "en": name_en or name_es},
                systems=tuple(systems),
                regions=tuple(regions),
                academic_status=status,
            )
        self.by_type: dict[str, list[Structure]] = defaultdict(list)
        for structure in self.structures.values():
            self.by_type[structure.type].append(structure)

        self.systems = {
            code: {"es": name_es, "en": name_en}
            for code, name_es, name_en in AnatomicalSystem.objects.filter(is_active=True)
            .order_by("display_order", "code")
            .values_list("code", "name_es", "name_en")
        }
        self.regions: dict[str, dict[str, str]] = {}
        self.region_parent: dict[str, str | None] = {}
        self.region_children: dict[str, list[str]] = defaultdict(list)
        for code, parent, name_es, name_en in (
            AnatomicalRegion.objects.filter(is_active=True)
            .order_by("display_order", "code")
            .values_list("code", "parent_id", "name_es", "name_en")
        ):
            self.regions[code] = {"es": name_es, "en": name_en}
            self.region_parent[code] = parent
            if parent:
                self.region_children[parent].append(code)

        self.relations: list[Relation] = []
        self.forward: dict[tuple[str, str], set[str]] = defaultdict(set)
        self.backward: dict[tuple[str, str], set[str]] = defaultdict(set)
        self.ends: dict[tuple[str, str], set[str]] = defaultdict(set)
        for pk, kind, source, target, status in (
            PublishedRelationship.objects.filter(
                is_fictitious=scope.fictitious, relationship_type_id__in=RELATION_TEMPLATES
            )
            .exclude(academic_status=excluded)
            .order_by("relationship_id")
            .values_list(
                "relationship_id",
                "relationship_type_id",
                "source_id",
                "target_id",
                "academic_status",
            )
        ):
            relation = Relation(str(pk), kind, str(source), str(target), status)
            if relation.source in self.structures and relation.target in self.structures:
                self.relations.append(relation)
                self.forward[(kind, relation.source)].add(relation.target)
                self.backward[(kind, relation.target)].add(relation.source)
                self.ends[(kind, "source")].add(relation.source)
                self.ends[(kind, "target")].add(relation.target)
        self.labels = {
            code: {"es": label_es, "en": label_en}
            for code, label_es, label_en in RelationshipType.objects.filter(
                code__in=RELATION_TEMPLATES
            ).values_list("code", "label_es", "label_en")
        }

        self.parents: dict[str, set[str]] = defaultdict(set)
        self.children: dict[str, set[str]] = defaultdict(set)
        self.parts: dict[str, set[str]] = defaultdict(set)
        for child, parent, kind in PublishedHierarchyEdge.objects.values_list(
            "child_id", "parent_id", "hierarchy_type"
        ):
            child, parent = str(child), str(parent)
            if child in self.structures and parent in self.structures:
                self.parents[child].add(parent)
                self.children[parent].add(child)
                if kind == HierarchyType.PART_OF:
                    self.parts[parent].add(child)

        self.modelled: set[str] = set()
        if scope.asset_id:
            self.modelled = {
                str(pk)
                for pk in AssetStructureMapping.objects.filter(
                    asset_id=scope.asset_id,
                    status=MappingStatus.VERIFIED,
                    structure__is_live=True,
                ).values_list("structure_id", flat=True)
            } & set(self.structures)

        wanted_regions: set[str] = set()
        for code in scope.region_codes:
            wanted_regions |= self.region_descendants(code)
        wanted_systems = set(scope.system_codes)
        self.in_scope = [
            structure.id
            for structure in self.structures.values()
            if (not wanted_systems or wanted_systems & set(structure.systems))
            and (not wanted_regions or wanted_regions & set(structure.regions))
        ]
        self.in_scope_ids = set(self.in_scope)

    # --- Regiones ----------------------------------------------------------------------------

    def region_lineage(self, code: str) -> list[str]:
        """La región y sus antepasados, de la propia región a la raíz."""
        lineage: list[str] = []
        current: str | None = code
        while current and current not in lineage:
            lineage.append(current)
            current = self.region_parent.get(current)
        return lineage

    def region_descendants(self, code: str) -> set[str]:
        return {code} | _closure([code], lambda region: self.region_children.get(region, ()))

    def region_family(self, codes: Iterable[str]) -> set[str]:
        """Regiones que coinciden con alguna de ``codes``: ellas, sus antepasados y subregiones."""
        family: set[str] = set()
        for code in codes:
            family |= set(self.region_lineage(code)) | self.region_descendants(code)
        return family

    def region_root(self, code: str) -> str:
        return self.region_lineage(code)[-1]

    # --- Parentescos ---------------------------------------------------------------------------

    def kin(self, ids: set[str]) -> set[str]:
        """Antepasados y descendientes por la jerarquía (parte de, tipo de) y por las ramas."""
        up = _closure(
            ids,
            lambda pk: self.parents.get(pk, set()) | self.forward.get(("BRANCH_OF", pk), set()),
        )
        down = _closure(
            ids,
            lambda pk: self.children.get(pk, set()) | self.backward.get(("BRANCH_OF", pk), set()),
        )
        return up | down

    def modelled_parts(self, pk: str) -> list[str]:
        """La estructura y sus partes que tienen nodos en el modelo (para resaltar o señalar)."""
        parts = _closure([pk], lambda current: self.parts.get(current, ())) & self.modelled
        return [pk, *sorted(parts, key=lambda part: self.structures[part].code)]

    def correct_answers(self, kind: str, subject: str, asks: str) -> set[str]:
        """Todas las respuestas correctas según los datos publicados."""
        if kind in SYMMETRIC:
            return self.forward.get((kind, subject), set()) | self.backward.get(
                (kind, subject), set()
            )
        graph = self.forward if asks == "target" else self.backward

        def step(pk: str) -> set[str]:
            return graph.get((kind, pk), set())

        return _closure([subject], step) if kind in TRANSITIVE else set(step(subject))

    def role(self, kind: str, asks: str) -> set[str]:
        """Estructuras que aparecen en ese extremo de alguna relación de ese tipo."""
        if kind in SYMMETRIC:
            return self.ends[(kind, "source")] | self.ends[(kind, "target")]
        return self.ends[(kind, asks)]

    # --- Construcción de preguntas -------------------------------------------------------------

    @staticmethod
    def _pick(tiers: Iterable[list[Any]], rng: random.Random, label=None) -> list[Any] | None:
        """Tres distractores, por orden de preferencia de los grupos, sin etiquetas repetidas."""
        chosen: list[Any] = []
        labels: set[str] = set()
        for tier in tiers:
            candidates = list(tier)
            rng.shuffle(candidates)
            for candidate in candidates:
                key = normalize(label(candidate)) if label else candidate
                if key in labels:
                    continue
                labels.add(key)
                chosen.append(candidate)
                if len(chosen) == DISTRACTORS:
                    return chosen
        return None

    @staticmethod
    def _options(
        correct: tuple[str, dict[str, str]],
        distractors: list[tuple[str, dict[str, str]]],
        rng: random.Random,
    ) -> tuple[list[dict[str, Any]], dict[str, Any], dict[str, str]]:
        entries = [correct, *distractors]
        rng.shuffle(entries)
        options, keys = [], {}
        for option_id, (value, label) in zip(OPTION_IDS, entries, strict=False):
            options.append({"id": option_id, "label": dict(label)})
            keys[value] = option_id
        return options, {"options": [keys[correct[0]]]}, keys

    def system_question(self, pk: str, rng: random.Random) -> Question | None:
        subject = self.structures[pk]
        own = [code for code in subject.systems if code in self.systems]
        candidates = [code for code in self.systems if code not in subject.systems]
        if not own or len(candidates) < DISTRACTORS:
            return None
        distractors = rng.sample(candidates, DISTRACTORS)
        options, key, _values = self._options(
            (own[0], self.systems[own[0]]),
            [(code, self.systems[code]) for code in distractors],
            rng,
        )
        listed = {
            language: ", ".join(self.systems[code][language] for code in own)
            for language in ("es", "en")
        }
        return Question(
            kind=QuestionKind.SYSTEM,
            subject=pk,
            prompt={
                "es": f"¿A qué sistema pertenece «{subject.name['es']}»?",
                "en": f"Which system does “{subject.name['en']}” belong to?",
            },
            options=options,
            answer_key=key,
            feedback={
                "correct_options": key["options"],
                "structures": [subject.ref()],
                "explanation": {
                    "es": f"Según su ficha publicada, «{subject.name['es']}» pertenece a: "
                    f"{listed['es']}.",
                    "en": f"According to its published card, “{subject.name['en']}” belongs "
                    f"to: {listed['en']}.",
                },
            },
            statuses=[subject.academic_status],
        )

    def region_question(self, pk: str, rng: random.Random) -> Question | None:
        subject = self.structures[pk]
        own = [code for code in subject.regions if code in self.regions]
        if not own:
            return None
        family = self.region_family(own)
        depth = len(self.region_lineage(own[0]))
        candidates = [code for code in self.regions if code not in family]
        distractors = self._pick(
            (
                [code for code in candidates if len(self.region_lineage(code)) == depth],
                [code for code in candidates if len(self.region_lineage(code)) != depth],
            ),
            rng,
        )
        if distractors is None:
            return None
        options, key, _values = self._options(
            (own[0], self.regions[own[0]]),
            [(code, self.regions[code]) for code in distractors],
            rng,
        )
        listed = {
            language: ", ".join(self.regions[code][language] for code in own)
            for language in ("es", "en")
        }
        return Question(
            kind=QuestionKind.REGION,
            subject=pk,
            prompt={
                "es": f"¿En qué región se encuentra «{subject.name['es']}»?",
                "en": f"In which region is “{subject.name['en']}” located?",
            },
            options=options,
            answer_key=key,
            feedback={
                "correct_options": key["options"],
                "structures": [subject.ref()],
                "explanation": {
                    "es": f"Según su ficha publicada, «{subject.name['es']}» se encuentra en: "
                    f"{listed['es']}.",
                    "en": f"According to its published card, “{subject.name['en']}” is located "
                    f"in: {listed['en']}.",
                },
            },
            statuses=[subject.academic_status],
        )

    def relation_question(
        self, relation: Relation, template: RelationTemplate, rng: random.Random
    ) -> Question | None:
        asks_target = template.asks == "target"
        subject = self.structures[relation.source if asks_target else relation.target]
        answer = self.structures[relation.target if asks_target else relation.source]
        noun = NOUNS.get(answer.type)
        if noun is None or not subject.regions or subject.id == answer.id:
            return None
        correct = self.correct_answers(relation.type, subject.id, template.asks)
        blocked = correct | {subject.id} | self.kin(correct | {subject.id})
        family = self.region_family(subject.regions)
        roots = {self.region_root(code) for code in subject.regions if code in self.regions}
        role = self.role(relation.type, template.asks)
        tiers: tuple[list[Structure], ...] = ([], [], [], [])
        for candidate in self.by_type[answer.type]:
            if candidate.id in blocked or not candidate.regions:
                continue
            if family & set(candidate.regions):
                continue
            near = bool(roots & {self.region_root(code) for code in candidate.regions})
            tiers[(0 if candidate.id in role else 2) + (0 if near else 1)].append(candidate)
        taken = normalize(answer.name["es"])
        distractors = self._pick(
            ([item for item in tier if normalize(item.name["es"]) != taken] for tier in tiers),
            rng,
            label=lambda item: item.name["es"],
        )
        if distractors is None:
            return None
        options, key, _values = self._options(
            (answer.id, answer.name), [(item.id, item.name) for item in distractors], rng
        )
        source = self.structures[relation.source]
        target = self.structures[relation.target]
        label = self.labels.get(relation.type, {"es": relation.type, "en": relation.type})
        return Question(
            kind=QuestionKind.RELATION,
            subject=subject.id,
            relation=relation.id,
            prompt={
                language: getattr(template, language).format(
                    noun=noun[language], subject=subject.name[language]
                )
                for language in ("es", "en")
            },
            options=options,
            answer_key=key,
            feedback={
                "correct_options": key["options"],
                "structures": [subject.ref(), answer.ref()],
                "explanation": {
                    "es": f"Relación publicada: «{source.name['es']}» {label['es']} "
                    f"«{target.name['es']}».",
                    "en": f"Published relationship: “{source.name['en']}” {label['en']} "
                    f"“{target.name['en']}”.",
                },
            },
            statuses=[relation.academic_status, subject.academic_status, answer.academic_status],
        )

    def identify_question(self, pk: str, rng: random.Random) -> Question | None:
        if pk not in self.modelled:
            return None
        subject = self.structures[pk]
        targets = self.modelled_parts(pk)
        title = self.scope.asset_title
        return Question(
            kind=QuestionKind.IDENTIFY_3D,
            subject=pk,
            prompt={
                "es": f"Señala «{subject.name['es']}» en el modelo 3D.",
                "en": f"Point to “{subject.name['en']}” in the 3D model.",
            },
            answer_key={"structure_ids": targets},
            feedback={
                "structures": [self.structures[target].ref() for target in targets],
                "explanation": {
                    "es": f"«{subject.name['es']}» está en el modelo «{title}», con su mapeo "
                    "verificado.",
                    "en": f"“{subject.name['en']}” is in the model “{title}”, with a verified "
                    "mapping.",
                },
            },
            statuses=[subject.academic_status],
        )

    def names_of(self, pk: str) -> dict[str, list[str]]:
        """Nombres publicados en español e inglés (el preferido primero), sin los obsoletos."""
        names: dict[str, list[str]] = {"es": [], "en": []}
        terms = (
            PublishedTerm.objects.filter(structure_id=pk, language__in=names)
            .exclude(term_type=NameType.OBSOLETE)
            .values_list("language", "term_type", "text")
        )
        for language, _kind, text in sorted(
            terms, key=lambda term: (term[1] != NameType.PREFERRED, term[2])
        ):
            if text and text not in names[language]:
                names[language].append(text)
        return names

    def spotter_question(self, pk: str, rng: random.Random) -> Question | None:
        if pk not in self.modelled:
            return None
        subject = self.structures[pk]
        names = self.names_of(pk)
        key = accepted_key(names["es"] + names["en"])
        if not key["accepted"]:
            return None
        return Question(
            kind=QuestionKind.SPOTTER,
            subject=pk,
            prompt={
                "es": "¿Qué estructura está resaltada en el modelo?",
                "en": "Which structure is highlighted in the model?",
            },
            highlight=self.modelled_parts(pk),
            answer_key=key,
            feedback={
                "structures": [subject.ref()],
                "accepted_names": names,
                "explanation": {
                    "es": f"Es «{subject.name['es']}». Valen sus nombres y sinónimos publicados "
                    "en español e inglés, sin tener en cuenta mayúsculas ni tildes.",
                    "en": f"It is “{subject.name['en']}”. Its published names and synonyms in "
                    "Spanish and English are accepted, regardless of case and accents.",
                },
            },
            statuses=[subject.academic_status],
        )

    # --- Sorteo ------------------------------------------------------------------------------

    def candidates(self, kind: str) -> list[Any]:
        if kind == QuestionKind.RELATION:
            return [
                (relation, template)
                for relation in self.relations
                for template in RELATION_TEMPLATES[relation.type]
                if self.subject_of(kind, (relation, template)) in self.in_scope_ids
            ]
        if kind in MODEL_KINDS:
            return [pk for pk in self.in_scope if pk in self.modelled]
        if kind == QuestionKind.REGION:
            return [pk for pk in self.in_scope if self.structures[pk].regions]
        return list(self.in_scope)

    @staticmethod
    def subject_of(kind: str, candidate: Any) -> str:
        if kind == QuestionKind.RELATION:
            relation, template = candidate
            return relation.source if template.asks == "target" else relation.target
        return candidate

    def build(self, kind: str, candidate: Any, rng: random.Random) -> Question | None:
        if kind == QuestionKind.RELATION:
            return self.relation_question(*candidate, rng)
        builder = {
            QuestionKind.SYSTEM: self.system_question,
            QuestionKind.REGION: self.region_question,
            QuestionKind.IDENTIFY_3D: self.identify_question,
            QuestionKind.SPOTTER: self.spotter_question,
        }[kind]
        return builder(candidate, rng)

    def questions(self, count: int, rng: random.Random) -> list[Question]:
        """Hasta ``count`` preguntas, alternando los tipos pedidos, sin repetir estructura.

        Si un tipo se queda sin preguntas posibles, se sigue con los demás.
        """
        queues = {}
        for kind in self.scope.kinds:
            queue = self.candidates(kind)
            rng.shuffle(queue)
            queues[kind] = queue
        active = list(self.scope.kinds)
        used: set[str] = set()
        result: list[Question] = []
        turn = 0
        while len(result) < count and active:
            kind = active[turn % len(active)]
            question = None
            queue = queues[kind]
            while queue and question is None:
                candidate = queue.pop()
                if self.subject_of(kind, candidate) not in used:
                    question = self.build(kind, candidate, rng)
            if question is None:
                active.remove(kind)
                continue
            used.add(question.subject)
            question.systems = self.structures[question.subject].systems
            question.regions = self.structures[question.subject].regions
            result.append(question)
            turn += 1
        self.attach_sources(result)
        return result

    def attach_sources(self, questions: list[Question]) -> None:
        """Fuentes de cada pregunta: las citas de la relación o de la ficha de la estructura."""
        relations = {
            str(pk): data.get("citations", [])
            for pk, data in PublishedRelationship.objects.filter(
                relationship_id__in=[
                    question.relation for question in questions if question.relation
                ]
            ).values_list("relationship_id", "data")
        }
        cards = {
            str(pk): card.get("citations", [])
            for pk, card in PublishedStructure.objects.filter(
                structure_id__in=[
                    question.subject for question in questions if not question.relation
                ]
            ).values_list("structure_id", "card")
        }
        for question in questions:
            citations = (
                relations.get(question.relation, [])
                if question.relation
                else cards.get(question.subject, [])
            )
            question.feedback["sources"] = [_source_entry(citation) for citation in citations]


def generate(scope: Scope, count: int, rng: random.Random) -> list[Question]:
    return Content(scope).questions(count, rng)
