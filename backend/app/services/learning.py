import hashlib
import json
from app.models import PracticeTask, PracticeAttempt
from app.services.evaluation import evaluate_answer
from app.services.rubrics import DEFAULT_RUBRIC, RUBRIC_VERSION, METRIC_LABELS


def comparison_key(question, position, level):
    value = {key: question.get(key) for key in ["id", "revision", "text", "group", "keywords", "difficulty", "skills"]}
    value.update(position=position, level=level, rubric=question.get("rubric") or DEFAULT_RUBRIC,
                 scoring_version=RUBRIC_VERSION, answer_mode="text_only")
    return hashlib.sha256(json.dumps(value, ensure_ascii=False, sort_keys=True).encode()).hexdigest()


def create_learning_tasks(db, session, answers):
    if session.user_id is None:
        return []
    existing = db.query(PracticeTask).filter_by(source_session_id=session.id).order_by(PracticeTask.id).all()
    if existing:
        return existing
    questions = json.loads(session.questions_json) if session.questions_json else []
    ranked = []
    for answer in answers:
        q = questions[answer.question_index] if answer.question_index < len(questions) else {
            "text": answer.question_text, "group": answer.question_group, "keywords": [], "difficulty": "Trung bình", "skills": [answer.question_group]}
        # Interview audio pace varies; use the SAME text-only rubric for the
        # baseline and every practice attempt instead of comparing incompatible scores.
        normalized = evaluate_answer(answer.transcript, q.get("keywords", []), q["group"], rubric=q.get("rubric"))
        ranked.append((normalized.question_score, answer.question_index, q, normalized))
    selected = sorted(ranked, key=lambda item: (item[0], item[1]))[:3]
    tasks = []
    for baseline, index, q, normalized in selected:
        rubric = q.get("rubric") or DEFAULT_RUBRIC
        focus = min((r for r in rubric if r["weight"] > 0), key=lambda r: getattr(normalized, r["metric"]))
        missing = ", ".join(normalized.missing_keywords[:5])
        instructions = (f"Luyện {METRIC_LABELS[focus['metric']].lower()}: {focus['description']}. "
                        "Viết lại câu trả lời có giải thích, một ví dụ và kết quả cụ thể; tránh chỉ liệt kê từ khóa. "
                        + (f"Làm rõ các ý: {missing}. " if missing else "")
                        + "Tự đối chiếu với đáp án tham chiếu nếu có, rồi nộp bài để theo dõi tiến bộ.")
        task = PracticeTask(user_id=session.user_id, source_session_id=session.id, question_index=index,
                            comparison_key=comparison_key(q, session.position, session.level),
                            position=session.position, level=session.level,
                            question_json=json.dumps(q, ensure_ascii=False), baseline_score=baseline,
                            target_score=max(80, min(95, baseline + 5)), focus_metric=focus["metric"], instructions=instructions)
        db.add(task)
        tasks.append(task)
    db.flush()
    return tasks


def task_dict(db, task):
    attempts = db.query(PracticeAttempt).filter_by(task_id=task.id).order_by(PracticeAttempt.created_at, PracticeAttempt.id).all()
    return {"id": task.id, "source_session_id": task.source_session_id, "position": task.position, "level": task.level,
            "question": json.loads(task.question_json), "baseline_score": task.baseline_score,
            "target_score": task.target_score, "focus_metric": task.focus_metric, "instructions": task.instructions,
            "status": task.status, "comparison_key": task.comparison_key, "rubric_version": RUBRIC_VERSION,
            "attempt_count": len(attempts), "latest_score": attempts[-1].score if attempts else None,
            "best_score": max((a.score for a in attempts), default=None),
            "attempts": [{"id": a.id, "score": a.score, "created_at": a.created_at.isoformat()+"Z",
                          "result": json.loads(a.result_json)} for a in attempts]}


def learning_progress(db, user_id):
    tasks = db.query(PracticeTask).filter_by(user_id=user_id).order_by(PracticeTask.created_at, PracticeTask.id).all()
    attempts = db.query(PracticeAttempt).join(PracticeTask).filter(PracticeTask.user_id == user_id).order_by(PracticeAttempt.created_at, PracticeAttempt.id).all()
    groups = {}
    for task in tasks:
        q = json.loads(task.question_json)
        group = groups.setdefault(task.comparison_key, {"comparison_key": task.comparison_key, "question": q["text"],
            "difficulty": q.get("difficulty", "Trung bình"), "skills": q.get("skills", [q["group"]]),
            "position": task.position, "level": task.level, "rubric_version": RUBRIC_VERSION, "points": []})
        group["points"].append({"kind": "session_baseline", "score": task.baseline_score,
                                 "at": task.created_at.isoformat()+"Z", "session_id": task.source_session_id})
    by_id = {task.id: task for task in tasks}
    for attempt in attempts:
        task = by_id[attempt.task_id]
        groups[task.comparison_key]["points"].append({"kind": "practice", "score": attempt.score,
            "at": attempt.created_at.isoformat()+"Z", "task_id": task.id, "attempt_id": attempt.id})
    for group in groups.values():
        group["points"].sort(key=lambda p: p["at"])
        scores = [p["score"] for p in group["points"]]
        group.update(baseline_score=scores[0], latest_score=scores[-1], best_score=max(scores),
                     improvement=round(scores[-1]-scores[0], 1))
    return {"total_tasks": len(tasks), "completed_tasks": sum(t.status == "completed" for t in tasks),
            "total_attempts": len(attempts), "groups": list(groups.values()),
            "notice": "Chỉ so sánh cùng câu hỏi, phiên bản rubric, độ khó, vị trí và trình độ. Điểm mốc được chuẩn hóa theo văn bản nên có thể khác điểm phiên có giọng nói."}
