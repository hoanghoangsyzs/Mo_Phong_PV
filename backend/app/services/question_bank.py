import json
from sqlalchemy import or_
from sqlalchemy.exc import IntegrityError
from app.models import ManagedQuestion, QuestionBankSeed
from app.questions import QUESTION_BANK
from app.services.rubrics import DEFAULT_RUBRIC


def seed_question_bank(db):
    if db.get(QuestionBankSeed, 1):
        return
    # A savepoint leaves the caller's transaction usable if another worker seeds first.
    try:
        with db.begin_nested():
            db.add(QuestionBankSeed(id=1))
            db.flush()
            for position, questions in QUESTION_BANK.items():
                for index, q in enumerate(questions):
                    db.add(ManagedQuestion(
                        seed_key=f"v1:{position}:{index}", position=position, level="All",
                        group=q["group"], text=q["text"], keywords_json=json.dumps(q["keywords"], ensure_ascii=False),
                        skills_json=json.dumps([q["group"]], ensure_ascii=False),
                        rubric_json=json.dumps(DEFAULT_RUBRIC, ensure_ascii=False),
                        difficulty=q.get("difficulty") if q.get("difficulty") in {"Dễ", "Trung bình", "Khó"} else "Dễ",
                        sample_answer=q.get("sample_answer", ""),
                        answer_tips_json=json.dumps(q.get("answer_tips", []), ensure_ascii=False),
                    ))
        db.commit()
    except IntegrityError:
        # The seed marker is a unique one-time claim, not a signal to restore archived questions.
        db.expire_all()
        if not db.get(QuestionBankSeed, 1):
            raise


def question_snapshot(row):
    return {"id": row.id, "revision": row.revision, "position": row.position, "level": row.level,
            "group": row.group, "text": row.text, "keywords": json.loads(row.keywords_json),
            "skills": json.loads(row.skills_json), "rubric": json.loads(row.rubric_json),
            "difficulty": row.difficulty, "sample_answer": row.sample_answer,
            "answer_tips": json.loads(row.answer_tips_json), "is_active": row.is_active}


def active_questions(db, position=None, level=None, difficulty=None):
    seed_question_bank(db)
    query = db.query(ManagedQuestion).filter(ManagedQuestion.is_active.is_(True))
    if position:
        query = query.filter(ManagedQuestion.position == position)
    if level:
        query = query.filter(or_(ManagedQuestion.level == "All", ManagedQuestion.level == level))
    if difficulty:
        query = query.filter(ManagedQuestion.difficulty == difficulty)
    return [question_snapshot(q) for q in query.order_by(ManagedQuestion.id).all()]


def public_question_bank(db):
    result = {}
    for question in active_questions(db):
        result.setdefault(question["position"], []).append(question)
    return result
