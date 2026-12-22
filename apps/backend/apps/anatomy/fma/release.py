"""Versión de FMA usada como fuente, verificada el 15-12-2026 en el servidor oficial.

El directorio de la versión (``RELEASE_URL``) contiene ``fma.owl``, ``LICENSE`` (texto íntegro
de Creative Commons Attribution 4.0 International), ``README.md``, ``Version.txt`` («5.1.0»),
``ChangeLog.txt`` y ``archive_metadata.json`` (repositorio uw-sig/FMA, etiqueta 5.1.0). Detalle
en docs/licensing/PROVENANCE_REGISTER.md (PRV-0005).
"""

RELEASE_URL = "http://sig.biostr.washington.edu/share/downloads/fma/release/latest/"

FMA_RELEASE = {
    "name": "Foundational Model of Anatomy (FMA)",
    "version": "5.1.0",
    "version_iri": "http://purl.org/sig/ont/fma_5.1.0.owl",
    "file": "fma.owl",
    "url": RELEASE_URL + "fma.owl",
    "sha256": "beb3dc47979ad5434ef70fd02af4307f147f2023f7d8c2c57103b995191194c3",
    "size_bytes": 208_047_132,
    "license": "CC BY 4.0",
    "license_url": "https://creativecommons.org/licenses/by/4.0/",
    "license_file": {
        "url": RELEASE_URL + "LICENSE",
        "sha256": "7e7170e3cebf88a9f60c7b8421418323c09304da1af4d5e90f4da1dc1c8a2661",
    },
    "release_commit": "c6f70808ba2859b88cb0b8362c34fa9017c6f96a",
    "published_on": "2026-05-22",
    "retrieved_on": "2026-12-15",
    "holder": "Structural Informatics Group, University of Washington",
    "creator": "Cornelius Rosse, MD DSc",
    "primary_author": "Jose Leonardo V. Mejino Jr. MD",
    "attribution": (
        "Foundational Model of Anatomy (FMA) 5.1.0, Structural Informatics Group, University of "
        "Washington (creador: Cornelius Rosse; autor principal y curador: Jose Leonardo V. Mejino "
        "Jr.), con licencia CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Relaciones "
        "extraídas y adaptadas por ANATOMY LAB 3D: las clases con lado se asignan a las "
        "estructuras genéricas del proyecto."
    ),
}

# Artículo de referencia del modelo (DOI verificado en el registro bibliográfico; PMID según
# el catálogo consultado el 15-12-2026).
FMA_ARTICLE = {
    "title": ("A reference ontology for biomedical informatics: the Foundational Model of Anatomy"),
    "authors": "Rosse C, Mejino JLV Jr",
    "journal": "Journal of Biomedical Informatics",
    "year": 2003,
    "volume": "36",
    "issue": "6",
    "pages": "478-500",
    "doi": "10.1016/j.jbi.2003.11.007",
    "pmid": "14759820",
}
