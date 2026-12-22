"""Cursos, inscripción, docentes, grupos, módulos y elementos (ADR 0046). Todo es FICTICIO."""

import pytest
from django.utils import timezone

from apps.assessments.models import Assessment
from apps.institutions.choices import CourseStatus
from apps.institutions.models import Course, CourseItem, Enrollment, Membership
from tests.anatomy.factories import publish
from tests.assessments.factories import make_lab
from tests.institutions.factories import (
    client_for,
    make_campus,
    make_course,
    make_module,
    make_user,
)
from tests.learning.factories import make_tour, make_world

pytestmark = pytest.mark.django_db

BASE = "/api/v1/courses/"


@pytest.fixture
def campus():
    return make_campus()


@pytest.fixture
def course(campus):
    return make_course(campus)


@pytest.fixture
def tour(editor, reviewer):
    world = make_world(editor, reviewer)
    return publish(make_tour(world, slug="recorrido-ficticio"), editor, reviewer)


@pytest.fixture
def lab(editor, reviewer):
    return make_lab(editor, reviewer)


def join(user, code):
    return client_for(user).post(f"{BASE}join/", {"code": code})


def test_the_creator_teaches_the_course_and_drafts_are_hidden_from_students(campus) -> None:
    draft = make_course(campus, status=CourseStatus.DRAFT)
    assert Enrollment.objects.get(course=draft).user == campus.teacher
    teacher = client_for(campus.teacher)
    assert [row["title"] for row in teacher.get(BASE).json()] == [draft.title]
    Enrollment.objects.create(course=draft, user=campus.student, role="STUDENT")
    assert client_for(campus.student).get(BASE).json() == []
    assert client_for(campus.student).get(f"{BASE}{draft.pk}/").status_code == 404
    assert client_for(campus.outsider).get(f"{BASE}{draft.pk}/").status_code == 404


def test_students_join_an_active_course_with_its_code(campus, course) -> None:
    response = join(campus.student, course.join_code.lower()[:4] + "-" + course.join_code[4:])
    assert response.status_code == 200, response.json()
    data = response.json()
    assert data["my_role"] == "STUDENT"
    assert data["join_code"] is None  # el código solo lo ven sus docentes
    assert data["teachers"] == [
        {"id": str(campus.teacher.pk), "first_name": "Diego", "last_name": "Ficticia"}
    ]
    assert Membership.objects.filter(
        user=campus.student, institution=campus.institution, role="STUDENT"
    ).exists()
    # Entrar otra vez no duplica nada.
    assert join(campus.student, course.join_code).status_code == 200
    assert Enrollment.objects.filter(course=course, user=campus.student).count() == 1


def test_joining_fails_with_a_wrong_code_or_a_closed_course(campus, course) -> None:
    response = join(campus.student, "AAAAAAAA")
    assert response.status_code == 400
    assert "code" in response.json()["errors"]
    course.join_enabled = False
    course.save()
    assert join(campus.student, course.join_code).json()["code"] == "joining_closed"
    course.join_enabled = True
    course.status = CourseStatus.ARCHIVED
    course.save()
    assert join(campus.student, course.join_code).json()["code"] == "joining_closed"
    assert join(campus.teacher, course.join_code).json()["code"] == "joining_closed"


def test_email_domains_require_a_verified_address_of_the_institution() -> None:
    campus = make_campus(domains=["universidad.example.com"])
    course = make_course(campus)
    response = join(campus.student, course.join_code)
    assert response.status_code == 403
    assert response.json()["code"] == "email_domain"
    member = make_user("alumno@alumnos.universidad.example.com", verified=False)
    assert join(member, course.join_code).json()["code"] == "email_not_verified"
    member.email_verified_at = timezone.now()
    member.save(update_fields=["email_verified_at"])
    assert join(member, course.join_code).status_code == 200


def test_a_student_can_leave_and_the_teacher_can_remove_students(campus, course) -> None:
    join(campus.student, course.join_code)
    client = client_for(campus.student)
    assert client.post(f"{BASE}{course.pk}/leave/").status_code == 204
    assert client.get(f"{BASE}{course.pk}/").status_code == 404
    join(campus.student, course.join_code)
    teacher = client_for(campus.teacher)
    assert teacher.delete(f"{BASE}{course.pk}/students/{campus.student.pk}/").status_code == 204
    assert not Enrollment.objects.filter(course=course, user=campus.student).exists()


def test_course_data_is_changed_by_its_teachers_and_the_institution_admin(campus, course) -> None:
    teacher = client_for(campus.teacher)
    response = teacher.patch(f"{BASE}{course.pk}/", {"term": "2026-2027", "code": "ANAT-101"})
    assert response.status_code == 200
    assert response.json()["term"] == "2026-2027"
    old_code = course.join_code
    regenerated = teacher.post(f"{BASE}{course.pk}/join-code/").json()["join_code"]
    assert regenerated != old_code
    admin = client_for(campus.admin)
    assert admin.patch(f"{BASE}{course.pk}/", {"status": "ARCHIVED"}).json()["status"] == "ARCHIVED"
    join(campus.student, regenerated)  # archivado: no admite estudiantes
    assert (
        client_for(campus.student).patch(f"{BASE}{course.pk}/", {"title": "x"}).status_code == 404
    )


def test_teachers_are_added_from_the_institution_and_one_always_remains(campus, course) -> None:
    admin = client_for(campus.admin)
    colleague = make_user("colega.ficticia@example.com")
    response = admin.post(f"{BASE}{course.pk}/teachers/", {"user": str(colleague.pk)})
    assert response.status_code == 400
    Membership.objects.create(institution=campus.institution, user=colleague, role="TEACHER")
    response = admin.post(f"{BASE}{course.pk}/teachers/", {"user": str(colleague.pk)})
    assert len(response.json()["teachers"]) == 2
    assert admin.delete(f"{BASE}{course.pk}/teachers/{campus.teacher.pk}/").status_code == 204
    response = admin.delete(f"{BASE}{course.pk}/teachers/{colleague.pk}/")
    assert response.json()["code"] == "last_teacher"


def test_groups_organise_students(campus, course) -> None:
    teacher = client_for(campus.teacher)
    group = teacher.post(f"{BASE}{course.pk}/groups/", {"name": "Grupo A"}).json()
    assert teacher.post(f"{BASE}{course.pk}/groups/", {"name": "grupo a"}).status_code == 400
    join(campus.student, course.join_code)
    url = f"{BASE}{course.pk}/students/{campus.student.pk}/"
    assert teacher.patch(url, {"group": group["id"]}, format="json").status_code == 204
    students = teacher.get(f"{BASE}{course.pk}/students/", {"group": group["id"]}).json()
    assert [row["user"]["email"] for row in students] == [campus.student.email]
    detail = client_for(campus.student).get(f"{BASE}{course.pk}/").json()
    assert detail["my_group"] == group["id"]
    assert [row["name"] for row in detail["groups"]] == ["Grupo A"]
    assert client_for(campus.student).get(f"{BASE}{course.pk}/students/").status_code == 403
    assert (
        teacher.patch(f"{BASE}{course.pk}/groups/{group['id']}/", {"name": "Grupo B"}).json()[
            "student_count"
        ]
        == 1
    )
    assert teacher.delete(f"{BASE}{course.pk}/groups/{group['id']}/").status_code == 204
    assert Enrollment.objects.get(course=course, user=campus.student).group is None


def test_modules_are_ordered_and_reordered(campus, course) -> None:
    teacher = client_for(campus.teacher)
    for title in ("Bloque 1", "Bloque 2", "Bloque 3"):
        teacher.post(f"{BASE}{course.pk}/modules/", {"title": title})
    modules = teacher.get(f"{BASE}{course.pk}/").json()["modules"]
    assert [module["title"] for module in modules] == ["Bloque 1", "Bloque 2", "Bloque 3"]
    last = modules[2]["id"]
    response = teacher.patch(f"{BASE}{course.pk}/modules/{last}/", {"position": 0})
    assert [module["title"] for module in response.json()["modules"]] == [
        "Bloque 3",
        "Bloque 1",
        "Bloque 2",
    ]
    assert teacher.delete(f"{BASE}{course.pk}/modules/{last}/").status_code == 204
    assert [m["position"] for m in teacher.get(f"{BASE}{course.pk}/").json()["modules"]] == [0, 1]
    assert (
        client_for(campus.admin).post(f"{BASE}{course.pk}/modules/", {"title": "x"}).status_code
        == 403
    )


def test_published_activities_are_added_as_items(campus, course, tour) -> None:
    module = make_module(course, campus.teacher)
    teacher = client_for(campus.teacher)
    url = f"{BASE}{course.pk}/items/"
    response = teacher.post(
        url,
        {
            "module": str(module.pk),
            "kind": "ACTIVITY",
            "activity_kind": "TOUR",
            "activity_slug": "recorrido-ficticio",
            "notes": "Repasad la ficha antes.",
        },
        format="json",
    )
    assert response.status_code == 201, response.json()
    item = response.json()
    assert item["activity"]["slug"] == "recorrido-ficticio"
    assert item["notes"] == "Repasad la ficha antes."
    missing = teacher.post(
        url,
        {
            "module": str(module.pk),
            "kind": "ACTIVITY",
            "activity_kind": "TOUR",
            "activity_slug": "no",
        },
        format="json",
    )
    assert missing.status_code == 400
    with_attempts = teacher.patch(f"{url}{item['id']}/", {"max_attempts": 2}, format="json")
    assert with_attempts.status_code == 400


def test_real_institutions_do_not_use_fictitious_content(tour) -> None:
    campus = make_campus(fictitious=False)
    course = make_course(campus)
    module = make_module(course, campus.teacher)
    response = client_for(campus.teacher).post(
        f"{BASE}{course.pk}/items/",
        {
            "module": str(module.pk),
            "kind": "ACTIVITY",
            "activity_kind": "TOUR",
            "activity_slug": "recorrido-ficticio",
        },
        format="json",
    )
    assert response.status_code == 400


def test_course_assessments_are_configured_by_the_teacher(campus, course, lab) -> None:
    module = make_module(course, campus.teacher)
    teacher = client_for(campus.teacher)
    url = f"{BASE}{course.pk}/items/"
    body = {
        "module": str(module.pk),
        "kind": "ASSESSMENT",
        "assessment": {
            "title": "[FICTICIO] Parcial",
            "kinds": ["SYSTEM", "IDENTIFY_3D"],
            "asset": str(lab.model.pk),
            "question_count": 4,
            "mode": "EXAM",
            "passing_percent": 50,
        },
        "max_attempts": 1,
        "due_at": (timezone.now() + timezone.timedelta(days=1)).isoformat(),
        "results_visibility": "AFTER_CLOSE",
    }
    response = teacher.post(url, body, format="json")
    assert response.status_code == 201, response.json()
    item = response.json()
    assert item["assessment"]["title"]["es"] == "[FICTICIO] Parcial"
    assessment = Assessment.objects.get(pk=item["assessment"]["id"])
    assert assessment.scope == "COURSE"
    # Resultados al cerrar: solo exámenes y con fecha límite.
    practice = {**body, "assessment": {**body["assessment"], "mode": "PRACTICE"}}
    assert teacher.post(url, practice, format="json").status_code == 400
    no_due = {**body, "due_at": None}
    assert teacher.post(url, no_due, format="json").status_code == 400
    three_d_without_model = {**body, "assessment": {**body["assessment"], "asset": None}}
    assert teacher.post(url, three_d_without_model, format="json").status_code == 400
    # La evaluación del curso no aparece en el laboratorio público.
    public = client_for(campus.student).get("/api/v1/assessments/").json()
    assert item["assessment"]["id"] not in str(public)


def test_archived_courses_admit_no_content_changes(campus, course) -> None:
    course.status = CourseStatus.ARCHIVED
    course.save()
    response = client_for(campus.teacher).post(f"{BASE}{course.pk}/modules/", {"title": "x"})
    assert response.status_code == 409
    assert response.json()["code"] == "course_archived"


def test_deleting_an_item_keeps_assessments_with_attempts(campus, course, lab) -> None:
    from apps.institutions import courses as services

    module = make_module(course, campus.teacher)
    kept = services.add_assessment_item(
        campus.teacher,
        module,
        {"title": "[FICTICIO] Con intentos", "kinds": ["SYSTEM"], "question_count": 2},
        {},
    )
    dropped = services.add_assessment_item(
        campus.teacher,
        module,
        {"title": "[FICTICIO] Sin intentos", "kinds": ["SYSTEM"], "question_count": 2},
        {},
    )
    join(campus.student, course.join_code)
    services.start_course_attempt(campus.student, kept)
    kept_assessment, dropped_assessment = kept.assessment_id, dropped.assessment_id
    teacher = client_for(campus.teacher)
    assert teacher.delete(f"{BASE}{course.pk}/items/{kept.pk}/").status_code == 204
    assert teacher.delete(f"{BASE}{course.pk}/items/{dropped.pk}/").status_code == 204
    assert Assessment.objects.filter(pk=kept_assessment).exists()
    assert not Assessment.objects.filter(pk=dropped_assessment).exists()
    assert not CourseItem.objects.exists()


def test_course_counts_in_the_list(campus, course) -> None:
    join(campus.student, course.join_code)
    row = client_for(campus.teacher).get(BASE).json()[0]
    assert row["counts"] == {"students": 1, "teachers": 1, "items": 0}
    assert Course.objects.count() == 1
