"""Regression coverage for interview completion, recovery and transcript scoring."""
import json
import unittest
from datetime import timezone
from unittest.mock import patch

import test_project_fixes as fixtures
from fastapi import HTTPException
from pydantic import ValidationError
from app.main import create_session, submit_and_evaluate, finalize, get_session_progress
from app.models import User, InterviewAnswer, SessionSkillAnalysis
from app.schemas import SessionCreate, SessionOut, AnswerSubmit
from app.services.evaluation import evaluate_answer, _occurrences
from app.questions import QUESTION_BANK


class InterviewRegressionTests(unittest.TestCase):
    def setUp(self):
        fixtures.Base.metadata.drop_all(bind=fixtures.TEST_ENGINE)
        fixtures.Base.metadata.create_all(bind=fixtures.TEST_ENGINE)
        self.db = fixtures.TestSession()
        self.patches = [patch('app.main.generate_interview_questions_with_gemini', return_value=None),
                        patch('app.main.evaluate_answer_with_gemini', return_value=None),
                        patch('app.services.report.summarize_final_report_with_gemini', return_value=None)]
        for p in self.patches: p.start()
        self.user = User(name='Regression', email='regression@example.test', provider='local', role='user')
        self.db.add(self.user); self.db.commit(); self.db.refresh(self.user)
        self.session = create_session(SessionCreate(candidate_name='Regression'), user=self.user, db=self.db)

    def tearDown(self):
        for p in reversed(self.patches): p.stop()
        self.db.close()

    def answer(self, index):
        return submit_and_evaluate(self.session.id, AnswerSubmit(question_index=index,
            transcript='Tôi đã thiết kế API cho dự án. Đầu tiên làm rõ yêu cầu. Sau đó kiểm tra kết quả bằng unit test.',
            answer_source='text_fallback'), user=self.user, db=self.db)

    def finish_all(self):
        for i in range(self.session.total_questions): self.answer(i)
        return finalize(self.session.id, user=self.user, db=self.db)

    def test_empty_session_cannot_finalize(self):
        with self.assertRaises(HTTPException) as caught: finalize(self.session.id, user=self.user, db=self.db)
        self.assertEqual(caught.exception.status_code, 409)
        self.assertEqual(self.session.status, 'active')
        self.assertIsNone(self.session.ended_at)

    def test_partial_session_cannot_finalize(self):
        self.answer(4)
        with self.assertRaises(HTTPException): finalize(self.session.id, user=self.user, db=self.db)
        self.assertIsNone(self.session.final_report_json)

    def test_timestamp_and_report_are_unchanged_on_repeat_finalize(self):
        first=self.finish_all(); timestamp=self.session.ended_at
        skill_count=self.db.query(SessionSkillAnalysis).count()
        second=finalize(self.session.id, user=self.user, db=self.db)
        self.assertEqual(first.report, second.report)
        self.assertEqual(self.session.ended_at, timestamp)
        self.assertEqual(first.report['session_info']['ended_at'], timestamp.replace(tzinfo=timezone.utc).isoformat())
        self.assertEqual(self.db.query(SessionSkillAnalysis).count(), skill_count)

    def test_final_summary_provider_called_once(self):
        for i in range(self.session.total_questions): self.answer(i)
        with patch('app.services.report.summarize_final_report_with_gemini', return_value=None) as provider:
            finalize(self.session.id, user=self.user, db=self.db)
            finalize(self.session.id, user=self.user, db=self.db)
        self.assertEqual(provider.call_count, 1)

    def test_progress_returns_first_unanswered_and_requires_owner(self):
        self.answer(0); self.answer(2)
        result=get_session_progress(self.session.id, user=self.user, db=self.db)
        self.assertEqual(result['answered_indices'], [0,2])
        self.assertEqual(result['next_question_index'], 1)
        other=User(id=self.user.id+1,role='user')
        with self.assertRaises(HTTPException) as caught: get_session_progress(self.session.id,user=other,db=self.db)
        self.assertEqual(caught.exception.status_code, 403)

    def test_fully_answered_active_session_can_retry_finalization(self):
        for i in range(self.session.total_questions): self.answer(i)
        self.assertIsNone(get_session_progress(self.session.id,user=self.user,db=self.db)['next_question_index'])
        self.assertEqual(self.session.status,'active')
        finalize(self.session.id,user=self.user,db=self.db)
        self.assertEqual(self.session.status,'completed')

    def test_whitespace_answer_and_bad_durations_rejected(self):
        for text in [' ', '\n\t', '']:
            with self.assertRaises(ValidationError): AnswerSubmit(question_index=0,transcript=text)
        for duration in [-10,0,float('inf'),float('nan'),3601]:
            with self.assertRaises(ValidationError): AnswerSubmit(question_index=0,transcript='valid',audio_duration=duration)
        self.assertEqual(self.db.query(InterviewAnswer).count(),0)

    def test_normalization_preserves_valid_text_and_rejects_blank_name(self):
        self.assertEqual(AnswerSubmit(question_index=0,transcript='  Nội dung  ').transcript,'Nội dung')
        with self.assertRaises(ValidationError): SessionCreate(candidate_name='   ')

    def test_session_wire_dates_have_utc_offset(self):
        wire=SessionOut.model_validate(self.session).model_dump(mode='json')
        self.assertTrue(wire['started_at'].endswith(('Z','+00:00')))

    def test_blank_content_scores_zero_even_when_called_directly(self):
        self.assertEqual(evaluate_answer(' \t', ['API'], 'Kỹ thuật').question_score,0)

    def test_filler_and_keywords_match_whole_words(self):
        self.assertEqual(_occurrences('là và trường từ hàm', 'à'),0)
        self.assertEqual(_occurrences('là và trường từ hàm', 'ờ'),0)
        self.assertEqual(_occurrences('là và trường từ hàm', 'ừ'),0)
        self.assertEqual(_occurrences('ờ tôi nghĩ ờ', 'ờ'),2)
        self.assertEqual(_occurrences('budget target', 'GET'),0)
        self.assertEqual(_occurrences('dùng get và POST', 'GET'),1)

    def test_keyword_stuffing_cannot_beat_reference_answer(self):
        q=QUESTION_BANK['Backend Developer'][1]
        stuffed=('REST resource HTTP GET POST PUT PATCH DELETE status code. '
            'đầu tiên thứ hai cuối cùng bước vì vậy tóm lại first then finally. '
            'tôi đã tôi từng trong dự án kết quả giải pháp tôi chọn vì do đó. ')*2
        score=evaluate_answer(stuffed,q['keywords'],q['group']).question_score
        reference=evaluate_answer(q['sample_answer'],q['keywords'],q['group']).question_score
        self.assertLessEqual(score,35)
        self.assertGreater(reference,score)
        self.assertGreater(reference,65)

    def test_repeating_answer_does_not_increase_score(self):
        q=QUESTION_BANK['Backend Developer'][1]
        score=evaluate_answer(q['sample_answer']*3,q['keywords'],q['group']).question_score
        self.assertLessEqual(score,50)


if __name__=='__main__': unittest.main()
