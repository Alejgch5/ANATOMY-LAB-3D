import unicodedata


def normalize_search(text: str) -> str:
    """Minúsculas, sin tildes y con espacios simples: «Músculo  Bíceps» → «musculo biceps»."""
    decomposed = unicodedata.normalize("NFKD", text.casefold())
    without_marks = "".join(char for char in decomposed if not unicodedata.combining(char))
    return " ".join(without_marks.split())
