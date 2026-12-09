import re
import unicodedata


def normalize_search(text: str) -> str:
    """Minúsculas, sin tildes y con espacios simples: «Músculo  Bíceps» → «musculo biceps»."""
    decomposed = unicodedata.normalize("NFKD", text.casefold())
    without_marks = "".join(char for char in decomposed if not unicodedata.combining(char))
    return " ".join(without_marks.split())


def term_initial(normalized: str) -> str:
    """Letra del índice alfabético: la primera de ``normalized`` (a-z) o «#»."""
    first = normalized[:1]
    return first if "a" <= first <= "z" else "#"


_LEADING_TAG = re.compile(r"^\[[^\]]*\]\s*")


def glossary_key(text: str) -> str:
    """Clave del glosario: texto normalizado sin una etiqueta inicial entre corchetes.

    Así «[FICTICIO] Músculo de ejemplo» se ordena por la «m». Los términos anatómicos
    reales no empiezan por corchetes.
    """
    return _LEADING_TAG.sub("", normalize_search(text))
