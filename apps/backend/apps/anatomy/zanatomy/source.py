"""Datos de la fuente Z-Anatomy, verificados el 15-12-2026 (ADR 0038, PRV-0001).

Solo se usa la revisión fijada aquí, publicada antes de 2027: según la licencia de referencia
de Z-Anatomy (Z-LICENSE), lo publicado antes de 2027 es CC BY-SA 4.0 y lo publicado desde 2027,
CC BY-NC-SA 4.0. Si cambia algún archivo, su suma SHA-256 deja de coincidir y la curación se
detiene.
"""

REPOSITORY = "https://github.com/Z-Anatomy/models-of-human-anatomy"
COMMIT = "9a4ec0a5c449c1594404eb8cf37634cb29e43379"

Z_ANATOMY = {
    "name": "Z-Anatomy",
    "title": "Z-Anatomy, the libre 3D atlas of anatomy",
    "repository": REPOSITORY,
    "commit": COMMIT,
    "committed_on": "2026-12-14",
    "retrieved_on": "2026-12-15",
    "license": "CC BY-SA 4.0",
    "license_name": "Creative Commons Attribution-ShareAlike 4.0 International",
    "license_url": "https://creativecommons.org/licenses/by-sa/4.0/",
    # Documento de referencia al que remite License.txt (consultado el 15-12-2026).
    "license_reference": {
        "name": "Z-LICENSE",
        "url": "https://docs.google.com/document/d/1peWW_7IiVgTTAwcI_auv38YSJ6qGWRuTMxzzhkRpXIk",
        "text_sha256": "520f0f746554c43e8e52cb7048dc699f2efb9c79f8161a9f7b96da788bc6c3eb",
    },
    "holder": "Z-Anatomy (Gauthier Kervyn y colaboradores)",
    "authors": (
        "Kousaku Okubo (modelo original BodyParts3D) y Gauthier Kervyn (diseño, 3D y anatomía)"
    ),
    # Atribución que exige Z-LICENSE para el modelo humano (y el modelo de referencia de los
    # nervios craneales que declara haber usado).
    "attribution": (
        '"Z-Anatomy" - CC-BY-SA 4.0; "BodyParts3D" - The Database Center for Life Science - '
        'CC-BY 4.0; "Cranial Nerves and Foramina" - University of Dundee, CAHID - CC-BY 4.0'
    ),
    "translation": "Traducción española de las estructuras: Carlos Torres Villar (Z-Anatomy)",
    "files": {
        "Z-Anatomy.zip": {
            "url": f"{REPOSITORY}/blob/{COMMIT}/Z-Anatomy.zip",
            "bytes": 86734957,
            "sha256": "e029688545627bd0214b269e1063143abb580aad72b2c2445d6d8a9a0d9da736",
        },
        "TA2.csv": {
            "url": f"{REPOSITORY}/blob/{COMMIT}/TA2.csv",
            "bytes": 1510396,
            "sha256": "0f9092a328b27dcd15d696d9f9a4087deb229a1aad21b75876657622de835974",
        },
    },
    # El modelo dentro de Z-Anatomy.zip (plantilla de aplicación de Blender).
    "blend": {
        "path": "Z-Anatomy/Startup.blend",
        "bytes": 306838281,
        "sha256": "9f08a17ea0115fed80b2a73ecdf0a1bc2ab2f6956f37c593ce23d513ea35afcd",
        "blender": "3.5",
        "dated": "2023-05-02",
    },
    # Exportación con tools/asset-pipeline/blender/export_z_anatomy.py (Blender 4.0.2, sin
    # ejecutar los scripts del archivo): geometría y metadatos de cada objeto.
    "export": {
        "blender": "4.0.2",
        "script": "tools/asset-pipeline/blender/export_z_anatomy.py",
        "files": {
            "geometry.bin": {
                "bytes": 208628460,
                "sha256": "df835728b7dbeaecf26781948a27f8ba4033c5f52e0621ca7139155375756099",
            },
            "index.json": {
                "bytes": 2416507,
                "sha256": "f950282d890962c2f369b24edd6553c68bebcd2647e1cebcae941ce91e832882",
            },
        },
    },
}
