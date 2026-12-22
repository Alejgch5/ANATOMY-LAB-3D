"""Comparación de respuestas escritas (spotter; ADR 0040).

La respuesta y los nombres aceptados se comparan sin mayúsculas, tildes, signos ni artículos
iniciales. No hay coincidencia aproximada: aceptaría estructuras distintas de nombre parecido.

Las palabras de lado («izquierdo», «right»...) solo se descartan si ninguno de los nombres
aceptados las lleva: «ovario izquierdo» vale por «Ovario», pero «arteria coronaria derecha» no
vale por «Arteria coronaria izquierda».
"""

import re
import unicodedata

ARTICLES = frozenset({"el", "la", "los", "las", "the"})
SIDE_WORDS = frozenset(
    {
        "izquierdo",
        "izquierda",
        "izquierdos",
        "izquierdas",
        "derecho",
        "derecha",
        "derechos",
        "derechas",
        "left",
        "right",
    }
)
NON_ALPHANUMERIC = re.compile(r"[^0-9a-z]+")


def normalize(text: str) -> str:
    decomposed = unicodedata.normalize("NFKD", text.casefold())
    plain = "".join(char for char in decomposed if not unicodedata.combining(char))
    words = NON_ALPHANUMERIC.sub(" ", plain).split()
    while words and words[0] in ARTICLES:
        words.pop(0)
    return " ".join(words)


def has_side_word(normalized: str) -> bool:
    return any(word in SIDE_WORDS for word in normalized.split())


def without_side_words(normalized: str) -> str:
    return " ".join(word for word in normalized.split() if word not in SIDE_WORDS)


def accepted_key(names: list[str]) -> dict:
    """Clave de corrección de una pregunta de spotter a partir de sus nombres aceptados."""
    accepted = sorted({value for value in (normalize(name) for name in names) if value})
    return {"accepted": accepted, "strip_sides": not any(map(has_side_word, accepted))}


def matches(answer: str, key: dict) -> bool:
    value = normalize(answer)
    if key.get("strip_sides"):
        value = without_side_words(value)
    return bool(value) and value in key["accepted"]
