"""Requisitos para enviar a revisión y publicar (sección 17 del documento maestro).

Devuelven listas de mensajes legibles: vacía si la unidad cumple. Son deliberadamente
mínimos; el criterio anatómico lo aporta la revisión humana.
"""

from django.conf import settings
from django.utils.translation import gettext as _

from ..choices import NameLanguage, NameType
from ..models import AnatomicalCitation, AnatomicalStructure, StructureRelationship
from ..rules import DETAIL_KIND_BY_TYPE, relationship_errors


def _citation_errors(citations: list[AnatomicalCitation], unit_is_fictitious: bool) -> list[str]:
    if not citations:
        return [_("Add at least one citation of a bibliographic source.")]
    errors = []
    for citation in citations:
        source = citation.source
        if not source.is_verifiable:
            errors.append(
                _("The source “%(source)s” needs a DOI, PMID, ISBN or URL to be verifiable.")
                % {"source": source.title}
            )
        if source.is_fictitious and not unit_is_fictitious:
            errors.append(
                _("Real content cannot cite the fictitious source “%(source)s”.")
                % {"source": source.title}
            )
    return errors


def structure_submission_errors(structure: AnatomicalStructure) -> list[str]:
    errors = []
    preferred = set(
        structure.names.filter(name_type=NameType.PREFERRED).values_list("language", flat=True)
    )
    if NameLanguage.ES not in preferred:
        errors.append(_("Add the preferred name in Spanish."))
    if NameLanguage.EN not in preferred:
        errors.append(_("Add the preferred name in English."))
    if not structure.system_links.exists():
        errors.append(_("Assign at least one anatomical system."))
    if not structure.description_es.strip():
        errors.append(_("Write the description in Spanish."))
    missing_en = structure.landmarks.filter(name_en="").values_list("name_es", flat=True)
    errors.extend(
        _("Add the English name of the landmark “%(name)s”.") % {"name": name}
        for name in missing_en
    )
    expected_kind = DETAIL_KIND_BY_TYPE.get(structure.structure_type)
    for kind in set(DETAIL_KIND_BY_TYPE.values()) - {expected_kind}:
        if hasattr(structure, f"{kind}detail"):
            errors.append(
                _("Remove the details that do not match the type of the structure (%(kind)s).")
                % {"kind": kind}
            )
    if not structure.is_fictitious:
        fictitious_parents = structure.parent_links.filter(parent__is_fictitious=True)
        if fictitious_parents.exists():
            errors.append(_("Real content cannot belong to a fictitious structure."))
    citations = list(structure.citations.select_related("source"))
    errors.extend(_citation_errors(citations, structure.is_fictitious))
    return errors


def relationship_submission_errors(relationship: StructureRelationship) -> list[str]:
    errors = list(
        relationship_errors(
            relationship.relationship_type_id,
            relationship.source.structure_type,
            relationship.target.structure_type,
            relationship.modality,
        ).values()
    )
    if not relationship.is_fictitious and (
        relationship.source.is_fictitious or relationship.target.is_fictitious
    ):
        errors.append(_("A real relationship cannot connect fictitious structures."))
    citations = list(relationship.citations.select_related("source"))
    errors.extend(_citation_errors(citations, relationship.is_fictitious))
    return errors


def publication_guard_errors(unit) -> list[str]:
    if unit.is_fictitious and not settings.ANATOMY_ALLOW_FICTITIOUS_CONTENT:
        return [_("Fictitious data cannot be published in this environment.")]
    return []
