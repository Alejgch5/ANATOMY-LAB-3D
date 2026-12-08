import pytest
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.test import APIRequestFactory, force_authenticate
from rest_framework.views import APIView

from apps.accounts.models import User
from apps.accounts.permissions import IsAnatomyEditor, IsSystemAdmin, require_roles
from apps.accounts.roles import RoleCode

pytestmark = pytest.mark.django_db
factory = APIRequestFactory()


def build_view(permission: type) -> APIView:
    class ProtectedView(APIView):
        permission_classes = (permission,)

        def get(self, request):
            return Response({"ok": True})

    return ProtectedView.as_view()


def call(view, user: User | None = None) -> int:
    request = factory.get("/protected/")
    if user is not None:
        force_authenticate(request, user=user)
    return view(request).status_code


def test_anonymous_visitor_is_rejected() -> None:
    assert call(build_view(IsAnatomyEditor)) == 401


def test_student_cannot_access_editor_endpoints(student: User) -> None:
    assert call(build_view(IsAnatomyEditor), student) == 403


def test_editor_can_access_editor_endpoints(editor: User) -> None:
    assert call(build_view(IsAnatomyEditor), editor) == 200


def test_editor_cannot_access_system_admin_endpoints(editor: User) -> None:
    assert call(build_view(IsSystemAdmin), editor) == 403


def test_system_admin_can_access_any_role_endpoint(superuser: User) -> None:
    assert call(build_view(IsAnatomyEditor), superuser) == 200
    assert call(build_view(require_roles(RoleCode.TEACHER)), superuser) == 200


def test_public_endpoints_must_opt_in_explicitly() -> None:
    assert call(build_view(AllowAny)) == 200
