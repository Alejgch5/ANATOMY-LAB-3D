"""Reutilización de refresh tokens, purga de caducados y rotaciones simultáneas."""

import threading
from datetime import timedelta

import pytest
from django.conf import settings
from django.db import connection
from django.utils import timezone
from rest_framework_simplejwt.exceptions import InvalidToken
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken

from apps.accounts.models import User
from apps.accounts.tasks import flush_expired_tokens
from apps.accounts.tokens import issue_tokens, rotate_refresh_token
from apps.core.models import AuditAction, AuditLog

pytestmark = pytest.mark.django_db


def age_blacklist_entry(raw_refresh: str, seconds: int) -> None:
    """Simula que el token se rotó hace ``seconds`` segundos."""
    from rest_framework_simplejwt.tokens import UntypedToken

    jti = UntypedToken(raw_refresh, verify=False)["jti"]
    BlacklistedToken.objects.filter(token__jti=jti).update(
        blacklisted_at=timezone.now() - timedelta(seconds=seconds)
    )


def is_valid(raw_refresh: str) -> bool:
    try:
        rotate_refresh_token(raw_refresh)
    except InvalidToken:
        return False
    return True


def test_reusing_a_rotated_token_closes_every_session(student: User) -> None:
    first_session = issue_tokens(student)
    second_session = issue_tokens(student)
    _user, rotated = rotate_refresh_token(first_session.refresh)
    age_blacklist_entry(first_session.refresh, settings.AUTH_REFRESH_REUSE_LEEWAY_SECONDS + 5)

    with pytest.raises(InvalidToken):
        rotate_refresh_token(first_session.refresh)  # ¿robado? se cierra todo

    assert not is_valid(rotated.refresh)
    assert not is_valid(second_session.refresh)
    event = AuditLog.objects.get(action=AuditAction.SECURITY, target_id=str(student.pk))
    assert event.changes["event"] == "refresh_token_reuse"
    assert event.changes["revoked_sessions"] == 2


def test_reuse_within_the_leeway_is_only_rejected(student: User) -> None:
    session = issue_tokens(student)
    _user, rotated = rotate_refresh_token(session.refresh)

    with pytest.raises(InvalidToken):
        rotate_refresh_token(session.refresh)  # p. ej., dos pestañas a la vez

    assert is_valid(rotated.refresh)
    assert not AuditLog.objects.filter(action=AuditAction.SECURITY).exists()


def test_forged_tokens_never_revoke_sessions(student: User) -> None:
    session = issue_tokens(student)
    header, payload, signature = session.refresh.split(".")
    forged = f"{header}.{payload}.{signature[::-1]}"

    with pytest.raises(InvalidToken):
        rotate_refresh_token(forged)

    assert is_valid(session.refresh)


def test_reuse_through_the_api_clears_the_cookie(api_client, student: User) -> None:
    session = issue_tokens(student)
    rotate_refresh_token(session.refresh)
    age_blacklist_entry(session.refresh, settings.AUTH_REFRESH_REUSE_LEEWAY_SECONDS + 5)
    api_client.cookies[settings.AUTH_REFRESH_COOKIE["NAME"]] = session.refresh

    response = api_client.post("/api/v1/auth/refresh/")

    assert response.status_code == 401
    assert response.cookies[settings.AUTH_REFRESH_COOKIE["NAME"]].value == ""


def test_expired_refresh_tokens_are_purged(student: User) -> None:
    issue_tokens(student)
    OutstandingToken.objects.create(
        user=student,
        jti="caducado-ficticio",
        token="x",
        created_at=timezone.now() - timedelta(days=10),
        expires_at=timezone.now() - timedelta(days=1),
    )

    assert flush_expired_tokens.delay().get(timeout=5) == 1
    assert OutstandingToken.objects.filter(user=student).count() == 1


def test_the_purge_is_scheduled_daily() -> None:
    from config.celery import app

    app.loader.import_default_modules()
    schedule = settings.CELERY_BEAT_SCHEDULE["accounts.flush-expired-tokens"]
    assert schedule["task"] in app.tasks


@pytest.mark.django_db(transaction=True)
def test_concurrent_rotations_of_the_same_token_let_only_one_win() -> None:
    user = User.objects.create_user(
        email="concurrencia.ficticia@example.com",
        password="Ficticia-Segura-2026!",
        first_name="Ana",
        last_name="Prueba",
    )
    session = issue_tokens(user)
    barrier = threading.Barrier(2)
    results: list[object] = []

    def rotate() -> None:
        barrier.wait()
        try:
            results.append(rotate_refresh_token(session.refresh)[1])
        except InvalidToken as exc:
            results.append(exc)
        finally:
            connection.close()

    threads = [threading.Thread(target=rotate) for _ in range(2)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join(timeout=10)

    winners = [result for result in results if not isinstance(result, InvalidToken)]
    assert len(results) == 2
    assert len(winners) == 1
    # El perdedor cae dentro del margen: no cierra la sesión recién emitida.
    assert is_valid(winners[0].refresh)
