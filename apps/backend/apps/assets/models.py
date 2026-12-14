"""Procedencia y licencias del material de terceros, activos 3D y su mapeo a estructuras.

Ningún activo puede aprobarse sin un registro de procedencia aprobado que permita el
uso comercial (sección 14 del documento maestro y docs/LICENSING.md). El contenido
referencia estructuras, nunca nombres de nodos: el mapeo nodo ↔ estructura vive en
``asset_structure_map`` con su lateralidad (ADR 0015).
"""

import uuid

from django.conf import settings
from django.db import connection, models
from django.utils.translation import gettext
from django.utils.translation import gettext_lazy as _

from apps.anatomy.choices import AnatomicalLayer
from apps.core.models import TimeStampedModel

from .choices import (
    AssetStatus,
    AssetType,
    FileFormat,
    Laterality,
    LevelOfDetail,
    MappingStatus,
    MaterialType,
    ProvenanceStatus,
    TriState,
)

PROVENANCE_CODE_SEQUENCE = "provenance_record_code_seq"


def next_provenance_code() -> str:
    with connection.cursor() as cursor:
        cursor.execute("SELECT nextval(%s)", [PROVENANCE_CODE_SEQUENCE])
        (value,) = cursor.fetchone()
    return f"PRV-{value:04d}"


class ProvenanceRecord(TimeStampedModel):
    """Entrada del registro central de procedencia (pasos 1-10 de la sección 14)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    code = models.CharField(_("code"), max_length=16, unique=True, editable=False)
    material = models.CharField(_("material"), max_length=255)
    material_type = models.CharField(
        _("material type"), max_length=12, choices=MaterialType.choices
    )
    author = models.CharField(_("author or rights holder"), max_length=255, blank=True)
    source_url = models.URLField(_("source"), max_length=500, blank=True)
    license_name = models.CharField(_("license"), max_length=150, blank=True)
    license_version = models.CharField(_("license version"), max_length=40, blank=True)
    license_url = models.URLField(_("license text"), max_length=500, blank=True)
    restrictions = models.TextField(_("restrictions"), blank=True)
    attribution_text = models.TextField(_("required attribution"), blank=True)
    modifications = models.TextField(_("modifications"), blank=True)
    commercial_use = models.CharField(
        _("commercial use allowed"),
        max_length=8,
        choices=TriState.choices,
        default=TriState.UNKNOWN,
    )
    share_alike = models.CharField(
        _("share-alike required"), max_length=8, choices=TriState.choices, default=TriState.UNKNOWN
    )
    redistribution = models.CharField(
        _("redistribution allowed"),
        max_length=8,
        choices=TriState.choices,
        default=TriState.UNKNOWN,
        help_text=_(
            "Whether the license lets us distribute the material or its adaptations to users "
            "(the web and the apps send the files to every device)."
        ),
    )
    material_version = models.CharField(_("material version"), max_length=100, blank=True)
    retrieved_at = models.DateField(_("retrieved on"), null=True, blank=True)
    checksum_sha256 = models.CharField(_("SHA-256 checksum"), max_length=64, blank=True)
    status = models.CharField(
        _("status"),
        max_length=12,
        choices=ProvenanceStatus.choices,
        default=ProvenanceStatus.EVALUATING,
    )
    status_reason = models.TextField(_("status reason"), blank=True)
    approved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
        verbose_name=_("approved by"),
    )
    approved_at = models.DateTimeField(_("approved at"), null=True, blank=True)
    legal_review_notes = models.TextField(_("legal review"), blank=True)
    notes = models.TextField(_("notes"), blank=True)
    is_fictitious = models.BooleanField(_("fictitious data"), default=False)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
        verbose_name=_("created by"),
    )

    class Meta:
        db_table = "provenance_records"
        ordering = ["code"]
        verbose_name = _("provenance record")
        verbose_name_plural = _("provenance register")

    def __str__(self) -> str:
        return f"{self.code} · {self.material}"

    def save(self, *args, **kwargs) -> None:
        if not self.code:
            self.code = next_provenance_code()
        super().save(*args, **kwargs)

    @property
    def license_label(self) -> str:
        """Licencia con su versión, p. ej. «CC BY 4.0» (lo que muestran el visor y la web)."""
        return " ".join(part for part in (self.license_name, self.license_version) if part)

    def approval_errors(self) -> list[str]:
        """Pasos del registro sin completar que impiden aprobar el material."""
        errors = []
        if not self.author:
            errors.append(gettext("Identify the author or rights holder."))
        if not self.source_url:
            errors.append(gettext("Identify the source."))
        if not (self.license_name and self.license_url):
            errors.append(gettext("Record the license and a link to its text."))
        if not self.attribution_text:
            errors.append(gettext("Record the required attribution."))
        if self.commercial_use == TriState.UNKNOWN:
            errors.append(gettext("Determine whether commercial use is allowed."))
        if self.share_alike == TriState.UNKNOWN:
            errors.append(gettext("Determine whether adaptations must be shared alike."))
        if self.redistribution == TriState.UNKNOWN:
            errors.append(gettext("Determine whether the material may be redistributed."))
        if not self.modifications.strip():
            errors.append(gettext("Describe the modifications, or state that there are none."))
        if not (self.material_version or self.retrieved_at):
            errors.append(gettext("Record the version or retrieval date of the material."))
        return errors


class AnatomicalAsset(TimeStampedModel):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    title = models.CharField(_("title"), max_length=255)
    asset_type = models.CharField(
        _("type"), max_length=10, choices=AssetType.choices, default=AssetType.MODEL_3D
    )
    region = models.ForeignKey(
        "anatomy.AnatomicalRegion",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="assets",
        verbose_name=_("region"),
    )
    layer = models.CharField(
        _("3D layer"), max_length=24, choices=AnatomicalLayer.choices, blank=True
    )
    # Imágenes (Fase 5): texto alternativo obligatorio para aprobarlas (accesibilidad).
    alt_text_es = models.CharField(
        _("alternative text (Spanish)"),
        max_length=300,
        blank=True,
        help_text=_(
            "Describes the image for people who cannot see it. Required to approve an image."
        ),
    )
    alt_text_en = models.CharField(_("alternative text (English)"), max_length=300, blank=True)
    caption_es = models.TextField(_("caption (Spanish)"), blank=True)
    caption_en = models.TextField(_("caption (English)"), blank=True)
    version = models.CharField(_("version"), max_length=40, default="1.0.0")
    status = models.CharField(
        _("status"), max_length=10, choices=AssetStatus.choices, default=AssetStatus.PROPOSED
    )
    provenance = models.ForeignKey(
        ProvenanceRecord,
        on_delete=models.PROTECT,
        related_name="assets",
        verbose_name=_("provenance record"),
    )
    proposed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
        verbose_name=_("proposed by"),
    )
    approved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
        verbose_name=_("approved by"),
    )
    approved_at = models.DateTimeField(_("approved at"), null=True, blank=True)
    notes = models.TextField(_("notes"), blank=True)
    is_fictitious = models.BooleanField(_("fictitious data"), default=False)

    class Meta:
        db_table = "anatomical_assets"
        ordering = ["title", "version"]
        verbose_name = _("3D asset")
        verbose_name_plural = _("3D assets")
        constraints = [
            models.UniqueConstraint(fields=["title", "version"], name="anatomical_assets_unique"),
        ]

    def __str__(self) -> str:
        return f"{self.title} v{self.version}"

    def approval_errors(self) -> list[str]:
        errors = []
        if self.provenance.status != ProvenanceStatus.APPROVED:
            errors.append(gettext("The provenance record must be approved first."))
        elif self.provenance.commercial_use != TriState.YES:
            errors.append(gettext("The license of the material must allow commercial use."))
        elif self.provenance.redistribution != TriState.YES:
            errors.append(gettext("The license of the material must allow redistribution."))
        if not self.files.exists():
            errors.append(gettext("Add at least one file."))
        if self.asset_type == AssetType.IMAGE and not self.alt_text_es.strip():
            errors.append(gettext("Write the alternative text of the image (Spanish)."))
        return errors


class AssetFile(TimeStampedModel):
    asset = models.ForeignKey(
        AnatomicalAsset, on_delete=models.CASCADE, related_name="files", verbose_name=_("asset")
    )
    lod = models.CharField(
        _("level of detail"),
        max_length=8,
        choices=LevelOfDetail.choices,
        default=LevelOfDetail.HIGH,
    )
    file_format = models.CharField(
        _("format"), max_length=8, choices=FileFormat.choices, default=FileFormat.GLB
    )
    storage_key = models.CharField(
        _("storage key"),
        max_length=500,
        help_text=_(
            "Path in the S3-compatible storage, e.g. models/upper-limb/v1/muscles-high.glb"
        ),
    )
    size_bytes = models.PositiveBigIntegerField(_("size (bytes)"), null=True, blank=True)
    checksum_sha256 = models.CharField(_("SHA-256 checksum"), max_length=64, blank=True)
    compression = models.CharField(_("compression"), max_length=40, blank=True)

    class Meta:
        db_table = "anatomical_asset_files"
        ordering = ["asset", "lod"]
        verbose_name = _("asset file")
        verbose_name_plural = _("asset files")
        constraints = [
            models.UniqueConstraint(
                fields=["asset", "lod", "file_format"], name="anatomical_asset_files_unique"
            ),
        ]

    def __str__(self) -> str:
        return self.storage_key

    @property
    def url(self) -> str | None:
        return asset_file_url(self.storage_key)


def asset_file_url(storage_key: str) -> str | None:
    """URL pública de un archivo (ANATOMY_ASSETS_BASE_URL + clave); None sin origen."""
    base = settings.ANATOMY_ASSETS_BASE_URL.rstrip("/")
    return f"{base}/{storage_key.lstrip('/')}" if base else None


class AssetStructureMapping(TimeStampedModel):
    """Nodo de un activo ↔ estructura anatómica, con su lateralidad."""

    asset = models.ForeignKey(
        AnatomicalAsset, on_delete=models.CASCADE, related_name="mappings", verbose_name=_("asset")
    )
    node_name = models.CharField(_("node name"), max_length=255)
    structure = models.ForeignKey(
        "anatomy.AnatomicalStructure",
        on_delete=models.PROTECT,
        related_name="asset_mappings",
        verbose_name=_("structure"),
    )
    laterality = models.CharField(
        _("laterality"),
        max_length=16,
        choices=Laterality.choices,
        default=Laterality.NOT_APPLICABLE,
    )
    status = models.CharField(
        _("status"), max_length=10, choices=MappingStatus.choices, default=MappingStatus.PENDING
    )
    verified_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
        verbose_name=_("verified by"),
    )
    verified_at = models.DateTimeField(_("verified at"), null=True, blank=True)
    notes = models.TextField(_("notes"), blank=True)

    class Meta:
        db_table = "asset_structure_map"
        ordering = ["asset", "node_name"]
        verbose_name = _("node mapping")
        verbose_name_plural = _("node mappings")
        constraints = [
            models.UniqueConstraint(
                fields=["asset", "node_name"], name="asset_structure_map_unique_node"
            ),
        ]

    def __str__(self) -> str:
        return f"{self.node_name} → {self.structure.code}"
