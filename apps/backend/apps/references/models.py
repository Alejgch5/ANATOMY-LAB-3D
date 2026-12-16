"""Fuentes bibliográficas que respaldan el contenido anatómico (bibliographic_sources).

Las citas concretas (qué dato respalda cada fuente) están en ``apps.anatomy``
(tabla ``citations``). PubMed sirve para localizar y citar artículos: aquí se guarda
la referencia, nunca el contenido de la obra.
"""

import re
import uuid

from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.db.models.functions import Lower
from django.utils.translation import gettext_lazy as _

from apps.core.models import TimeStampedModel

DOI_PREFIX = re.compile(r"^(https?://(dx\.)?doi\.org/|doi:)", re.IGNORECASE)
DOI_PATTERN = re.compile(r"^10\.\d{4,9}/\S+$")
ISBN_PATTERN = re.compile(r"^(\d{9}[\dX]|\d{13})$")


class SourceType(models.TextChoices):
    BOOK = "BOOK", _("Book")
    JOURNAL_ARTICLE = "JOURNAL_ARTICLE", _("Journal article")
    ATLAS = "ATLAS", _("Atlas")
    TERMINOLOGY = "TERMINOLOGY", _("Terminology standard")
    WEBSITE = "WEBSITE", _("Website")
    DATABASE = "DATABASE", _("Database")
    OTHER = "OTHER", _("Other")


class BibliographicSource(TimeStampedModel):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    source_type = models.CharField(_("type"), max_length=20, choices=SourceType.choices)
    title = models.CharField(_("title"), max_length=500)
    authors = models.CharField(_("authors"), max_length=500, blank=True)
    edition = models.CharField(_("edition"), max_length=50, blank=True)
    year = models.PositiveSmallIntegerField(
        _("year"),
        null=True,
        blank=True,
        validators=[MinValueValidator(1500), MaxValueValidator(2100)],
    )
    publisher = models.CharField(_("publisher"), max_length=255, blank=True)
    journal = models.CharField(_("journal"), max_length=255, blank=True)
    volume = models.CharField(_("volume"), max_length=50, blank=True)
    issue = models.CharField(_("issue"), max_length=50, blank=True)
    pages = models.CharField(_("pages"), max_length=50, blank=True)
    doi = models.CharField(_("DOI"), max_length=255, blank=True)
    pmid = models.CharField(_("PMID"), max_length=20, blank=True)
    isbn = models.CharField(_("ISBN"), max_length=20, blank=True)
    url = models.URLField(_("URL"), max_length=500, blank=True)
    accessed_at = models.DateField(_("accessed on"), null=True, blank=True)
    language = models.CharField(_("language"), max_length=10, blank=True)
    notes = models.TextField(_("notes"), blank=True)
    is_fictitious = models.BooleanField(
        _("fictitious data"),
        default=False,
        help_text=_("Development and test data, never a real reference."),
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
        verbose_name=_("created by"),
    )

    class Meta:
        db_table = "bibliographic_sources"
        ordering = ["title", "year"]
        verbose_name = _("bibliographic source")
        verbose_name_plural = _("bibliographic sources")
        constraints = [
            models.UniqueConstraint(
                Lower("doi"), condition=~models.Q(doi=""), name="bibliographic_sources_doi_unique"
            ),
            models.UniqueConstraint(
                "pmid", condition=~models.Q(pmid=""), name="bibliographic_sources_pmid_unique"
            ),
        ]

    def __str__(self) -> str:
        return self.short_citation

    @property
    def is_verifiable(self) -> bool:
        """Una referencia es verificable si tiene un identificador que permita consultarla."""
        return bool(self.doi or self.pmid or self.isbn or self.url)

    @property
    def short_citation(self) -> str:
        parts = [self.authors, self.title, self.edition, self.publisher or self.journal]
        text = ". ".join(part for part in parts if part)
        return f"{text} ({self.year})" if self.year else text

    def clean(self) -> None:
        super().clean()
        self.doi = DOI_PREFIX.sub("", self.doi.strip())
        self.isbn = re.sub(r"[\s-]", "", self.isbn).upper()
        self.pmid = self.pmid.strip()
        errors = {}
        if self.doi and not DOI_PATTERN.match(self.doi):
            errors["doi"] = _("Enter a DOI such as 10.1000/xyz123.")
        if self.isbn and not ISBN_PATTERN.match(self.isbn):
            errors["isbn"] = _("Enter an ISBN-10 or ISBN-13.")
        if self.pmid and not self.pmid.isdigit():
            errors["pmid"] = _("A PMID contains only digits.")
        if errors:
            raise ValidationError(errors)


class PublishedCitation(models.Model):
    """Índice de lectura: qué contenido publicado cita cada fuente (bibliografía de la
    biblioteca, Fase 5). Lo escriben las proyecciones de anatomía y aprendizaje.

    ``entity_type`` es un valor de ``apps.anatomy.choices.VersionedEntityType``.
    """

    source = models.ForeignKey(
        BibliographicSource, on_delete=models.CASCADE, related_name="published_citations"
    )
    entity_type = models.CharField(max_length=16)
    entity_id = models.UUIDField()

    class Meta:
        db_table = "published_citations"
        indexes = [
            models.Index(fields=["entity_type", "entity_id"], name="published_citations_entity"),
        ]
        constraints = [
            models.UniqueConstraint(
                fields=["source", "entity_type", "entity_id"], name="published_citations_unique"
            ),
        ]

    def __str__(self) -> str:
        return f"{self.source_id} · {self.entity_type} {self.entity_id}"
