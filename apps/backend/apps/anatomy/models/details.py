"""Atributos propios de cada tipo de estructura (relación 1:1 con la estructura).

Regla de normalización (ADR 0014): lo que ya es una relación tipada (origen,
inserción, inervación, irrigación, drenaje, ramas...) no se repite aquí. Estas tablas
solo guardan atributos que no conectan dos estructuras.
"""

from django.core.exceptions import ValidationError
from django.db import models
from django.utils.translation import gettext_lazy as _

from apps.core.models import TimeStampedModel

from ..choices import (
    BoneShape,
    JointClass,
    LigamentType,
    NerveFiberType,
    SynovialJointSubtype,
)
from ..rules import DETAIL_KIND_BY_TYPE
from .parts import AnatomicalLandmark
from .structures import AnatomicalStructure


class StructureDetail(TimeStampedModel):
    detail_kind: str = ""

    structure = models.OneToOneField(
        AnatomicalStructure,
        on_delete=models.CASCADE,
        primary_key=True,
        related_name="%(class)s",
        verbose_name=_("structure"),
    )

    class Meta:
        abstract = True

    def __str__(self) -> str:
        return str(self.structure)

    def clean(self) -> None:
        super().clean()
        structure_type = getattr(self.structure, "structure_type", None)
        if structure_type and DETAIL_KIND_BY_TYPE.get(structure_type) != self.detail_kind:
            raise ValidationError(_("These details do not apply to this type of structure."))


class MuscleDetail(StructureDetail):
    detail_kind = "muscle"

    action_es = models.TextField(_("action (Spanish)"), blank=True)
    action_en = models.TextField(_("action (English)"), blank=True)

    class Meta:
        db_table = "muscle_details"
        verbose_name = _("muscle details")
        verbose_name_plural = _("muscle details")


class NerveDetail(StructureDetail):
    detail_kind = "nerve"

    roots = models.CharField(
        _("roots"), max_length=100, blank=True, help_text=_("Spinal segments, e.g. C5-C6.")
    )
    fiber_type = models.CharField(
        _("fiber type"), max_length=12, choices=NerveFiberType.choices, blank=True
    )
    trajectory_es = models.TextField(_("course (Spanish)"), blank=True)
    trajectory_en = models.TextField(_("course (English)"), blank=True)

    class Meta:
        db_table = "nerve_details"
        verbose_name = _("nerve details")
        verbose_name_plural = _("nerve details")


class BoneDetail(StructureDetail):
    detail_kind = "bone"

    bone_shape = models.CharField(_("shape"), max_length=12, choices=BoneShape.choices, blank=True)

    class Meta:
        db_table = "bone_details"
        verbose_name = _("bone details")
        verbose_name_plural = _("bone details")


class JointDetail(StructureDetail):
    detail_kind = "joint"

    joint_class = models.CharField(
        _("structural class"), max_length=16, choices=JointClass.choices, blank=True
    )
    synovial_subtype = models.CharField(
        _("synovial subtype"), max_length=12, choices=SynovialJointSubtype.choices, blank=True
    )
    capsule_es = models.TextField(_("capsule (Spanish)"), blank=True)
    capsule_en = models.TextField(_("capsule (English)"), blank=True)
    axes_es = models.TextField(_("axes (Spanish)"), blank=True)
    axes_en = models.TextField(_("axes (English)"), blank=True)
    movements_es = models.TextField(_("movements (Spanish)"), blank=True)
    movements_en = models.TextField(_("movements (English)"), blank=True)
    stability_es = models.TextField(_("stability (Spanish)"), blank=True)
    stability_en = models.TextField(_("stability (English)"), blank=True)
    articular_surfaces = models.ManyToManyField(
        AnatomicalLandmark,
        db_table="joint_articular_surfaces",
        related_name="+",
        blank=True,
        verbose_name=_("articular surfaces"),
    )

    class Meta:
        db_table = "joint_details"
        verbose_name = _("joint details")
        verbose_name_plural = _("joint details")
        constraints = [
            models.CheckConstraint(
                condition=models.Q(synovial_subtype="") | models.Q(joint_class=JointClass.SYNOVIAL),
                name="joint_details_subtype_only_synovial",
            ),
        ]


class VesselDetail(StructureDetail):
    detail_kind = "vessel"

    trajectory_es = models.TextField(_("course (Spanish)"), blank=True)
    trajectory_en = models.TextField(_("course (English)"), blank=True)

    class Meta:
        db_table = "vessel_details"
        verbose_name = _("vessel details")
        verbose_name_plural = _("vessel details")


class OrganDetail(StructureDetail):
    detail_kind = "organ"

    location_es = models.TextField(_("location (Spanish)"), blank=True)
    location_en = models.TextField(_("location (English)"), blank=True)

    class Meta:
        db_table = "organ_details"
        verbose_name = _("organ details")
        verbose_name_plural = _("organ details")


class LigamentDetail(StructureDetail):
    detail_kind = "ligament"

    ligament_type = models.CharField(
        _("ligament type"), max_length=16, choices=LigamentType.choices, blank=True
    )

    class Meta:
        db_table = "ligament_details"
        verbose_name = _("ligament details")
        verbose_name_plural = _("ligament details")


DETAIL_MODELS: dict[str, type[StructureDetail]] = {
    model.detail_kind: model
    for model in (
        MuscleDetail,
        NerveDetail,
        BoneDetail,
        JointDetail,
        VesselDetail,
        OrganDetail,
        LigamentDetail,
    )
}
