"""Lectura de ``TA2.csv`` de Z-Anatomy: términos de la Terminologia Anatomica 2 con su
traducción (la española, de Carlos Torres Villar).

Cada línea es un registro entre comillas con los campos separados por punto y coma:
``TA2ID;English;Latin;Français;Español;Portugues;Italiano;Parsi``.
"""

from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class Ta2Term:
    ta2_id: str
    english: str
    latin: str
    spanish: str


def read_ta2(path: Path) -> dict[str, Ta2Term]:
    """Términos por su nombre inglés en minúsculas (el primero gana si se repite)."""
    terms: dict[str, Ta2Term] = {}
    for raw in path.read_text(encoding="utf-8-sig").splitlines():
        line = raw.strip()
        if len(line) >= 2 and line[0] == '"' and line[-1] == '"':
            line = line[1:-1]
        fields = [field.strip() for field in line.split(";")]
        if len(fields) < 5 or not fields[0].isdigit() or not fields[1]:
            continue
        terms.setdefault(
            fields[1].lower(),
            Ta2Term(ta2_id=fields[0], english=fields[1], latin=fields[2], spanish=fields[4]),
        )
    return terms
