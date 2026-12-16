"""Lectura en flujo de la copia de Uberon del HRA (N-Triples, unos 160 MB; ADR 0039).

Solo se guarda, de cada clase de Uberon, su etiqueta, sus sinónimos exactos, si está obsoleta y
sus referencias cruzadas a FMA (``oboInOwl:hasDbXref "FMA:…"``). El archivo se comprueba con su
suma SHA-256 antes de analizarlo.
"""

import re
from dataclasses import dataclass, field
from pathlib import Path

from ..fma.owl import sha256_of

SUBJECT = re.compile(r"^<http://purl\.obolibrary\.org/obo/UBERON_(\d+)> <([^>]+)> (.*) \.\s*$")
LITERAL = re.compile(r'^"((?:[^"\\]|\\.)*)"')
XREF = "http://www.geneontology.org/formats/oboInOwl#hasDbXref"
LABEL = "http://www.w3.org/2000/01/rdf-schema#label"
EXACT_SYNONYM = "http://www.geneontology.org/formats/oboInOwl#hasExactSynonym"
DEPRECATED = "http://www.w3.org/2002/07/owl#deprecated"


class UberonError(Exception):
    """El archivo no es la versión verificada o no se puede leer."""


@dataclass
class Uberon:
    labels: dict[str, str] = field(default_factory=dict)
    synonyms: dict[str, list[str]] = field(default_factory=dict)
    fma: dict[str, list[str]] = field(default_factory=dict)  # "UBERON:…" → ["FMA:…"]
    deprecated: set[str] = field(default_factory=set)


def _unescape(text: str) -> str:
    return re.sub(r"\\(.)", r"\1", text)


def read_uberon(path: Path, expected_sha256: str) -> Uberon:
    try:
        actual = sha256_of(path)
    except OSError as exc:
        raise UberonError(f"No se puede leer {path}: {exc}") from exc
    if actual != expected_sha256:
        raise UberonError(
            f"{path.name}: la suma SHA-256 no coincide con la verificada "
            f"({actual} ≠ {expected_sha256})."
        )
    uberon = Uberon()
    with path.open(encoding="utf-8") as handle:
        for line in handle:
            match = SUBJECT.match(line)
            if not match:
                continue
            term, predicate, value = f"UBERON:{match.group(1)}", match.group(2), match.group(3)
            literal = LITERAL.match(value)
            if predicate == DEPRECATED:
                if literal and literal.group(1) == "true":
                    uberon.deprecated.add(term)
                continue
            if literal is None:
                continue
            text = _unescape(literal.group(1))
            if predicate == XREF and text.startswith("FMA:"):
                uberon.fma.setdefault(term, []).append(text)
            elif predicate == LABEL:
                uberon.labels.setdefault(term, text)
            elif predicate == EXACT_SYNONYM:
                uberon.synonyms.setdefault(term, []).append(text)
    return uberon
