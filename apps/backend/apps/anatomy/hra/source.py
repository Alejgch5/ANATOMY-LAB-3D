"""Datos de la fuente Human Reference Atlas (HRA), verificados el 16-12-2026 (ADR 0039).

El conjunto de órganos de referencia femenino («3D Reference Organ Set for United, Female»,
v1.10) lo publica el Human Reference Atlas del programa HuBMAP (NIH) con licencia CC BY 4.0. Los
metadatos (licencia, versión, fecha, autoría, DOI, cita y base de datos) se leyeron de primera
mano en su ficha de datos enlazados (``landing``) y en ``graph.json``; los archivos se
descargaron de su CDN y se fijan aquí con su suma SHA-256: si cambia alguno, la curación y la
generación del modelo se detienen.

La correspondencia de los nodos con FMA usa además la copia de Uberon que publica el propio HRA
(``uberon``), de la que solo se leen las referencias cruzadas a FMA (``oboInOwl:hasDbXref``),
las etiquetas y los sinónimos exactos.
"""

CDN = "https://cdn.humanatlas.io/digital-objects/ref-organ/united-female/v1.10"
LOD = "https://lod.humanatlas.io/ref-organ/united-female/v1.10"
VISIBLE_HUMAN = (
    "Spitzer VM, Whitlock DG. The Visible Human Dataset: the anatomical platform for human "
    "simulation. Anat Rec. 1998;253(2):49-57. "
    "doi:10.1002/(SICI)1097-0185(199804)253:2<49::AID-AR8>3.0.CO;2-9"
)

HRA = {
    "name": "Human Reference Atlas",
    "title": "3D Reference Organ Set for United, Female",
    "version": "v1.10",
    "created_on": "2026-12-10",
    "retrieved_on": "2026-12-16",
    "landing": LOD,
    "doi": "https://doi.org/10.48539/HBM637.DWBM.744",
    "license": "CC BY 4.0",
    "license_name": "Creative Commons Attribution 4.0 International",
    "license_url": "https://creativecommons.org/licenses/by/4.0/",
    "publisher": "HuBMAP (Human BioMolecular Atlas Program)",
    "funder": "National Institutes of Health (NIH)",
    "authors": (
        "Kristen Browne (ORCID 0000-0003-4066-7531) y Heidi Schlehlein (ORCID 0000-0002-3333-5646)"
    ),
    "citation": (
        "Browne, Kristen, and Heidi Schlehlein. 2026. 3D Reference Organ Set for Female, v1.10. "
        "https://doi.org/10.48539/HBM637.DWBM.744"
    ),
    "attribution": (
        '"3D Reference Organ Set for United, Female" v1.10 - Kristen Browne y Heidi Schlehlein, '
        "Human Reference Atlas (HuBMAP, NIH) - https://doi.org/10.48539/HBM637.DWBM.744 - "
        "CC BY 4.0"
    ),
    "based_on": f"Visible Human Dataset de la National Library of Medicine ({VISIBLE_HUMAN})",
    "processor": "hra-do-processor 0.10.0 (commit a8599de5e1a7b8b3662352c6233864f6d9f925db)",
    "files": {
        "3d-vh-f-united.glb": {
            "url": f"{CDN}/assets/3d-vh-f-united.glb",
            "bytes": 374505632,
            "sha256": "95f0c3d2f918582608692ca1139e8bdb18c147a16470e9ee9af8b276bd77c422",
        },
        "crosswalk.csv": {
            "url": f"{CDN}/assets/crosswalk.csv",
            "bytes": 58346,
            "sha256": "2a367d3ad8c1cf1b083c884aed7d99fb3b504d482e1e49570ecdb4f03c84d55f",
        },
        "graph.json": {
            "url": f"{CDN}/graph.json",
            "bytes": 80771,
            "sha256": "5fad530735e4f0cb28ed6694ba143661f69d1c4b68163bc7be5ed63960af7724",
        },
    },
    # Componentes del conjunto con un origen distinto del Visible Human, según la ficha de cada
    # órgano de referencia del HRA (todas CC BY 4.0). Los que no entran lo dicen en «uso».
    "components": {
        "Allen_brain": {
            "title": "3D Reference Organ for Brain, Female v1.4",
            "doi": "https://doi.org/10.48539/HBM674.NTLM.353",
            "origin": (
                "Datos del atlas de referencia del cerebro humano del Allen Institute (Ding SL et "
                "al. Comprehensive cellular-resolution atlas of the adult human brain. J Comp "
                "Neurol. 2016;524(16):3127-3481): 141 estructuras reflejadas para formar el "
                "cerebro entero y ajustadas al Visible Human. CC BY 4.0 desde su versión 1.3."
            ),
            "use": "Entra. Al estar reflejado, el lado de sus nodos se decide por la posición.",
        },
        "VH_F_mammary_gland": {
            "title": "3D Reference organ for Breast (mammary gland), Female v1.1",
            "doi": "https://doi.org/10.48539/HBM533.BNJL.834",
            "origin": (
                "Modelo esculpido por Heidi Schlehlein con referencia a Human Microscopic Anatomy "
                "(Krstić 1991) y Atlas of Anatomy (Gilroy, MacPherson y Ross 2008); no procede de "
                "imágenes de un espécimen."
            ),
            "use": "Entra, con su origen indicado en la procedencia.",
        },
        "VH_F_placenta": {
            "title": "3D Reference Organ for Placenta, Full Term, Female v1.1",
            "doi": "https://doi.org/10.48539/HBM593.ZRJH.644",
            "origin": (
                "Modelo esculpido de una placenta a término, informado en parte por resonancia "
                "magnética (UC San Diego Health)."
            ),
            "use": (
                "No entra: en el conjunto está fuera del cuerpo, por delante del abdomen, y no "
                "es anatomía de este cuerpo."
            ),
        },
        "Yao_lymph_node": {
            "title": "3D Reference Organ for Lymph Node, Female v1.4",
            "doi": "https://doi.org/10.48539/HBM425.PTPB.732",
            "origin": (
                "Elaborado con datos de ratón (método Ce3D; Li, Germain y Gerner. PNAS. "
                "2017;114(35):E7321-30)."
            ),
            "use": "No entra: no es anatomía humana.",
        },
    },
    # Copia de Uberon publicada por el HRA (CC BY 4.0): referencias cruzadas a FMA.
    "uberon": {
        "title": "Uber-anatomy Ontology (Uberon)",
        "version": "v20261105",
        "landing": "https://lod.humanatlas.io/vocab/uberon/v20261105",
        "file": "graph.nt",
        "url": "https://cdn.humanatlas.io/digital-objects/vocab/uberon/v20261105/graph.nt",
        "bytes": 160251027,
        "sha256": "b141d1d5c009c74ba590381ea9556696afa26d95bb6aed23acb3a4f229a549a0",
        "license": "CC BY 4.0",
        "citation": (
            "Mungall CJ, Torniai C, Gkoutos GV, Lewis SE, Haendel MA. Uberon, an integrative "
            "multi-species anatomy ontology. Genome Biol. 2012;13(1):R5. "
            "doi:10.1186/gb-2012-13-1-r5"
        ),
    },
}
