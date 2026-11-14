from typing import Annotated, Literal
from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator
from app.services.rubrics import DEFAULT_RUBRIC

ShortText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
ProjectText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=600)]
Metric = Literal["focus_score", "coherence_score", "fluency_score", "keyword_score", "star_score", "emotional_clarity_score"]


class CandidateFacts(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    position: str = Field(min_length=1, max_length=255)
    skills: list[ShortText] = Field(default_factory=list, max_length=30)
    projects: list[ProjectText] = Field(default_factory=list, max_length=12)

    @model_validator(mode="after")
    def deduplicate(self):
        self.skills = list(dict.fromkeys(self.skills))
        self.projects = list(dict.fromkeys(self.projects))
        return self


class CandidateApproval(CandidateFacts):
    approved: Literal[True]

    @model_validator(mode="after")
    def has_facts(self):
        if not self.skills and not self.projects:
            raise ValueError("Hãy duyệt ít nhất một kỹ năng hoặc dự án.")
        return self


class RubricCriterion(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    metric: Metric
    weight: int = Field(ge=0, le=100, strict=True)
    description: str = Field(min_length=1, max_length=500)


class QuestionWrite(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    position: str = Field(min_length=1, max_length=255)
    level: Literal["All", "Intern", "Junior", "Middle", "Senior"] = "All"
    group: str = Field(min_length=1, max_length=128)
    text: str = Field(min_length=10, max_length=2000)
    keywords: list[ShortText] = Field(min_length=1, max_length=20)
    skills: list[ShortText] = Field(min_length=1, max_length=10)
    difficulty: Literal["Dễ", "Trung bình", "Khó"] = "Trung bình"
    sample_answer: str = Field(default="", max_length=12000)
    answer_tips: list[ProjectText] = Field(default_factory=list, max_length=8)
    rubric: list[RubricCriterion] = Field(default_factory=lambda: [RubricCriterion(**r) for r in DEFAULT_RUBRIC], min_length=1, max_length=6)
    is_active: bool = True

    @model_validator(mode="after")
    def valid_rubric(self):
        if len({r.metric for r in self.rubric}) != len(self.rubric) or sum(r.weight for r in self.rubric) != 100:
            raise ValueError("Rubric phải có tiêu chí không trùng và tổng trọng số bằng 100%.")
        self.keywords = list(dict.fromkeys(self.keywords))
        self.skills = list(dict.fromkeys(self.skills))
        return self


class QuestionUpdate(QuestionWrite):
    revision: int = Field(ge=1)


class PracticeSubmission(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    transcript: str = Field(min_length=1, max_length=12000)
