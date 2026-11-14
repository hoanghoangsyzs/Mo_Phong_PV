export type InterviewPhase =
  | "idle"
  | "AI_ASKING"
  | "WAITING_ANSWER"
  | "RECORDING"
  | "TRANSCRIBING"
  | "REVIEW_TRANSCRIPT"
  | "EVALUATING"
  | "AI_FEEDBACK_SPEAKING"
  | "FINAL_REPORT";

export interface Session {
  id: number;
  candidate_name: string;
  position: string;
  level: string;
  question_source?: "gemini" | "question_bank" | "question_bank_fallback";
  started_at: string;
  ended_at: string | null;
  total_questions: number;
  total_score: number | null;
  grade_label: string | null;
  status: string;
}

export interface Question {
  difficulty?: string;
  skills?: string[];
  rubric?: RubricCriterion[];
  index: number;
  group: string;
  text: string;
  total: number;
}

export interface EvaluateResult {
  question_index: number;
  question_score: number;
  content_score: number;
  keyword_score: number;
  structure_score: number;
  star_score: number;
  coherence_score: number;
  fluency_score: number;
  focus_score: number;
  emotional_clarity_score: number;
  short_feedback: string;
  answer_summary: string;
  missing_keywords: string[];
  spoken_feedback: string;
}

export interface FinalReport {
  practice_tasks?: Array<{id:number;question:string;instructions:string;baseline_score:number;target_score:number}>;
  interview_context?: InterviewContext;
  session_info: Record<string, unknown>;
  overview: {
    total_score: number;
    grade_label: string;
    overall_comment: string;
  };
  per_question: Array<Record<string, unknown>>;
  skill_analysis: Array<{ skill_group: string; score: number; notes: string }>;
  strengths_top3: string[];
  weaknesses_top3: string[];
  missing_keywords: string[];
  improvement_roadmap: Record<string, string | string[]>;
  closing_remarks: string;
}

export interface DashboardStatistics {
  total_sessions: number;
  completed_sessions: number;
  active_sessions: number;
  average_score: number | null;
  best_score: number | null;
  by_position: Array<{ position: string; count: number }>;
  recent_sessions: Session[];
}

export interface QuestionBankItem {
  group: string;
  text: string;
  keywords: string[];
  difficulty?: "Dễ" | "Trung bình" | "Khó" | string;
  answer_tips?: string[];
  sample_answer?: string;
}

export type QuestionBank = Record<string, QuestionBankItem[]>;

export interface User {
  id: number;
  name: string;
  email: string;
  role: "user" | "admin" | string;
  provider: string;
  is_active: boolean;
  created_at: string;
}

export interface CandidateProfile {
  name: string;
  email: string;
  target_position: string;
  skills_text: string;
  experience_summary: string;
  updated_at: string | null;
}

export interface CVReviewCriterion {
  name: string;
  score: number;
  evidence: string;
}

export interface CVReview {
  overall_score: number;
  match_level: string;
  summary: string;
  criteria: CVReviewCriterion[];
  strengths: string[];
  gaps: string[];
  recommendations: string[];
  interview_questions: string[];
}

export interface JobDescription {
  id: number;
  title: string;
  company: string;
  description: string;
  requirements: string;
  created_at: string;
}

export interface PreparedAnswer {
  id: number;
  question: string;
  answer: string;
  updated_at: string;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface CandidateFacts {
  position: string;
  skills: string[];
  projects: string[];
  approved_at?: string;
  source?: string;
  notice?: string;
}
export interface InterviewContext {
  job_description_truncated?: boolean;
  candidate: CandidateFacts | null;
  job_description_id: number | null;
  job_title: string | null;
  required_skills: string[];
  matched_skills: string[];
  skills_to_verify: string[];
  notice: string;
}
export type RubricMetric = "focus_score" | "coherence_score" | "fluency_score" | "keyword_score" | "star_score" | "emotional_clarity_score";
export interface RubricCriterion { metric: RubricMetric; weight: number; description: string; }
export interface ManagedQuestion extends QuestionBankItem {
  id: number;
  revision: number;
  position: string;
  level: string;
  skills: string[];
  rubric: RubricCriterion[];
  difficulty: "Dễ" | "Trung bình" | "Khó";
  is_active: boolean;
  sample_answer: string;
  answer_tips: string[];
}
export type QuestionWrite = Omit<ManagedQuestion, "id" | "revision">;
export interface PracticeTask {
  id: number;
  source_session_id: number;
  position: string;
  level: string;
  question: QuestionBankItem & { skills?: string[]; rubric?: RubricCriterion[] };
  baseline_score: number;
  target_score: number;
  focus_metric: string;
  instructions: string;
  status: "todo" | "practicing" | "completed";
  comparison_key: string;
  rubric_version: string;
  attempt_count: number;
  latest_score: number | null;
  best_score: number | null;
  attempts: Array<{ id: number; score: number; created_at: string; result: EvaluateResult & {feedback_source: string} }>;
}
export interface LearningProgress {
  total_tasks: number;
  completed_tasks: number;
  total_attempts: number;
  notice: string;
  groups: Array<{
    comparison_key: string; question: string; difficulty: string; skills: string[];
    position: string; level: string; rubric_version: string;
    baseline_score: number; latest_score: number; best_score: number; improvement: number;
    points: Array<{ kind: "session_baseline" | "practice"; score: number; at: string }>;
  }>;
}
