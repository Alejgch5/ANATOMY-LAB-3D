"""Fuentes bibliográficas de los datos importados: BodyParts3D 4.0, FMA 5.1.0, Z-Anatomy y el
Human Reference Atlas (con su copia de Uberon).

Las comparten las importaciones del esqueleto, del cuerpo completo y de las relaciones: cada
fuente se crea una sola vez (se busca por su URL o su identificador) y nunca es ficticia.
"""

from typing import Any

from apps.references.models import BibliographicSource, SourceType

from ..fma.release import FMA_ARTICLE, FMA_RELEASE

BODYPARTS3D_URL = "https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html"
BODYPARTS3D_PMID = "18835852"


def bodyparts3d_sources(source: dict[str, Any], editor) -> dict[str, BibliographicSource]:
    """BodyParts3D (``source``: el bloque «source» del inventario) y su artículo."""
    database = BibliographicSource.objects.filter(
        url=BODYPARTS3D_URL, is_fictitious=False
    ).first() or BibliographicSource.objects.create(
        source_type=SourceType.DATABASE,
        title="BodyParts3D",
        authors="The Database Center for Life Science (DBCLS)",
        edition=f"Release {source['release']}",
        year=int(source["released_on"][:4]),
        publisher=source["holder"],
        url=BODYPARTS3D_URL,
        accessed_at=source["retrieved_on"],
        language="en",
        notes=f"Licencia {source['license']}. Atribución: {source['attribution']}",
        created_by=editor,
    )
    article = BibliographicSource.objects.filter(
        pmid=BODYPARTS3D_PMID
    ).first() or BibliographicSource.objects.create(
        source_type=SourceType.JOURNAL_ARTICLE,
        title="BodyParts3D: 3D structure database for anatomical concepts",
        authors="Mitsuhashi N, Fujieda K, Tamura T, Kawamoto S, Takagi T, Okubo K",
        journal="Nucleic Acids Research",
        year=2008,
        pmid=BODYPARTS3D_PMID,
        language="en",
        notes=(
            "Cita de la página oficial de BodyParts3D (README_e.html): «Nucleic Acids Res. "
            "2008 Oct 3. PMID: 18835852»."
        ),
        created_by=editor,
    )
    return {"database": database, "article": article}


def fma_sources(editor) -> dict[str, BibliographicSource]:
    """La base de datos FMA 5.1.0 (con su licencia y atribución) y su artículo de referencia."""
    database = BibliographicSource.objects.filter(
        url=FMA_RELEASE["url"], is_fictitious=False
    ).first() or BibliographicSource.objects.create(
        source_type=SourceType.DATABASE,
        title=FMA_RELEASE["name"],
        authors=FMA_RELEASE["holder"],
        edition=FMA_RELEASE["version"],
        publisher=FMA_RELEASE["holder"],
        url=FMA_RELEASE["url"],
        accessed_at=FMA_RELEASE["retrieved_on"],
        language="en",
        notes=(
            f"Licencia {FMA_RELEASE['license']} (archivo LICENSE de la versión, SHA-256 "
            f"{FMA_RELEASE['license_file']['sha256']}). Archivos del servidor oficial "
            f"fechados el {FMA_RELEASE['published_on']}. Atribución: "
            f"{FMA_RELEASE['attribution']}"
        ),
        created_by=editor,
    )
    article = BibliographicSource.objects.filter(
        doi__iexact=FMA_ARTICLE["doi"]
    ).first() or BibliographicSource.objects.create(
        source_type=SourceType.JOURNAL_ARTICLE,
        title=FMA_ARTICLE["title"],
        authors=FMA_ARTICLE["authors"],
        journal=FMA_ARTICLE["journal"],
        year=FMA_ARTICLE["year"],
        volume=FMA_ARTICLE["volume"],
        issue=FMA_ARTICLE["issue"],
        pages=FMA_ARTICLE["pages"],
        doi=FMA_ARTICLE["doi"],
        pmid=FMA_ARTICLE["pmid"],
        language="en",
        notes="Artículo de referencia del Foundational Model of Anatomy.",
        created_by=editor,
    )
    return {"database": database, "article": article}


def z_anatomy_sources(source: dict[str, Any], editor) -> dict[str, BibliographicSource]:
    """Z-Anatomy (``source``: el bloque «source» del inventario), con su revisión y licencia."""
    database = BibliographicSource.objects.filter(
        url=source["repository"], is_fictitious=False
    ).first() or BibliographicSource.objects.create(
        source_type=SourceType.DATABASE,
        title=source["title"],
        authors=source["authors"],
        edition=f"Revisión {source['commit'][:12]} ({source['committed_on']})",
        year=int(source["committed_on"][:4]),
        publisher=source["holder"],
        url=source["repository"],
        accessed_at=source["retrieved_on"],
        language="en",
        notes=(
            f"Licencia {source['license']} (según {source['license_reference']['name']}, para lo "
            f"publicado antes de 2027). Atribución: {source['attribution']}. "
            f"{source['translation']}."
        ),
        created_by=editor,
    )
    return {"database": database}


def hra_sources(source: dict[str, Any], editor) -> dict[str, BibliographicSource]:
    """El conjunto femenino del Human Reference Atlas y la copia de Uberon que publica el HRA
    (``source``: el bloque «source» del inventario)."""
    database = BibliographicSource.objects.filter(
        url=source["doi"], is_fictitious=False
    ).first() or BibliographicSource.objects.create(
        source_type=SourceType.DATABASE,
        title=source["title"],
        authors=source["authors"],
        edition=source["version"],
        year=int(source["created_on"][:4]),
        publisher=source["publisher"],
        url=source["doi"],
        accessed_at=source["retrieved_on"],
        language="en",
        notes=(
            f"{source['name']}. Licencia {source['license']}. Atribución: "
            f"{source['attribution']}. Cita: {source['citation']}"
        ),
        created_by=editor,
    )
    uberon = source["uberon"]
    ontology = BibliographicSource.objects.filter(
        url=uberon["landing"], is_fictitious=False
    ).first() or BibliographicSource.objects.create(
        source_type=SourceType.DATABASE,
        title=uberon["title"],
        authors="Mungall CJ, Torniai C, Gkoutos GV, Lewis SE, Haendel MA",
        edition=uberon["version"],
        year=2026,
        publisher="Human Reference Atlas (copia de Uberon)",
        url=uberon["landing"],
        accessed_at=source["retrieved_on"],
        language="en",
        notes=f"Licencia {uberon['license']}. Artículo: {uberon['citation']}",
        created_by=editor,
    )
    return {"database": database, "uberon": ontology}
