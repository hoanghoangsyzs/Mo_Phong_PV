import type {
  AuthResponse,
  CandidateFacts, InterviewContext, ManagedQuestion, QuestionWrite, PracticeTask, LearningProgress,
  CandidateProfile,
  CVReview,
  DashboardStatistics,
  EvaluateResult,
  FinalReport,
  JobDescription,
  PreparedAnswer,
  Question,
  QuestionBank,
  Session,
  User,
} from "../types";

const BASE = (import.meta.env.VITE_API_BASE_URL || "/api").replace(/\/$/, "");
const TOKEN_KEY = "interview_ai_token";

export function getToken(): string | null {
  return sessionStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null) {
  if (token) sessionStorage.setItem(TOKEN_KEY, token);
  else sessionStorage.removeItem(TOKEN_KEY);
}

export async function synthesizeSpeech(text: string, signal?: AbortSignal): Promise<Blob> {
  const response = await fetch(`${BASE}/tts`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ text }),
    signal,
  });
  if (!response.ok) throw new Error("Speech synthesis unavailable");
  return response.blob();
}
function authHeaders(extra?: HeadersInit): HeadersInit {
  const token = getToken();
  return {
    ...(extra ?? {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

async function json<T>(res: Response): Promise<T> {
  if (!res.ok) {
    if (res.status === 401) setToken(null);
    const body = await res.text();
    throw new Error(formatApiError(body, res.status));
  }
  return res.json() as Promise<T>;
}

const fieldLabels: Record<string, string> = {
  name: "Họ tên", candidate_name: "Họ tên ứng viên", email: "Email", password: "Mật khẩu",
  transcript: "Câu trả lời", question_index: "Câu hỏi", position: "Vị trí luyện tập", level: "Trình độ",
  credential: "Thông tin đăng nhập Google",
};

function validationMessage(item: { type?: string; loc?: unknown[]; ctx?: Record<string, unknown> }): string {
  const field = [...(item.loc ?? [])].reverse().find((part) => typeof part === "string");
  const label = (typeof field === "string" && fieldLabels[field]) || "Thông tin";
  const minimum = item.ctx?.min_length;
  const maximum = item.ctx?.max_length;
  switch (item.type) {
    case "missing": return `Vui lòng nhập ${label.toLowerCase()}.`;
    case "string_too_short":
      if (["Họ tên", "Họ tên ứng viên", "Câu trả lời"].includes(label)) return `Vui lòng nhập ${label.toLowerCase()}.`;
      return typeof minimum === "number" ? `${label} cần có ít nhất ${minimum} ký tự.` : `${label} chưa hợp lệ.`;
    case "string_too_long": return typeof maximum === "number" ? `${label} không được vượt quá ${maximum} ký tự.` : `${label} quá dài.`;
    case "email":
    case "value_error": return label === "Email" ? "Vui lòng nhập địa chỉ email hợp lệ." : `${label} chưa hợp lệ.`;
    case "int_parsing":
    case "float_parsing":
    case "literal_error": return `${label} không hợp lệ.`;
    default: return `${label} chưa hợp lệ.`;
  }
}

function formatApiError(body: string, status: number): string {
  let detail: unknown;
  try { detail = (JSON.parse(body) as { detail?: unknown })?.detail; } catch { /* body is not JSON */ }
  if (Array.isArray(detail)) return detail.map((item) => validationMessage(item)).join(" ");
  if (typeof detail === "string") {
    const known: Record<string, string> = {
      "Email already registered": "Email này đã được đăng ký.",
      "Invalid email or password": "Email hoặc mật khẩu không đúng.",
      "User is inactive": "Tài khoản đã bị vô hiệu hóa. Vui lòng liên hệ quản trị viên.",
      "Bạn cần duyệt thông tin CV trước khi dùng cho phỏng vấn.": "Hãy duyệt thông tin CV trong Hồ sơ ứng viên trước khi bật cá nhân hóa.",
      "Không tìm thấy mô tả công việc của bạn.": "Mô tả công việc không còn tồn tại hoặc không thuộc tài khoản của bạn.",
      "Chưa có câu hỏi đang hoạt động cho vị trí, trình độ và độ khó đã chọn.": "Chưa có câu hỏi phù hợp. Hãy đổi độ khó/trình độ hoặc nhờ admin bổ sung ngân hàng.",
      "Câu hỏi đã được người khác sửa. Hãy tải lại trước khi lưu.": "Câu hỏi đã thay đổi. Tải lại ngân hàng và mở lại câu hỏi để tránh ghi đè.",
      "Please answer every question before finalizing": "Bạn cần trả lời đủ các câu hỏi trước khi hoàn tất phiên.",
      "Completed session has no saved report": "Phiên đã kết thúc nhưng chưa có báo cáo đã lưu. Hãy liên hệ quản trị viên.",
      "Session is not active": "Phiên phỏng vấn hiện không hoạt động.",
      "Session not found": "Không tìm thấy buổi phỏng vấn.", "Not allowed": "Bạn không có quyền thực hiện thao tác này.",
      "Question not found": "Không tìm thấy câu hỏi.", "Session already completed": "Buổi phỏng vấn đã hoàn tất.",
      "Invalid question index": "Câu hỏi không hợp lệ.", "Report not ready": "Báo cáo chưa sẵn sàng.",
      "Missing token": "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.",
      "Invalid token": "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.",
      "Invalid export format": "Định dạng xuất báo cáo không hợp lệ.",
      "Invalid admin bootstrap token": "Mã quản trị không đúng.",
      "Admin bootstrap has already been used": "Mã quản trị đã được dùng hoặc đã có quản trị viên.",
      "The account or administrator bootstrap was already created": "Tài khoản hoặc quyền quản trị đã được tạo trước đó.",
      "Job description not found": "Không tìm thấy mô tả công việc.",
      "Prepared answer not found": "Không tìm thấy câu trả lời đã lưu.",
      "Gemini chưa được cấu hình trên máy chủ.": "Máy chủ chưa cấu hình Gemini để đánh giá CV.",
      "Gemini hiện không thể đánh giá CV. Hãy thử lại sau.": "Gemini hiện không phản hồi. Hãy thử đánh giá CV lại sau.",
      "Chỉ hỗ trợ CV định dạng PDF, DOCX hoặc TXT.": "Chỉ tải lên CV dạng PDF, DOCX hoặc TXT.",
      "Tệp CV đang trống.": "Tệp CV đang trống.",
      "Tệp CV vượt quá dung lượng tối đa 10 MB.": "CV không được vượt quá 10 MB.",
      "Không trích xuất được đủ văn bản. PDF scan/ảnh cần OCR trước khi tải lên.": "Không trích được chữ từ CV. Nếu là PDF scan/ảnh, hãy chạy OCR hoặc tải lên DOCX/TXT.",
      "PDF đang được bảo vệ bằng mật khẩu. Hãy tải lên bản không khóa.": "PDF đang khóa bằng mật khẩu. Hãy tải lên bản không khóa.",
      "CV PDF không được vượt quá 30 trang.": "CV PDF không được dài quá 30 trang.",
      "Tệp DOCX không có nội dung tài liệu hợp lệ.": "Tệp DOCX không có nội dung hợp lệ.",
      "Nội dung DOCX vượt giới hạn xử lý.": "Nội dung DOCX vượt giới hạn xử lý.",
      "Tệp TXT cần được lưu bằng mã hóa UTF-8.": "Hãy lưu tệp TXT bằng mã hóa UTF-8 rồi thử lại.",
      "Không đọc được tệp CV. Hãy kiểm tra tệp hoặc thử xuất lại thành PDF/DOCX.": "Không đọc được tệp CV. Hãy thử xuất lại thành PDF hoặc DOCX.",
      "Gemini API đang tạm thời không khả dụng hoặc phản hồi quá chậm. Vui lòng thử lại sau; nếu vẫn lỗi, kiểm tra Render Logs.": "Gemini hiện không phản hồi được. Hãy thử lại sau; nếu lỗi tiếp diễn, kiểm tra Render Logs.",
    };
    if (known[detail]) return known[detail];
  }
  if (status === 401) return "Email hoặc mật khẩu không đúng, hoặc phiên đăng nhập đã hết hạn.";
  if (status === 403) return "Bạn không có quyền thực hiện thao tác này.";
  if (status === 404) return "Không tìm thấy dữ liệu được yêu cầu.";
  if (status >= 500) return "Máy chủ đang gặp sự cố. Vui lòng thử lại sau.";
  return "Yêu cầu chưa hợp lệ. Vui lòng kiểm tra lại thông tin và thử lại.";
}

async function authRequest<T>(path: string, options: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const response = await fetch(BASE + path, { ...options, signal: controller.signal });
    return await json<T>(response);
  } catch (error) {
    if (controller.signal.aborted) throw new Error("Máy chủ phản hồi chậm. Vui lòng thử lại sau ít giây.");
    if (error instanceof TypeError) throw new Error("Không kết nối được máy chủ. Hãy kiểm tra kết nối rồi thử lại.");
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

export async function register(body: { name: string; email: string; password: string; admin_bootstrap_token?: string }): Promise<AuthResponse> {
  const data = await authRequest<AuthResponse>("/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
  });
  setToken(data.access_token);
  return data;
}

export async function login(body: { email: string; password: string }): Promise<AuthResponse> {
  const data = await authRequest<AuthResponse>("/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
  });
  setToken(data.access_token);
  return data;
}

export async function googleLogin(credential: string): Promise<AuthResponse> {
  const data = await authRequest<AuthResponse>("/auth/google", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ credential }),
  });
  setToken(data.access_token);
  return data;
}

export async function fetchMe(): Promise<User> {
  return authRequest<User>("/auth/me", { headers: authHeaders() });
}

export async function fetchUsers(): Promise<User[]> {
  return json(await fetch(`${BASE}/admin/users`, { headers: authHeaders() }));
}

export async function fetchProfile(): Promise<CandidateProfile> {
  return json(await fetch(`${BASE}/profile`, { headers: authHeaders() }));
}

export async function saveProfile(body: Pick<CandidateProfile, "target_position" | "skills_text" | "experience_summary">): Promise<CandidateProfile> {
  return json(await fetch(`${BASE}/profile`, {
    method: "PUT",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(body),
  }));
}

export async function evaluateCV(file: File, position: string, jobDescription: string): Promise<CVReview> {
  const body = new FormData();
  body.append("cv_file", file);
  body.append("position", position);
  body.append("job_description", jobDescription);
  return json(await fetch(`${BASE}/cv/evaluate`, {
    method: "POST",
    headers: authHeaders(),
    body,
  }));
}

export async function fetchJobDescriptions(): Promise<JobDescription[]> {
  return json(await fetch(`${BASE}/job-descriptions`, { headers: authHeaders() }));
}

export async function createJobDescription(body: Omit<JobDescription, "id" | "created_at">): Promise<JobDescription> {
  return json(await fetch(`${BASE}/job-descriptions`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(body),
  }));
}

export async function updateJobDescription(id: number, body: Omit<JobDescription, "id" | "created_at">): Promise<JobDescription> {
  return json(await fetch(`${BASE}/job-descriptions/${id}`, {
    method: "PUT",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(body),
  }));
}

export async function deleteJobDescription(id: number): Promise<void> {
  const response = await fetch(`${BASE}/job-descriptions/${id}`, { method: "DELETE", headers: authHeaders() });
  if (!response.ok) await json(response);
}

export async function fetchPreparedAnswers(): Promise<PreparedAnswer[]> {
  return json(await fetch(`${BASE}/prepared-answers`, { headers: authHeaders() }));
}

export async function createPreparedAnswer(body: Pick<PreparedAnswer, "question" | "answer">): Promise<PreparedAnswer> {
  return json(await fetch(`${BASE}/prepared-answers`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(body),
  }));
}

export async function updatePreparedAnswer(id: number, body: Pick<PreparedAnswer, "question" | "answer">): Promise<PreparedAnswer> {
  return json(await fetch(`${BASE}/prepared-answers/${id}`, {
    method: "PUT",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(body),
  }));
}

export async function deletePreparedAnswer(id: number): Promise<void> {
  const response = await fetch(`${BASE}/prepared-answers/${id}`, { method: "DELETE", headers: authHeaders() });
  if (!response.ok) await json(response);
}

export function logout() {
  setToken(null);
}

export async function fetchStatistics(): Promise<DashboardStatistics> {
  return json(await fetch(`${BASE}/statistics`, { headers: authHeaders() }));
}

export async function fetchSessions(): Promise<Session[]> {
  const data = await json<{ sessions: Session[] }>(await fetch(`${BASE}/sessions`, { headers: authHeaders() }));
  return data.sessions;
}

export async function fetchQuestionBank(): Promise<QuestionBank> {
  const data = await json<{ question_bank: QuestionBank }>(await fetch(`${BASE}/questions`));
  return data.question_bank;
}

export async function fetchReport(sessionId: number): Promise<FinalReport> {
  return json(await fetch(`${BASE}/sessions/${sessionId}/report`, { headers: authHeaders() }));
}

export async function fetchPositions(): Promise<string[]> {
  const data = await json<{ positions: string[] }>(await fetch(`${BASE}/positions`));
  return data.positions;
}

export async function createSession(body: {
  candidate_name: string;
  position: string;
  level: string;
  job_description?: string;
  job_description_id?: number;
  use_candidate_context?: boolean;
  question_mode?: "ai" | "bank";
  difficulty?: "Dễ" | "Trung bình" | "Khó";
}): Promise<Session> {
  return json(
    await fetch(`${BASE}/sessions`, {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(body),
    })
  );
}

export async function fetchSessionProgress(sessionId: number): Promise<{
  session: Session; answered_indices: number[]; next_question_index: number | null;
}> {
  return json(await fetch(`${BASE}/sessions/${sessionId}/progress`, { headers: authHeaders() }));
}

export async function fetchQuestion(sessionId: number, index: number): Promise<Question> {
  return json(await fetch(`${BASE}/sessions/${sessionId}/questions/${index}`, { headers: authHeaders() }));
}

export async function evaluateAnswer(
  sessionId: number,
  body: {
    question_index: number;
    transcript: string;
    answer_source: "voice" | "text_fallback";
    audio_duration?: number;
  }
): Promise<EvaluateResult> {
  return json(
    await fetch(`${BASE}/sessions/${sessionId}/answers/evaluate`, {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(body),
    })
  );
}

export async function finalizeSession(
  sessionId: number
): Promise<{ report: FinalReport; closing_remarks: string }> {
  return json(
    await fetch(`${BASE}/sessions/${sessionId}/finalize`, {
      method: "POST",
      headers: authHeaders(),
    })
  );
}

export async function downloadReport(sessionId: number, format: "json" | "csv" | "html"): Promise<void> {
  const response = await fetch(`${BASE}/sessions/${sessionId}/export?format=${format}`, {
    headers: authHeaders(),
  });
  if (!response.ok) await json(response);
  const blob = await response.blob();
  const disposition = response.headers.get("Content-Disposition") ?? "";
  const filename = disposition.match(/filename="?([^";]+)"?/i)?.[1] ?? `report-${sessionId}.${format}`;
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function prepareCandidateCV(file: File, position: string): Promise<CandidateFacts> {
  const form = new FormData();
  form.append("cv_file", file);
  form.append("position", position);
  return json(await fetch(`${BASE}/cv/prepare`, { method: "POST", headers: authHeaders(), body: form }));
}
export async function fetchCandidateContext(): Promise<{context: CandidateFacts | null}> {
  return json(await fetch(`${BASE}/candidate-context`, {headers: authHeaders()}));
}
export async function approveCandidateContext(body: Pick<CandidateFacts, "position" | "skills" | "projects"> & {approved: true}): Promise<{context: CandidateFacts}> {
  return json(await fetch(`${BASE}/candidate-context`, {method: "PUT", headers: authHeaders({"Content-Type":"application/json"}), body: JSON.stringify(body)}));
}
export async function clearCandidateContext(): Promise<void> {
  const res = await fetch(`${BASE}/candidate-context`, {method:"DELETE", headers:authHeaders()});
  if (!res.ok) await json(res);
}
export async function previewInterviewContext(jobDescriptionId: string): Promise<InterviewContext> {
  const query = jobDescriptionId ? `?job_description_id=${encodeURIComponent(jobDescriptionId)}` : "";
  return json(await fetch(`${BASE}/interview-context${query}`, {headers:authHeaders()}));
}
export async function fetchAdminQuestions(): Promise<ManagedQuestion[]> {
  return json(await fetch(`${BASE}/admin/questions`, {headers:authHeaders()}));
}
export async function addAdminQuestion(body: QuestionWrite): Promise<ManagedQuestion> {
  return json(await fetch(`${BASE}/admin/questions`, {method:"POST", headers:authHeaders({"Content-Type":"application/json"}),body:JSON.stringify(body)}));
}
export async function updateAdminQuestion(id: number, body: QuestionWrite & {revision: number}): Promise<ManagedQuestion> {
  return json(await fetch(`${BASE}/admin/questions/${id}`, {method:"PUT", headers:authHeaders({"Content-Type":"application/json"}),body:JSON.stringify(body)}));
}
export async function fetchPracticeTasks(): Promise<PracticeTask[]> {
  return json(await fetch(`${BASE}/learning/tasks`, {headers:authHeaders()}));
}
export async function fetchLearningProgress(): Promise<LearningProgress> {
  return json(await fetch(`${BASE}/learning/progress`, {headers:authHeaders()}));
}
export async function submitPracticeAttempt(id: number, transcript: string): Promise<PracticeTask> {
  return json(await fetch(`${BASE}/learning/tasks/${id}/attempts`, {method:"POST",headers:authHeaders({"Content-Type":"application/json"}),body:JSON.stringify({transcript})}));
}
