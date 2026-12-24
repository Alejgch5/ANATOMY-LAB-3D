#!/usr/bin/env bash
# Sube la edición estática (ADR 0056) a la rama gh-pages, desde la que la sirve GitHub Pages.
#
# Hace un commit con el contenido de la carpeta del build, sin tocar el directorio de trabajo
# ni la rama actual. Encadena con el último de gh-pages (el envío no fuerza nada) y, como los
# modelos 3D ya están en el repositorio, solo viajan los archivos nuevos.
#
# Uso, desde la raíz del repositorio y después de compilar (docs/DEMO.md):
#   infrastructure/static-edition/publish-gh-pages.sh [carpeta] [remoto]
# PAGES_COMMIT_FOOTER, si existe, se añade al final del mensaje del commit.
set -euo pipefail

# Global: la trampa de salida se ejecuta cuando main ya ha terminado.
TMP_DIR=""
trap '[[ -z "$TMP_DIR" ]] || rm -rf "$TMP_DIR"' EXIT

main() {
  local dist="${1:-apps/web/dist-static}" remote="${2:-origin}" branch="gh-pages"
  if [[ ! -f "$dist/index.html" || ! -f "$dist/datos/indice.json" ]]; then
    echo "No hay una edición estática en $dist: compílala antes (docs/DEMO.md)." >&2
    exit 1
  fi

  local git_dir tree commit message
  git_dir="$(git rev-parse --absolute-git-dir)"
  TMP_DIR="$(mktemp -d)"

  # Un índice aparte con la carpeta del build como árbol de trabajo: el del repositorio no cambia.
  (
    cd "$dist"
    GIT_INDEX_FILE="$TMP_DIR/index" git --git-dir="$git_dir" --work-tree=. add --all --force .
    # Sin Jekyll: GitHub Pages sirve los archivos tal cual.
    GIT_INDEX_FILE="$TMP_DIR/index" git --git-dir="$git_dir" update-index --add \
      --cacheinfo "100644,$(git --git-dir="$git_dir" hash-object -w --stdin </dev/null),.nojekyll"
  )
  tree="$(GIT_INDEX_FILE="$TMP_DIR/index" git write-tree)"

  local parents=()
  if git fetch --quiet "$remote" "$branch" 2>/dev/null; then
    if [[ "$(git rev-parse 'FETCH_HEAD^{tree}')" == "$tree" ]]; then
      echo "gh-pages ya tiene exactamente esta edición: no hay nada que subir."
      return 0
    fi
    parents=(-p "$(git rev-parse FETCH_HEAD)")
  fi

  message="Edición estática de $(git rev-parse --short HEAD) ($(date -u +%F))"
  if [[ -n "${PAGES_COMMIT_FOOTER:-}" ]]; then
    message+=$'\n\n'"$PAGES_COMMIT_FOOTER"
  fi
  commit="$(git commit-tree "$tree" ${parents[@]+"${parents[@]}"} -m "$message")"
  git push "$remote" "$commit:refs/heads/$branch"
  echo "Subida a $branch: $commit ($(git ls-tree -r --name-only "$commit" | wc -l) archivos)."
}

main "$@"
