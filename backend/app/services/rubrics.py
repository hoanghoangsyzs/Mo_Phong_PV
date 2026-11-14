RUBRIC_VERSION = "transcript-heuristic-v2"
METRIC_LABELS = {
    "focus_score": "Đúng trọng tâm", "coherence_score": "Mạch lạc",
    "fluency_score": "Trôi chảy", "keyword_score": "Từ khóa",
    "star_score": "STAR", "emotional_clarity_score": "Diễn đạt",
}
DEFAULT_RUBRIC = [
    {"metric": metric, "weight": weight, "description": METRIC_LABELS[metric]}
    for metric, weight in zip(METRIC_LABELS, [28, 22, 20, 15, 10, 5])
]
