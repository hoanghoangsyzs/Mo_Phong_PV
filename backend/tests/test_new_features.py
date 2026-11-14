import io
import json
import unittest
from unittest.mock import patch
import test_project_fixes as fixtures
from fastapi import HTTPException, Response, UploadFile
from pydantic import ValidationError
from app.main import app, create_session, submit_and_evaluate, finalize, list_question_bank
from app.auth import admin_user
from app.models import User, ReviewedCandidateContext, ManagedQuestion, InterviewContextSnapshot, PracticeTask, PracticeAttempt
from app.schemas import SessionCreate, AnswerSubmit, JobDescriptionCreate
from app.feature_schemas import CandidateApproval, QuestionWrite, QuestionUpdate, PracticeSubmission
from app.feature_routes import (prepare_cv, approve_candidate_context, get_candidate_context, clear_candidate_context,
    preview_context, admin_questions, add_question, edit_question, list_tasks, practice, get_learning_progress)
from app.services.question_bank import active_questions, seed_question_bank
from app.services.learning import comparison_key
from app.services.evaluation import evaluate_answer
from app.services.rubrics import DEFAULT_RUBRIC


class NewFeatureTests(unittest.TestCase):
    def setUp(self):
        fixtures.Base.metadata.drop_all(bind=fixtures.TEST_ENGINE)
        fixtures.Base.metadata.create_all(bind=fixtures.TEST_ENGINE)
        self.db=fixtures.TestSession()
        self.user=User(name='Learner',email='learner@test.example',role='user',provider='local')
        self.other=User(name='Other',email='other@test.example',role='user',provider='local')
        self.admin=User(name='Admin',email='admin@test.example',role='admin',provider='local')
        self.db.add_all([self.user,self.other,self.admin]);self.db.commit()
        self.patches=[patch('app.main.generate_interview_questions_with_gemini',return_value=None),
            patch('app.main.evaluate_answer_with_gemini',return_value=None),patch('app.feature_routes.evaluate_answer_with_gemini',return_value=None),
            patch('app.services.report.summarize_final_report_with_gemini',return_value=None)]
        for p in self.patches:p.start()

    def tearDown(self):
        for p in reversed(self.patches):p.stop()
        self.db.close()

    def approved(self,user=None,**kwargs):
        return approve_candidate_context(CandidateApproval(position='Backend Developer',skills=kwargs.get('skills',['Python']),projects=kwargs.get('projects',['Dự án API thư viện bằng Python']),approved=True),user=user or self.user,db=self.db)

    def session(self,**kwargs):
        return create_session(SessionCreate(candidate_name='Learner',question_mode='bank',**kwargs),user=self.user,db=self.db)

    def finish(self,session,voice=False):
        for i in range(session.total_questions):
            submit_and_evaluate(session.id,AnswerSubmit(question_index=i,transcript='Đầu tiên tôi làm rõ yêu cầu của dự án. Tôi thiết kế API và kiểm tra dữ liệu. Cuối cùng đo kết quả bằng unit test để xử lý lỗi trước khi triển khai.',answer_source='voice' if voice else 'text_fallback',audio_duration=5 if voice else None),user=self.user,db=self.db)
        return finalize(session.id,user=self.user,db=self.db).report

    def question(self,**kwargs):
        body={'position':'Backend Developer','level':'Junior','group':'API','text':'Bạn thiết kế API xử lý lỗi ra sao?','keywords':['validation','HTTP'], 'skills':['REST API'], 'difficulty':'Trung bình','sample_answer':'Kiểm tra validation và trả mã HTTP phù hợp.'}
        body.update(kwargs)
        return add_question(QuestionWrite(**body),user=self.admin,db=self.db)

    def test_cv_preparation_is_transient_and_works_without_gemini(self):
        text='Dự án API quản lý thư viện dùng Python và FastAPI. Thiết kế REST API, dùng SQL và Git; có unit test cho luồng thêm sách.'
        result=prepare_cv(Response(),UploadFile(filename='cv.txt',file=io.BytesIO(text.encode())),position='Backend Developer',user=self.user)
        self.assertIn('Python',result['skills']);self.assertEqual(result['source'],'local_extraction')
        self.assertIsNone(self.db.get(ReviewedCandidateContext,self.user.id))

    def test_cv_approval_requires_explicit_true_and_nonempty_facts(self):
        for body in [dict(position='Backend',skills=['Python']),dict(position='Backend',skills=['Python'],approved=False),dict(position='Backend',skills=[],projects=[],approved=True)]:
            with self.assertRaises(ValidationError):CandidateApproval(**body)
        self.approved();self.assertEqual(get_candidate_context(user=self.user,db=self.db)['context']['skills'],['Python'])

    def test_reviewed_context_is_private_and_can_be_cleared(self):
        self.approved();self.assertIsNone(get_candidate_context(user=self.other,db=self.db)['context'])
        clear_candidate_context(user=self.other,db=self.db);self.assertIsNotNone(self.db.get(ReviewedCandidateContext,self.user.id))
        clear_candidate_context(user=self.user,db=self.db);self.assertIsNone(self.db.get(ReviewedCandidateContext,self.user.id))

    def test_jd_gap_preview_and_cross_user_jd_denied(self):
        self.approved()
        jd=fixtures.create_job_description(JobDescriptionCreate(title='Backend',description='Python, Docker và PostgreSQL'),user=self.user,db=self.db)
        context=preview_context(jd.id,user=self.user,db=self.db)
        self.assertIn('Python',context['matched_skills']);self.assertIn('Docker',context['skills_to_verify'])
        with self.assertRaises(HTTPException) as caught:preview_context(jd.id,user=self.other,db=self.db)
        self.assertEqual(caught.exception.status_code,404)

    def test_session_requires_approval_before_using_cv(self):
        with self.assertRaises(HTTPException):self.session(use_candidate_context=True)
        self.assertEqual(self.db.query(InterviewContextSnapshot).count(),0)

    def test_cv_and_jd_context_reaches_question_prompt_and_snapshot_is_immutable(self):
        self.approved()
        jd=fixtures.create_job_description(JobDescriptionCreate(title='Backend',description='Python, Docker'),user=self.user,db=self.db)
        with patch('app.main.generate_interview_questions_with_gemini',return_value=None) as generated:
            s=create_session(SessionCreate(candidate_name='Learner',use_candidate_context=True,job_description_id=jd.id),user=self.user,db=self.db)
        self.assertIn('Docker',generated.call_args.kwargs['candidate_context'])
        self.assertIn('API thư viện',generated.call_args.kwargs['candidate_context'])
        original=self.db.get(InterviewContextSnapshot,s.id).context_json
        self.approved(skills=['Java'],projects=['Dự án khác'])
        self.assertEqual(self.db.get(InterviewContextSnapshot,s.id).context_json,original)

    def test_candidate_facts_are_not_used_unless_session_opted_in(self):
        self.approved();s=self.session()
        context=json.loads(self.db.get(InterviewContextSnapshot,s.id).context_json)
        self.assertIsNone(context['candidate'])

    def test_question_seed_is_idempotent_and_does_not_restore_archived_items(self):
        seed_question_bank(self.db);count=self.db.query(ManagedQuestion).count()
        seed_question_bank(self.db);self.assertEqual(self.db.query(ManagedQuestion).count(),count)
        self.db.query(ManagedQuestion).update({'is_active':False});self.db.commit();seed_question_bank(self.db)
        self.assertEqual(active_questions(self.db),[])

    def test_admin_crud_metadata_and_optimistic_revision(self):
        q=self.question();self.assertEqual(q['revision'],1)
        body={k:v for k,v in q.items() if k!='id'};body['text']='Bạn kiểm soát lỗi API và log thế nào?'
        updated=edit_question(q['id'],QuestionUpdate(**body),user=self.admin,db=self.db)
        self.assertEqual(updated['revision'],2)
        with self.assertRaises(HTTPException) as caught:edit_question(q['id'],QuestionUpdate(**body),user=self.admin,db=self.db)
        self.assertEqual(caught.exception.status_code,409)

    def test_admin_routes_have_backend_role_dependencies(self):
        from app.feature_routes import router
        self.assertIn('/api/admin/questions', app.openapi()['paths'])
        routes=[r for r in router.routes if getattr(r,'path','').startswith('/api/admin/questions')]
        self.assertEqual(len(routes),3)
        for route in routes:self.assertTrue(any(d.call is admin_user for d in route.dependant.dependencies))
        with self.assertRaises(HTTPException):admin_user(self.user)

    def test_rubric_validation_rejects_bad_weights_and_duplicate_metrics(self):
        q=self.question()
        body={k:v for k,v in q.items() if k not in {'id','revision'}}
        for rubric in [[dict(metric='keyword_score',weight=90,description='Từ khóa')],
                       [dict(metric='keyword_score',weight=50,description='A'),dict(metric='keyword_score',weight=50,description='B')]]:
            with self.assertRaises(ValidationError):QuestionWrite(**{**body,'rubric':rubric})

    def test_managed_bank_respects_position_level_difficulty_and_archive(self):
        q=self.question(position='QA Engineer',level='Senior',difficulty='Khó')
        self.assertEqual(len(active_questions(self.db,'QA Engineer','Senior','Khó')),1)
        self.assertEqual(active_questions(self.db,'QA Engineer','Junior','Khó'),[])
        self.assertEqual(active_questions(self.db,'QA Engineer','Senior','Dễ'),[])
        body={k:v for k,v in q.items() if k!='id'};body['is_active']=False
        edit_question(q['id'],QuestionUpdate(**body),user=self.admin,db=self.db)
        self.assertEqual(active_questions(self.db,'QA Engineer'),[])
        with self.assertRaises(HTTPException):self.session(position='QA Engineer',level='Senior')

    def test_question_edits_do_not_mutate_existing_interviews(self):
        s=self.session();before=s.questions_json
        q=admin_questions(user=self.admin,db=self.db)[0]
        body={k:v for k,v in q.items() if k!='id'};body['text']='Câu hỏi mới sau khi tạo phiên là gì?'
        edit_question(q['id'],QuestionUpdate(**body),user=self.admin,db=self.db)
        self.db.refresh(s);self.assertEqual(s.questions_json,before)

    def test_custom_rubric_actually_changes_score(self):
        text='Tôi làm rõ yêu cầu trước khi triển khai tính năng. Sau đó chia nhỏ công việc, kiểm tra đầu vào và đo kết quả để xác nhận cách tiếp cận phù hợp.'
        zero=evaluate_answer(text,['Docker'],'Kỹ thuật',rubric=[dict(metric='keyword_score',weight=100,description='Từ khóa')])
        other=evaluate_answer(text,['Docker'],'Kỹ thuật',rubric=[dict(metric='coherence_score',weight=100,description='Mạch lạc')])
        self.assertEqual(zero.question_score,0);self.assertGreater(other.question_score,0)

    def test_finalization_assigns_up_to_three_tasks_and_repeat_does_not_duplicate(self):
        s=self.session();report=self.finish(s)
        self.assertEqual(len(report['practice_tasks']),3)
        self.assertEqual(self.db.query(PracticeTask).count(),3)
        again=finalize(s.id,user=self.user,db=self.db).report
        self.assertEqual(again,report);self.assertEqual(self.db.query(PracticeTask).count(),3)

    def test_task_baseline_and_attempt_use_same_text_only_scoring(self):
        s=self.session();self.finish(s,voice=True)
        task=self.db.query(PracticeTask).first();q=json.loads(task.question_json)
        answer=self.db.get(fixtures.InterviewSession,s.id).answers[task.question_index]
        expected=evaluate_answer(answer.transcript,q['keywords'],q['group'],rubric=q['rubric']).question_score
        self.assertEqual(task.baseline_score,expected)
        result=practice(task.id,PracticeSubmission(transcript=answer.transcript),user=self.user,db=self.db)
        self.assertEqual(result['latest_score'],expected)

    def test_practice_attempt_and_progress_are_user_scoped(self):
        s=self.session();self.finish(s);task=self.db.query(PracticeTask).first()
        with self.assertRaises(HTTPException):practice(task.id,PracticeSubmission(transcript='Không phải bài của tôi'),user=self.other,db=self.db)
        self.assertEqual(list_tasks(user=self.other,db=self.db),[])
        self.assertEqual(get_learning_progress(user=self.other,db=self.db)['total_attempts'],0)

    def test_attempt_history_and_status_persist(self):
        self.finish(self.session());task=self.db.query(PracticeTask).first();task.target_score=1;self.db.commit()
        result=practice(task.id,PracticeSubmission(transcript='Đầu tiên tôi phân tích yêu cầu. Tiếp theo làm rõ đầu vào, đề xuất cách xử lý, kiểm tra kết quả và trình bày ví dụ cụ thể.'),user=self.user,db=self.db)
        self.assertEqual(result['attempt_count'],1);self.assertEqual(result['status'],'completed')
        self.db.expire_all();self.assertEqual(self.db.query(PracticeAttempt).count(),1)
        p=get_learning_progress(user=self.user,db=self.db)
        self.assertEqual(p['total_attempts'],1);self.assertTrue(any(len(g['points'])==2 for g in p['groups']))

    def test_question_revision_or_difficulty_splits_comparison_groups(self):
        q=self.question();base=comparison_key(q,'Backend Developer','Junior')
        self.assertNotEqual(base,comparison_key({**q,'revision':2},'Backend Developer','Junior'))
        self.assertNotEqual(base,comparison_key({**q,'difficulty':'Khó'},'Backend Developer','Junior'))
        self.assertNotEqual(base,comparison_key(q,'Backend Developer','Senior'))

    def test_task_snapshot_survives_admin_edit(self):
        self.finish(self.session());task=self.db.query(PracticeTask).first();snapshot=task.question_json;key=task.comparison_key
        q=admin_questions(user=self.admin,db=self.db)[0]
        body={k:v for k,v in q.items() if k!='id'};body['rubric']=[dict(metric='keyword_score',weight=100,description='Rubric mới')]
        edit_question(q['id'],QuestionUpdate(**body),user=self.admin,db=self.db)
        self.db.refresh(task);self.assertEqual(task.question_json,snapshot);self.assertEqual(task.comparison_key,key)


    def test_mysql_snapshots_use_longtext_without_needing_a_database(self):
        from sqlalchemy.schema import CreateTable
        from sqlalchemy.dialects import mysql
        from app.models import InterviewSession, InterviewContextSnapshot, PracticeTask
        for model, count in [(InterviewSession, 2), (InterviewContextSnapshot, 1), (PracticeTask, 1)]:
            ddl = str(CreateTable(model.__table__).compile(dialect=mysql.dialect()))
            self.assertGreaterEqual(ddl.count("LONGTEXT"), count)

    def test_html_export_includes_rubric_and_assigned_practice_tasks(self):
        from app.main import export_report
        session = self.session()
        self.finish(session)
        response = export_report(session.id, format="html", user=self.user, db=self.db)
        text = response.body.decode("utf-8")
        self.assertIn("Rubric đã dùng", text)
        self.assertIn("Bài luyện sau phiên", text)
        self.assertIn("28%", text)

    def test_long_saved_jd_is_bounded_and_marked_as_truncated(self):
        self.approved()
        jd=fixtures.create_job_description(JobDescriptionCreate(title='Backend',description='Python ' * 1600,requirements='Docker ' * 1600),user=self.user,db=self.db)
        context=preview_context(jd.id,user=self.user,db=self.db)
        self.assertTrue(context['job_description_truncated'])
        self.assertEqual(len(context['job_description']),12000)
        self.assertIn('Docker',context['skills_to_verify'])


if __name__=='__main__':unittest.main()
