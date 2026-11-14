import json
from dataclasses import asdict
from datetime import datetime
from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile
from sqlalchemy import update
from sqlalchemy.orm import Session
from app.auth import current_user, admin_user
from app.database import get_db
from app.models import ReviewedCandidateContext, ManagedQuestion, PracticeTask, PracticeAttempt, User
from app.feature_schemas import CandidateApproval, QuestionWrite, QuestionUpdate, PracticeSubmission
from app.services.cv_parser import MAX_CV_FILE_BYTES, CVFileError, extract_cv_text
from app.services.candidate_context import extract_candidate_facts, context_dict, resolve_context
from app.services.question_bank import seed_question_bank, question_snapshot
from app.services.learning import learning_progress, task_dict
from app.services.evaluation import evaluate_answer
from app.services.gemini import evaluate_answer_with_gemini

router = APIRouter(prefix="/api")


@router.post("/cv/prepare")
def prepare_cv(response: Response, cv_file: UploadFile = File(...), position: str = Form(min_length=1, max_length=255),
               user: User = Depends(current_user)):
    response.headers["Cache-Control"] = "no-store"
    if not position.strip():
        raise HTTPException(422, "Hãy nhập vị trí mục tiêu.")
    content = cv_file.file.read(MAX_CV_FILE_BYTES+1)
    if len(content) > MAX_CV_FILE_BYTES:
        raise HTTPException(413, "Tệp CV vượt quá dung lượng tối đa 10 MB.")
    try:
        text = extract_cv_text(cv_file.filename or "", content)
    except CVFileError as exc:
        raise HTTPException(422, str(exc)) from exc
    return extract_candidate_facts(text, position.strip())


@router.get("/candidate-context")
def get_candidate_context(user: User = Depends(current_user), db: Session = Depends(get_db)):
    row = db.get(ReviewedCandidateContext, user.id)
    return {"context": context_dict(row) if row else None}


@router.put("/candidate-context")
def approve_candidate_context(body: CandidateApproval, user: User = Depends(current_user), db: Session = Depends(get_db)):
    row = db.get(ReviewedCandidateContext, user.id)
    if row is None:
        row = ReviewedCandidateContext(user_id=user.id)
        db.add(row)
    row.position = body.position
    row.skills_json = json.dumps(body.skills, ensure_ascii=False)
    row.projects_json = json.dumps(body.projects, ensure_ascii=False)
    row.approved_at = datetime.utcnow()
    db.commit()
    db.refresh(row)
    return {"context": context_dict(row)}


@router.delete("/candidate-context", status_code=204)
def clear_candidate_context(user: User = Depends(current_user), db: Session = Depends(get_db)):
    row = db.get(ReviewedCandidateContext, user.id)
    if row:
        db.delete(row)
        db.commit()
    return Response(status_code=204)


@router.get("/interview-context")
def preview_context(job_description_id: int | None = None, user: User = Depends(current_user), db: Session = Depends(get_db)):
    return resolve_context(db, user.id, job_description_id, use_candidate_context=db.get(ReviewedCandidateContext, user.id) is not None)


def write_values(body, user_id):
    return {"position": body.position, "level": body.level, "group": body.group, "text": body.text,
            "keywords_json": json.dumps(body.keywords, ensure_ascii=False), "skills_json": json.dumps(body.skills, ensure_ascii=False),
            "rubric_json": json.dumps([r.model_dump() for r in body.rubric], ensure_ascii=False), "difficulty": body.difficulty,
            "sample_answer": body.sample_answer, "answer_tips_json": json.dumps(body.answer_tips, ensure_ascii=False),
            "is_active": body.is_active, "updated_by": user_id, "updated_at": datetime.utcnow()}


@router.get("/admin/questions")
def admin_questions(user: User = Depends(admin_user), db: Session = Depends(get_db)):
    seed_question_bank(db)
    return [question_snapshot(q) for q in db.query(ManagedQuestion).order_by(ManagedQuestion.id).all()]


@router.post("/admin/questions", status_code=201)
def add_question(body: QuestionWrite, user: User = Depends(admin_user), db: Session = Depends(get_db)):
    row = ManagedQuestion(**write_values(body, user.id), revision=1)
    db.add(row)
    db.commit()
    db.refresh(row)
    return question_snapshot(row)


@router.put("/admin/questions/{question_id}")
def edit_question(question_id: int, body: QuestionUpdate, user: User = Depends(admin_user), db: Session = Depends(get_db)):
    row = db.get(ManagedQuestion, question_id)
    if not row:
        raise HTTPException(404, "Không tìm thấy câu hỏi.")
    values = write_values(body, user.id)
    values["revision"] = body.revision + 1
    result = db.execute(update(ManagedQuestion).where(ManagedQuestion.id == question_id, ManagedQuestion.revision == body.revision).values(**values))
    if result.rowcount != 1:
        db.rollback()
        raise HTTPException(409, "Câu hỏi đã được người khác sửa. Hãy tải lại trước khi lưu.")
    db.commit()
    db.refresh(row)
    return question_snapshot(row)


@router.get("/learning/tasks")
def list_tasks(user: User = Depends(current_user), db: Session = Depends(get_db)):
    tasks = db.query(PracticeTask).filter_by(user_id=user.id).order_by(PracticeTask.created_at.desc(), PracticeTask.id.desc()).all()
    return [task_dict(db, task) for task in tasks]


@router.get("/learning/progress")
def get_learning_progress(user: User = Depends(current_user), db: Session = Depends(get_db)):
    return learning_progress(db, user.id)


@router.post("/learning/tasks/{task_id}/attempts", status_code=201)
def practice(task_id: int, body: PracticeSubmission, user: User = Depends(current_user), db: Session = Depends(get_db)):
    task = db.query(PracticeTask).filter_by(id=task_id, user_id=user.id).first()
    if not task:
        raise HTTPException(404, "Không tìm thấy bài luyện của bạn.")
    question = json.loads(task.question_json)
    result = evaluate_answer(body.transcript, question.get("keywords", []), question["group"], rubric=question.get("rubric"))
    feedback = evaluate_answer_with_gemini(position=task.position, level=task.level,
        question_group=question["group"], question_text=question["text"], expected_keywords=question.get("keywords", []),
        transcript=body.transcript, rule_score=result.question_score, rule_feedback=result.short_feedback,
        missing_keywords=result.missing_keywords, reference_answer=question.get("sample_answer", ""), rubric=question.get("rubric"))
    data = asdict(result)
    data["feedback_source"] = "gemini" if feedback and feedback.short_feedback else "rubric"
    if feedback and feedback.short_feedback:
        data["short_feedback"] = feedback.short_feedback
    attempt = PracticeAttempt(task_id=task.id, transcript=body.transcript, score=result.question_score,
                              result_json=json.dumps(data, ensure_ascii=False))
    db.add(attempt)
    if result.question_score >= task.target_score:
        task.status = "completed"
    elif task.status != "completed":
        task.status = "practicing"
    db.commit()
    return task_dict(db, task)
