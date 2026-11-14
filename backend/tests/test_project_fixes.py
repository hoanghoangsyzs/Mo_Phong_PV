import json
import os
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool


BACKEND_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_DIR))
os.environ["DATABASE_URL"] = "sqlite://"
os.environ["APP_ENV"] = "test"
os.environ["GEMINI_API_KEY"] = ""
os.environ["GEMINI_MODEL"] = ""
os.environ["APP_SECRET_KEY"] = "unit-test-secret-key"
os.environ["ADMIN_BOOTSTRAP_TOKEN"] = "one-time-test-bootstrap-code"

from app.database import Base, engine as APP_ENGINE  # noqa: E402
from app.main import (  # noqa: E402
    app,
    create_job_description,
    create_prepared_answer,
    create_session,
    delete_job_description,
    delete_prepared_answer,
    export_report,
    get_profile,
    list_job_descriptions,
    list_prepared_answers,
    register,
    update_job_description,
    update_prepared_answer,
    update_profile,
)
from app.models import InterviewSession, User  # noqa: E402
from app.schemas import (  # noqa: E402
    CandidateProfileUpdate,
    JobDescriptionCreate,
    PreparedAnswerCreate,
    RegisterIn,
    SessionCreate,
)
from app.services.gemini import GeminiQuestionGenerationError  # noqa: E402
from app.services import gemini as gemini_service  # noqa: E402
from fastapi import HTTPException  # noqa: E402

APP_ENGINE.dispose()


TEST_ENGINE = create_engine(
    "sqlite://",
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
TestSession = sessionmaker(autocommit=False, autoflush=False, bind=TEST_ENGINE)


class ProjectFixTests(unittest.TestCase):
    def setUp(self):
        Base.metadata.drop_all(bind=TEST_ENGINE)
        Base.metadata.create_all(bind=TEST_ENGINE)
        self.db = TestSession()

    def tearDown(self):
        self.db.close()
        TEST_ENGINE.dispose()

    def register(self, email="person@example.com", **extra):
        return register(
            RegisterIn(
                name="Test Person",
                email=email,
                password="test-password-123",
                **extra,
            ),
            db=self.db,
        )

    def test_admin_creation_requires_one_time_configured_bootstrap_code(self):
        regular = self.register()
        self.assertEqual(regular.user.role, "user")

        with self.assertRaises(HTTPException) as invalid:
            self.register("wrong@example.com", admin_bootstrap_token="wrong")
        self.assertEqual(invalid.exception.status_code, 403)

        admin = self.register(
            "admin@example.com",
            admin_bootstrap_token="one-time-test-bootstrap-code",
        )
        self.assertEqual(admin.user.role, "admin")

        with self.assertRaises(HTTPException) as reused:
            self.register(
                "second-admin@example.com",
                admin_bootstrap_token="one-time-test-bootstrap-code",
            )
        self.assertEqual(reused.exception.status_code, 409)

    def test_gemini_failure_starts_a_session_from_question_bank(self):
        user = self.register().user
        with patch(
            "app.main.generate_interview_questions_with_gemini",
            side_effect=GeminiQuestionGenerationError("offline"),
        ):
            session = create_session(
                SessionCreate(
                    candidate_name="Test Person",
                    position="Backend Developer",
                    level="Junior",
                    job_description="Build APIs and use MySQL",
                ),
                user=user,
                db=self.db,
            )
        self.assertEqual(session.question_source, "question_bank_fallback")
        self.assertGreater(session.total_questions, 0)
        self.assertEqual(session.job_description, "Build APIs and use MySQL")

    def test_saved_job_description_is_included_in_gemini_question_prompt(self):
        generated = {
            "questions": [
                {"group": "Tình huống", "text": f"Câu hỏi {index}", "keywords": ["API", "SQL", "team", "tradeoff"]}
                for index in range(5)
            ]
        }
        with patch.object(gemini_service, "gemini_enabled", return_value=True), patch.object(
            gemini_service, "_generate_json", return_value=generated
        ) as generate_json:
            result = gemini_service.generate_interview_questions_with_gemini(
                "Backend Developer",
                "Junior",
                job_description="Thiết kế REST API, xử lý MySQL và phối hợp nhóm.",
            )
        self.assertEqual(len(result), 5)
        self.assertIn("Thiết kế REST API, xử lý MySQL", generate_json.call_args.args[0])

    def test_export_uses_header_auth_and_escapes_html_content(self):
        user = self.register().user
        session = InterviewSession(
            user_id=user.id,
            candidate_name="<script>alert(1)</script>",
            position="Backend Developer",
            level="Junior",
            total_questions=1,
            final_report_json=json.dumps({
                "session_info": {
                    "candidate_name": "<script>alert(1)</script>",
                    "position": "<img src=x onerror=alert(1)>",
                    "level": "Junior",
                },
                "overview": {
                    "total_score": 70,
                    "grade_label": "Khá",
                    "overall_comment": "<script>report()</script>",
                },
                "per_question": [{
                    "stt": 1,
                    "group": "Kỹ thuật",
                    "question": "Question",
                    "answer_summary": "<b>unsafe</b>",
                    "content_score": 10,
                    "keyword_score": 10,
                    "structure_score": 10,
                    "star_score": 10,
                    "question_score": 70,
                    "short_feedback": "<script>feedback()</script>",
                }],
            }),
        )
        self.db.add(session)
        self.db.commit()
        self.db.refresh(session)

        route = app.openapi()["paths"]["/api/sessions/{session_id}/export"]["get"]
        parameters = route.get("parameters", [])
        self.assertIn("authorization", [item["name"].lower() for item in parameters])
        self.assertNotIn("token", [item["name"].lower() for item in parameters])

        response = export_report(session.id, format="html", user=user, db=self.db)
        self.assertNotIn("<script>", response.body.decode("utf-8").lower())
        self.assertIn("&lt;script&gt;", response.body.decode("utf-8"))
        self.assertIn("&lt;img", response.body.decode("utf-8"))

    def test_profile_and_demo_pages_save_user_scoped_data(self):
        first = self.register().user
        profile = update_profile(
            CandidateProfileUpdate(
                target_position="Backend Developer",
                skills_text="Python, SQL",
                experience_summary="Built a training project",
            ),
            user=first,
            db=self.db,
        )
        self.assertEqual(profile.skills_text, "Python, SQL")
        self.assertEqual(get_profile(user=first, db=self.db).target_position, "Backend Developer")

        jd = create_job_description(
            JobDescriptionCreate(title="Backend Intern", company="Example", description="Build APIs", requirements="Python"),
            user=first,
            db=self.db,
        )
        jd = update_job_description(
            jd.id,
            JobDescriptionCreate(title="Backend Developer", company="Example", description="Own APIs", requirements="Python, SQL"),
            user=first,
            db=self.db,
        )
        self.assertEqual(jd.title, "Backend Developer")

        answer = create_prepared_answer(
            PreparedAnswerCreate(question="Tell me about yourself", answer="I built a project."),
            user=first,
            db=self.db,
        )
        answer = update_prepared_answer(
            answer.id,
            PreparedAnswerCreate(question="Tell me about yourself", answer="I built an API project."),
            user=first,
            db=self.db,
        )
        self.assertEqual(answer.answer, "I built an API project.")

        second = self.register("second@example.com").user
        self.assertEqual(list_job_descriptions(user=second, db=self.db), [])
        self.assertEqual(list_prepared_answers(user=second, db=self.db), [])
        self.assertEqual(get_profile(user=second, db=self.db).skills_text, "")
        with self.assertRaises(HTTPException) as forbidden_delete:
            delete_job_description(jd.id, user=second, db=self.db)
        self.assertEqual(forbidden_delete.exception.status_code, 404)
        with self.assertRaises(HTTPException) as forbidden_answer_delete:
            delete_prepared_answer(answer.id, user=second, db=self.db)
        self.assertEqual(forbidden_answer_delete.exception.status_code, 404)

        delete_job_description(jd.id, user=first, db=self.db)
        delete_prepared_answer(answer.id, user=first, db=self.db)
        self.assertEqual(list_job_descriptions(user=first, db=self.db), [])
        self.assertEqual(list_prepared_answers(user=first, db=self.db), [])


if __name__ == "__main__":
    unittest.main()
