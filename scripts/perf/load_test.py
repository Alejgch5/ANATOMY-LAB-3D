#!/usr/bin/env python3
"""Prueba de carga ligera de la API (Fase 10, rendimiento), solo con la biblioteca estándar.

Varios hilos con conexiones persistentes recorren las rutas públicas más usadas durante un
tiempo fijo y se informa de las peticiones por segundo y de la latencia (p50, p95 y p99) por
ruta. Sirve para tener una línea base y dimensionar el servidor; no sustituye a una prueba de
carga con el tráfico real.

    python3 scripts/perf/load_test.py http://localhost:8080 --host anatomylab.example.com \\
        --concurrency 16 --seconds 30

Con --host se envía esa cabecera Host y X-Forwarded-Proto: https (como lo haría la CDN), para
probar un despliegue local sin certificado.
"""

from __future__ import annotations

import argparse
import http.client
import json
import statistics
import threading
import time
from collections import defaultdict
from urllib.parse import urlsplit

PATHS = [
    "/api/v1/health/live/",
    "/api/v1/anatomy/structures/?page_size=20",
    "/api/v1/anatomy/regions/",
    "/api/v1/anatomy/systems/",
    "/api/v1/learning/items/",
    "/api/v1/billing/plans/",
]


def first_structure_paths(base: str, headers: dict[str, str]) -> list[str]:
    """Añade la ficha y las relaciones de una estructura publicada, si las hay."""
    connection = open_connection(base)
    connection.request(
        "GET", "/api/v1/anatomy/structures/?page_size=1", headers=headers
    )
    response = connection.getresponse()
    body = response.read()
    connection.close()
    if response.status != 200:
        return []
    results = json.loads(body).get("results") or []
    if not results:
        return []
    structure = results[0]["id"]
    return [
        f"/api/v1/anatomy/structures/{structure}/",
        f"/api/v1/anatomy/structures/{structure}/relations/",
    ]


def open_connection(base: str) -> http.client.HTTPConnection:
    parts = urlsplit(base)
    factory = (
        http.client.HTTPSConnection
        if parts.scheme == "https"
        else http.client.HTTPConnection
    )
    return factory(parts.hostname, parts.port, timeout=30)


def worker(
    base: str,
    paths: list[str],
    headers: dict[str, str],
    deadline: float,
    offset: int,
    latencies: dict[str, list[float]],
    errors: dict[str, int],
    lock: threading.Lock,
) -> None:
    connection = open_connection(base)
    local_latencies: dict[str, list[float]] = defaultdict(list)
    local_errors: dict[str, int] = defaultdict(int)
    index = offset
    while time.monotonic() < deadline:
        path = paths[index % len(paths)]
        index += 1
        started = time.perf_counter()
        try:
            connection.request("GET", path, headers=headers)
            response = connection.getresponse()
            response.read()
            elapsed = (time.perf_counter() - started) * 1000
            if response.status == 200:
                local_latencies[path].append(elapsed)
            else:
                local_errors[path] += 1
        except (OSError, http.client.HTTPException):
            local_errors[path] += 1
            connection.close()
            connection = open_connection(base)
    connection.close()
    with lock:
        for path, values in local_latencies.items():
            latencies[path].extend(values)
        for path, count in local_errors.items():
            errors[path] += count


def percentile(values: list[float], fraction: float) -> float:
    ordered = sorted(values)
    return ordered[min(len(ordered) - 1, round(fraction * (len(ordered) - 1)))]


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("base", help="URL base, p. ej. http://localhost:8080")
    parser.add_argument("--host", help="Cabecera Host (y X-Forwarded-Proto: https)")
    parser.add_argument("--concurrency", type=int, default=8)
    parser.add_argument("--seconds", type=float, default=20)
    args = parser.parse_args()

    headers = {"Accept": "application/json", "Accept-Language": "es"}
    if args.host:
        headers |= {"Host": args.host, "X-Forwarded-Proto": "https"}
    paths = PATHS + first_structure_paths(args.base, headers)

    latencies: dict[str, list[float]] = defaultdict(list)
    errors: dict[str, int] = defaultdict(int)
    lock = threading.Lock()
    deadline = time.monotonic() + args.seconds
    threads = [
        threading.Thread(
            target=worker,
            args=(args.base, paths, headers, deadline, offset, latencies, errors, lock),
        )
        for offset in range(args.concurrency)
    ]
    started = time.monotonic()
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    elapsed = time.monotonic() - started

    total = sum(len(values) for values in latencies.values())
    failed = sum(errors.values())
    print(f"{args.concurrency} conexiones durante {elapsed:.1f} s")
    print(
        f"{'ruta':58} {'peticiones':>10} {'errores':>8} {'p50':>7} {'p95':>7} {'p99':>7}"
    )
    for path in paths:
        values = latencies.get(path, [])
        if values:
            p50, p95, p99 = (percentile(values, f) for f in (0.5, 0.95, 0.99))
            timing = f"{p50:6.1f}  {p95:6.1f}  {p99:6.1f}"
        else:
            timing = "     —       —       —"
        print(f"{path[:58]:58} {len(values):>10} {errors.get(path, 0):>8} {timing} ms")
    all_values = [value for values in latencies.values() for value in values]
    if all_values:
        print(
            f"Total: {total / elapsed:.0f} peticiones/s correctas, {failed} errores; "
            f"p50 {statistics.median(all_values):.1f} ms, "
            f"p95 {percentile(all_values, 0.95):.1f} ms, p99 {percentile(all_values, 0.99):.1f} ms"
        )
    return 1 if failed or not all_values else 0


if __name__ == "__main__":
    raise SystemExit(main())
