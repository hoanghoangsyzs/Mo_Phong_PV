import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import {
  createSession,
  fetchMe,
  getToken,
  fetchJobDescriptions,
  evaluateAnswer,
  fetchPositions,
  fetchQuestion,
  fetchSessionProgress,
  fetchQuestionBank,
  fetchReport,
  fetchSessions,
  fetchStatistics,
  fetchUsers,
  googleLogin,
  login as loginApi,
  logout as logoutApi,
  register as registerApi,
  finalizeSession,
} from "./api/client";
import { LandingPage } from "./components/LandingPage";
import { InterviewContextPreview } from "./components/InterviewContextPreview";
import { LearningPage } from "./components/LearningPage";
import { QuestionAdminPage } from "./components/QuestionAdminPage";
import { Avatar } from "./components/Avatar";
import { FinalReportView } from "./components/FinalReportView";
import { JobDescriptionsPage } from "./components/JobDescriptionsPage";
import { PreparedAnswersPage } from "./components/PreparedAnswersPage";
import { ResumePage } from "./components/ResumePage";
import { StatusBadge } from "./components/StatusBadge";
import { UserCamera } from "./components/UserCamera";
import { useSpeech } from "./hooks/useSpeech";
import type {
  DashboardStatistics,
  FinalReport,
  InterviewPhase,
  JobDescription,
  Question,
  QuestionBank,
  Session,
  User,
} from "./types";

const LEVELS = ["Intern", "Junior", "Middle", "Senior"];
const SIDEBAR_ITEMS = [
  "Overview",
  "Mock Interview",
  "Interview Records",
  "Resumes",
  "Job Descriptions",
  "Prepared Answers",
  "Reports",
  "Luyện tập & tiến bộ",
  "Quản trị câu hỏi",
  "Account",
] as const;

type Page = (typeof SIDEBAR_ITEMS)[number];

type AppShellProps = {
  activePage: Page;
  children: ReactNode;
  onNavigate: (page: Page) => void;
  user: User;
};

function AppShell({ activePage, children, onNavigate, user }: AppShellProps) {
  const visiblePages = SIDEBAR_ITEMS.filter(item => item !== "Quản trị câu hỏi" || user.role === "admin");
  return (
    <div className="dashboard-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">AI</div>
          <span>InterviewAI</span>
        </div>

        <nav className="side-nav" aria-label="Main navigation">
          {visiblePages.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => onNavigate(item)}
              className={`side-nav__item${item === activePage ? " side-nav__item--active" : ""}`}
            >
              <span className="side-nav__icon" aria-hidden>
                {item.slice(0, 1)}
              </span>
              {item}
            </button>
          ))}
        </nav>

        <div className="user-card">
          <div className="user-avatar">{user.name.trim().slice(0, 1).toUpperCase() || "U"}</div>
          <div>
            <strong>{user.name}</strong>
            <small>{user.email}</small>
          </div>
        </div>
      </aside>

      <main className="workspace">
        <header className="topbar">
          <h1>{activePage}</h1>
          <label className="mobile-navigation">Trang
            <select aria-label="Điều hướng trang" value={activePage} onChange={(event) => onNavigate(event.target.value as Page)}>
              {visiblePages.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </label>
          <div className="topbar-actions">
            <span className="language-dot" aria-hidden />
            <span>VI</span>
          </div>
        </header>
        {children}
      </main>
    </div>
  );
}

function formatDate(value: string | null | undefined) {
  if (!value) return "--";
  return new Date(value).toLocaleString("vi-VN");
}

function formatElapsed(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const remaining = seconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(remaining).padStart(2, "0")}`;
}

function scoreText(value: number | null | undefined) {
  return value == null ? "--" : `${Math.round(value)}/100`;
}

function OverviewPage({ stats, sessions, onOpenReport, onStart }: {
  stats: DashboardStatistics | null;
  sessions: Session[];
  onOpenReport: (session: Session) => void;
  onStart: () => void;
}) {
  const recent = stats?.recent_sessions ?? sessions.slice(0, 5);
  return (
    <section className="mock-page">
      <div className="dashboard-hero">
        <div>
          <p className="eyebrow">AI interview coach</p>
          <h2>Luyện phỏng vấn lập trình viên bằng giọng nói</h2>
          <p>Theo dõi tiến độ, điểm số, ngân hàng câu hỏi và báo cáo luyện tập trong một dashboard.</p>
        </div>
        <button type="button" className="btn primary" onClick={onStart}>Bắt đầu luyện tập</button>
      </div>

      <div className="metric-grid">
        <Metric label="Tổng phiên" value={stats?.total_sessions ?? sessions.length} />
        <Metric label="Đã hoàn thành" value={stats?.completed_sessions ?? sessions.filter((s) => s.status === "completed").length} />
        <Metric label="Điểm trung bình" value={scoreText(stats?.average_score)} />
        <Metric label="Điểm cao nhất" value={scoreText(stats?.best_score)} />
      </div>

      <div className="grid-2 dashboard-section">
        <div className="card">
          <h3>Phiên gần đây</h3>
          <div className="record-list">
            {recent.length === 0 && <p className="muted">Chưa có phiên phỏng vấn nào.</p>}
            {recent.map((item) => (
              <button key={item.id} type="button" className="record-row" onClick={() => onOpenReport(item)}>
                <span>
                  <strong>{item.candidate_name}</strong>
                  <small>{item.position} · {formatDate(item.started_at)}</small>
                </span>
                <em>{item.grade_label ?? item.status}</em>
              </button>
            ))}
          </div>
        </div>
        <div className="card">
          <h3>Phân bố vị trí luyện tập</h3>
          <div className="bar-list">
            {(stats?.by_position ?? []).length === 0 && <p className="muted">Chưa có dữ liệu thống kê.</p>}
            {(stats?.by_position ?? []).map((row) => (
              <div key={row.position} className="bar-row">
                <span>{row.position}</span>
                <div><i style={{ width: `${Math.min(100, row.count * 18)}%` }} /></div>
                <b>{row.count}</b>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function Metric({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="metric-card">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function RecordsPage({ sessions, onOpenReport }: { sessions: Session[]; onOpenReport: (session: Session) => void }) {
  return (
    <section className="mock-page">
      <div className="section-title"><h2>Lịch sử phỏng vấn</h2><p>Xem trạng thái, điểm số và mở báo cáo của từng phiên.</p></div>
      <div className="card table-card">
        <div className="table-wrap">
          <table>
            <thead><tr><th>ID</th><th>Ứng viên</th><th>Vị trí</th><th>Trình độ</th><th>Ngày tạo</th><th>Trạng thái</th><th>Điểm</th><th></th></tr></thead>
            <tbody>
              {sessions.map((item) => (
                <tr key={item.id}>
                  <td>#{item.id}</td><td>{item.candidate_name}</td><td>{item.position}</td><td>{item.level}</td>
                  <td>{formatDate(item.started_at)}</td><td>{item.status}</td><td>{scoreText(item.total_score)}</td>
                  <td><button type="button" className="btn secondary compact" onClick={() => onOpenReport(item)}>Mở</button></td>
                </tr>
              ))}
              {sessions.length === 0 && <tr><td colSpan={8}>Chưa có dữ liệu.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

function ReportsPage({ sessions, selectedReport, selectedReportId, onOpenReport }: {
  sessions: Session[];
  selectedReport: FinalReport | null;
  selectedReportId: number | null;
  onOpenReport: (session: Session) => void;
}) {
  const completed = sessions.filter((s) => s.status === "completed" || s.total_score != null);
  return (
    <section className="mock-page">
      <div className="section-title"><h2>Báo cáo đánh giá</h2><p>Tổng hợp điểm, nhận xét và file xuất báo cáo.</p></div>
      {!selectedReport && (
        <div className="card">
          <h3>Chọn phiên đã hoàn thành</h3>
          <div className="record-list">
            {completed.map((item) => (
              <button key={item.id} type="button" className="record-row" onClick={() => onOpenReport(item)}>
                <span><strong>{item.candidate_name}</strong><small>{item.position} · {formatDate(item.ended_at ?? item.started_at)}</small></span>
                <em>{scoreText(item.total_score)}</em>
              </button>
            ))}
            {completed.length === 0 && <p className="muted">Chưa có báo cáo hoàn thành.</p>}
          </div>
        </div>
      )}
      {selectedReport && selectedReportId && <FinalReportView sessionId={selectedReportId} report={selectedReport} />}
    </section>
  );
}

function AccountPage({ user, onLogout }: { user: User; onLogout: () => void }) {
  const [users, setUsers] = useState<User[]>([]);
  const [adminError, setAdminError] = useState<string | null>(null);
  const [ttsProvider, setTtsProvider] = useState(() => localStorage.getItem("interview_ai_tts_provider") ?? "elevenlabs");

  useEffect(() => {
    localStorage.setItem("interview_ai_tts_provider", ttsProvider);
  }, [ttsProvider]);

  useEffect(() => {
    if (user.role !== "admin") return;
    fetchUsers().then(setUsers).catch((e) => setAdminError(errorText(e, "Không tải được danh sách người dùng.")));
  }, [user.role]);

  return (
    <section className="mock-page">
        <div className="section-title"><h2>Tài khoản & cài đặt</h2><p>Quản lý thông tin tài khoản và tùy chọn trên trình duyệt này.</p></div>
      <div className="grid-2">
        <div className="card form-card">
          <h3>{user.name}</h3>
          <p className="muted">{user.email}</p>
          <p><b>Quyền:</b> {user.role}</p>
          <p><b>Provider:</b> {user.provider}</p>
          <label>Giọng đọc<select value={ttsProvider} onChange={(e) => setTtsProvider(e.target.value)}><option value="elevenlabs">ElevenLabs, nếu đã cấu hình</option><option value="browser">Giọng có sẵn của trình duyệt</option></select></label>
          <button type="button" className="btn danger" onClick={onLogout}>Đăng xuất</button>
        </div>
        <div className="card checklist-card">
          <h3>Quyền riêng tư</h3>
          <ul>
            <li>Thông tin phiên và transcript được lưu trong cơ sở dữ liệu của máy chủ.</li>
            <li>User chỉ thấy phiên phỏng vấn của mình.</li>
            <li>Admin xem được thống kê và danh sách phiên của toàn hệ thống.</li>
            <li>Nhận dạng giọng nói dùng dịch vụ của trình duyệt; cách xử lý âm thanh phụ thuộc trình duyệt.</li>
            <li>Ứng dụng không lưu file âm thanh hoặc video; camera chỉ hiển thị bản xem trước trên thiết bị.</li>
            <li>Nếu bật ElevenLabs, văn bản được đọc thành tiếng sẽ được gửi tới ElevenLabs để tạo âm thanh.</li>
            <li>Ứng dụng hiện không phân tích video hoặc danh tính.</li>
            <li>Nếu bật Gemini, câu trả lời dạng văn bản được gửi đến Gemini để tạo nhận xét; điểm số vẫn do rubric tham khảo của ứng dụng tính.</li>
          </ul>
        </div>
      </div>

      {user.role === "admin" && (
        <div className="card table-card">
          <h3>Quản lý người dùng</h3>
          {adminError && <p className="error">{adminError}</p>}
          <div className="table-wrap">
            <table>
              <thead><tr><th>ID</th><th>Tên</th><th>Email</th><th>Role</th><th>Provider</th><th>Active</th></tr></thead>
              <tbody>
                {users.map((item) => <tr key={item.id}><td>#{item.id}</td><td>{item.name}</td><td>{item.email}</td><td>{item.role}</td><td>{item.provider}</td><td>{item.is_active ? "Yes" : "No"}</td></tr>)}
                {users.length === 0 && <tr><td colSpan={6}>Chưa có dữ liệu user.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}


function errorText(error: unknown, fallback: string): string {
  if (error instanceof Error && /failed to fetch|networkerror|fetch failed/i.test(error.message)) {
    return "Không thể kết nối tới máy chủ. Vui lòng kiểm tra kết nối mạng và thử lại.";
  }
  return error instanceof Error ? error.message : fallback;
}

function AuthPage({ onAuthenticated, initialMode, onBack }: { onAuthenticated: (user: User) => void; initialMode: "login" | "register"; onBack: () => void }) {
  const [mode, setMode] = useState<"login" | "register">(initialMode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [adminBootstrapToken, setAdminBootstrapToken] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;

  useEffect(() => {
    if (!googleClientId) return;
    const existing = document.querySelector<HTMLScriptElement>("script[data-google-identity]");
    if (existing) return;
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.dataset.googleIdentity = "true";
    document.body.appendChild(script);
  }, [googleClientId]);

  const submit = async () => {
    setError(null);
    if (mode === "register" && !name.trim()) {
      setError("Vui lòng nhập họ tên.");
      return;
    }
    if (!email.trim()) {
      setError("Vui lòng nhập email.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Vui lòng nhập địa chỉ email hợp lệ.");
      return;
    }
    if (!password) {
      setError("Vui lòng nhập mật khẩu.");
      return;
    }
    if (mode === "register" && password.length < 6) {
      setError("Mật khẩu cần có ít nhất 6 ký tự.");
      return;
    }
    if (password.length > 128) {
      setError("Mật khẩu không được vượt quá 128 ký tự.");
      return;
    }
    setLoading(true);
    try {
      const result = mode === "login"
        ? await loginApi({ email, password })
        : await registerApi({
            name: name.trim(),
            email: email.trim(),
            password,
            ...(adminBootstrapToken.trim() ? { admin_bootstrap_token: adminBootstrapToken.trim() } : {}),
          });
      onAuthenticated(result.user);
    } catch (e) {
      setError(errorText(e, "Không thể xác thực."));
    } finally {
      setLoading(false);
    }
  };

  const loginWithGoogle = async () => {
    setError(null);
    if (!googleClientId) {
      setError("Chưa cấu hình VITE_GOOGLE_CLIENT_ID cho Google login.");
      return;
    }
    const google = (window as unknown as { google?: { accounts?: { id?: { initialize: (config: unknown) => void; prompt: () => void } } } }).google;
    if (!google?.accounts?.id) {
      setError("Google Identity script chưa sẵn sàng, hãy thử lại sau vài giây.");
      return;
    }
    google.accounts.id.initialize({
      client_id: googleClientId,
      callback: async (response: { credential: string }) => {
        try {
          const result = await googleLogin(response.credential);
          onAuthenticated(result.user);
        } catch (e) {
          setError(errorText(e, "Đăng nhập Google thất bại."));
        }
      },
    });
    google.accounts.id.prompt();
  };

  return (
    <div className="auth-page">
      <section className="auth-card">
        <button type="button" className="auth-home-link" onClick={onBack}>← Về trang chủ</button>
        <div className="brand auth-brand"><div className="brand-mark">AI</div><span>InterviewAI</span></div>
        <p className="eyebrow">Phân quyền user/admin</p>
        <h1>{mode === "login" ? "Đăng nhập hệ thống" : "Tạo tài khoản mới"}</h1>
          <p className="muted">Tài khoản mới mặc định là user. Admin đầu tiên cần mã khởi tạo được cấp riêng, dùng một lần.</p>

        <div className="auth-tabs">
          <button type="button" className={mode === "login" ? "active" : ""} onClick={() => { setMode("login"); setAdminBootstrapToken(""); }}>Đăng nhập</button>
          <button type="button" className={mode === "register" ? "active" : ""} onClick={() => setMode("register")}>Đăng ký</button>
        </div>

        <div className="form-card auth-form">
          {mode === "register" && <label>Họ tên<input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nguyễn Văn A" /></label>}
          {mode === "register" && <label>Mã khởi tạo quản trị (nếu được cấp)<input type="password" value={adminBootstrapToken} onChange={(e) => setAdminBootstrapToken(e.target.value)} autoComplete="off" /></label>}
          {mode === "register" && <small>Mã này chỉ dành cho người quản trị và chỉ dùng được một lần. Để trống nếu tạo tài khoản thông thường.</small>}
          <label>Email<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" /></label>
          <label>Mật khẩu<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Tối thiểu 6 ký tự" /></label>
          {error && <p className="error">{error}</p>}
          <button type="button" className="btn primary" disabled={loading} onClick={submit}>{mode === "login" ? "Đăng nhập" : "Đăng ký"}</button>
          <button type="button" className="btn secondary" onClick={loginWithGoogle}>Đăng nhập bằng Google</button>
        </div>
      </section>
    </div>
  );
}
export default function App() {
  const speech = useSpeech();
  const stopListenRef = useRef<(() => void) | null>(null);
  const runRef = useRef(0);
  const busyRef = useRef(false);
  const authGenerationRef = useRef(0);
  const reportRequestRef = useRef(0);

  const [activePage, setActivePage] = useState<Page>("Mock Interview");
  const [user, setUser] = useState<User | null>(null);
  const [authChecked, setAuthChecked] = useState(() => !getToken());
  const [authError, setAuthError] = useState("");
  const [authAttempt, setAuthAttempt] = useState(0);
  const [authMode, setAuthMode] = useState<"login" | "register" | null>(null);
  const [positions, setPositions] = useState<string[]>([]);
  const [stats, setStats] = useState<DashboardStatistics | null>(null);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [questionBank, setQuestionBank] = useState<QuestionBank>({});
  const [jobDescriptions, setJobDescriptions] = useState<JobDescription[]>([]);
  const [selectedReport, setSelectedReport] = useState<FinalReport | null>(null);
  const [selectedReportId, setSelectedReportId] = useState<number | null>(null);

  const [name, setName] = useState("");
  const [position, setPosition] = useState("Backend Developer");
  const [level, setLevel] = useState("Junior");
  const [selectedJobDescriptionId, setSelectedJobDescriptionId] = useState("");
  const [useCandidateContext, setUseCandidateContext] = useState(false);
  const [questionMode, setQuestionMode] = useState<"ai" | "bank">("ai");
  const [difficulty, setDifficulty] = useState<"" | "Dễ" | "Trung bình" | "Khó">("");
  const [session, setSession] = useState<Session | null>(null);
  const [phase, setPhase] = useState<InterviewPhase>("idle");
  const [question, setQuestion] = useState<Question | null>(null);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [transcript, setTranscript] = useState("");
  const [fallbackText, setFallbackText] = useState("");
  const [useFallback, setUseFallback] = useState(false);
  const [lastFeedback, setLastFeedback] = useState("");

  const [report, setReport] = useState<FinalReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const refreshDashboard = useCallback(async () => {
    const generation = authGenerationRef.current;
    const [nextStats, nextSessions, nextBank] = await Promise.allSettled([
      fetchStatistics(),
      fetchSessions(),
      fetchQuestionBank(),
    ]);
    if (generation !== authGenerationRef.current) return;
    if (nextStats.status === "fulfilled") setStats(nextStats.value);
    if (nextSessions.status === "fulfilled") setSessions(nextSessions.value);
    if (nextBank.status === "fulfilled") setQuestionBank(nextBank.value);
  }, []);

  useEffect(() => {
    if (!getToken()) return;
    let active = true;
    fetchMe()
      .then((currentUser) => {
        if (!active) return;
        setUser(currentUser);
        setName(currentUser.name);
        setAuthChecked(true);
      })
      .catch((cause) => {
        if (!active) return;
        if (!getToken()) setAuthChecked(true);
        else setAuthError(errorText(cause, "Không thể kiểm tra phiên đăng nhập."));
      });
    return () => { active = false; };
  }, [authAttempt]);

  useEffect(() => {
    fetchPositions().then(setPositions).catch(() => setPositions(["Backend Developer", "Frontend Developer"]));
    if (user) refreshDashboard();
  }, [refreshDashboard, user]);

  useEffect(() => {
    let canceled = false;
    if (user && activePage === "Mock Interview") {
      fetchPositions().then((items) => { if (!canceled) { setPositions(items); setPosition(previous => items.includes(previous) ? previous : items[0] || ""); } }).catch(() => {});
      fetchJobDescriptions().then((items) => { if (!canceled) { setJobDescriptions(items); setSelectedJobDescriptionId(previous => items.some(item => String(item.id) === previous) ? previous : ""); } })
        .catch(() => { if (!canceled) setJobDescriptions([]); });
    }
    return () => { canceled = true; };
  }, [activePage, user]);

  const resetInterview = useCallback(() => {
    runRef.current += 1;
    reportRequestRef.current += 1;
    busyRef.current = false;
    speech.stopListening(true);
    speech.stopSpeaking();
    stopListenRef.current = null;
    setSession(null);
    setQuestion(null);
    setQuestionIndex(0);
    setPhase("idle");
    setTranscript("");
    setFallbackText("");
    setUseFallback(!speech.sttSupported);
    setLastFeedback("");
    setReport(null);
    setSelectedReport(null);
    setSelectedReportId(null);
    setError(null);
    setLoading(false);
    setElapsedSeconds(0);
  }, [speech.stopListening, speech.stopSpeaking, speech.sttSupported]);

  const restoreInterview = useCallback(async (id: number) => {
    resetInterview();
    const run = runRef.current;
    busyRef.current = true;
    setLoading(true);
    setActivePage("Mock Interview");
    try {
      const progress = await fetchSessionProgress(id);
      if (run !== runRef.current) return;
      setSession(progress.session);
      if (progress.session.status === "completed") {
        const saved = await fetchReport(id);
        if (run !== runRef.current) return;
        setReport(saved);
        setPhase("FINAL_REPORT");
      } else if (progress.next_question_index === null) {
        const fin = await finalizeSession(id);
        if (run !== runRef.current) return;
        setReport(fin.report);
        setSession((previous) => previous ? { ...previous, status: "completed" } : previous);
        setPhase("FINAL_REPORT");
        void refreshDashboard();
      } else {
        const q = await fetchQuestion(id, progress.next_question_index);
        if (run !== runRef.current) return;
        setQuestion(q);
        setQuestionIndex(q.index);
        setPhase("WAITING_ANSWER");
      }
    } catch (e) {
      if (run !== runRef.current) return;
      setError(errorText(e, "Không thể khôi phục phiên. Hãy thử lại từ lịch sử phỏng vấn."));
    } finally {
      if (run === runRef.current) { busyRef.current = false; setLoading(false); }
    }
  }, [resetInterview, refreshDashboard]);

  useEffect(() => {
    if (!user) return;
    const saved = sessionStorage.getItem(`interview_ai_active_${user.id}`);
    if (saved && /^\d+$/.test(saved)) void restoreInterview(Number(saved));
    return () => { runRef.current += 1; speech.stopListening(true); speech.stopSpeaking(); };
  }, [user?.id, restoreInterview, speech.stopListening, speech.stopSpeaking]);

  useEffect(() => {
    if (!user || !session) return;
    const key = `interview_ai_active_${user.id}`;
    if (phase === "FINAL_REPORT") sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, String(session.id));
  }, [user?.id, session?.id, phase]);

  useEffect(() => {
    if (!session || phase === "FINAL_REPORT") return;
    const updateClock = () => {
      const startedAt = Date.parse(session.started_at);
      setElapsedSeconds(Number.isFinite(startedAt) ? Math.max(0, Math.floor((Date.now() - startedAt) / 1000)) : 0);
    };
    updateClock();
    const timer = window.setInterval(updateClock, 1000);
    return () => window.clearInterval(timer);
  }, [session?.id, session?.started_at, phase === "FINAL_REPORT"]);

  const handleAuthenticated = (nextUser: User) => {
    authGenerationRef.current += 1;
    resetInterview();
    setActivePage("Mock Interview");
    setUser(nextUser);
    setName(nextUser.name);
    refreshDashboard();
  };

  const handleLogout = () => {
    authGenerationRef.current += 1;
    resetInterview();
    logoutApi();
    setUser(null);
    setJobDescriptions([]);
    setSelectedJobDescriptionId("");
    setUseCandidateContext(false);
    setStats(null);
    setSessions([]);
    setActivePage("Mock Interview");
  };

  const loadAndAsk = useCallback(async (sid: number, idx: number, run = runRef.current) => {
    const q = await fetchQuestion(sid, idx);
    if (run !== runRef.current) return;
    setQuestion(q);
    setQuestionIndex(idx);
    setTranscript("");
    setFallbackText("");
    setPhase("AI_ASKING");
    const completed = await speech.speak(q.text);
    if (completed && run === runRef.current) setPhase("WAITING_ANSWER");
  }, [speech.speak]);
  if (!authChecked) {
    return <div className="auth-page"><section className="auth-card">
      <h1>{authError ? "Chưa thể mở lại phiên đăng nhập" : "Đang kiểm tra phiên đăng nhập..."}</h1>
      {authError && <>
        <p role="alert">{authError}</p>
        <button onClick={() => { setAuthError(""); setAuthAttempt(value => value + 1); }}>Thử lại</button>
        <button onClick={() => { logoutApi(); setAuthChecked(true); }}>Đăng nhập lại</button>
      </>}
    </section></div>;
  }

  if (!user) {
    return authMode ? <AuthPage onAuthenticated={handleAuthenticated} initialMode={authMode} onBack={() => setAuthMode(null)} /> : <LandingPage onStart={setAuthMode} />;
  }
  const navigate = (page: Page) => {
    if (page !== "Mock Interview" && phase === "RECORDING") {
      setPhase("TRANSCRIBING");
      speech.stopListening();
      stopListenRef.current = null;
    }
    reportRequestRef.current += 1;
    setError(null);
    setActivePage(page);
    if (["Overview", "Prepared Answers", "Interview Records", "Reports"].includes(page)) void refreshDashboard();
    if (page !== "Reports") {
      setSelectedReport(null);
      setSelectedReportId(null);
    }
  };

  const openReport = async (item: Session) => {
    if (busyRef.current) return;
    if (item.status === "active") { await restoreInterview(item.id); return; }
    const request = ++reportRequestRef.current;
    setError(null);
    setActivePage("Reports");
    setSelectedReportId(item.id);
    setSelectedReport(null);
    try {
      const nextReport = await fetchReport(item.id);
      if (request === reportRequestRef.current) setSelectedReport(nextReport);
    } catch (e) {
      if (request === reportRequestRef.current) setError(errorText(e, "Báo cáo chưa sẵn sàng."));
    }
  };

  const avatarMode = (): "speaking" | "listening" | "idle" | "thinking" => {
    if (phase === "AI_ASKING" || phase === "AI_FEEDBACK_SPEAKING") return "speaking";
    if (phase === "RECORDING") return "listening";
    if (phase === "EVALUATING" || phase === "TRANSCRIBING") return "thinking";
    return "idle";
  };


  const startInterview = async () => {
    if (busyRef.current) return;
    if (!name.trim()) { setError("Vui lòng nhập họ tên ứng viên"); return; }
    setError(null);
    const run = ++runRef.current;
    busyRef.current = true;
    setLoading(true);
    try {
      const s = await createSession({ candidate_name: name.trim(), position, level,
        ...(selectedJobDescriptionId ? {job_description_id:Number(selectedJobDescriptionId)} : {}),
        use_candidate_context:useCandidateContext, question_mode:questionMode,
        ...(questionMode === "bank" && difficulty ? {difficulty} : {}),
      });
      if (run !== runRef.current) return;
      sessionStorage.setItem(`interview_ai_active_${user.id}`, String(s.id));
      setSession(s);
      setQuestion(null);
      setReport(null);
      setLastFeedback("");
      setActivePage("Mock Interview");
      setPhase("AI_ASKING");
      const welcome = `Xin chào ${s.candidate_name}, chào mừng bạn đến với buổi phỏng vấn thử vị trí ${s.position} hôm nay. Tôi là AI Interviewer và sẽ đồng hành cùng bạn trong buổi phỏng vấn này. Tôi sẽ lần lượt đặt ${s.total_questions} câu hỏi để tìm hiểu kiến thức và cách bạn giải quyết vấn đề. Bạn cứ thoải mái chia sẻ theo suy nghĩ của mình nhé. Nếu đã sẵn sàng, chúng ta cùng bắt đầu nào!`;
      const completed = await speech.speak(welcome);
      if (!completed || run !== runRef.current) return;
      await loadAndAsk(s.id, 0, run);
      refreshDashboard();
    } catch (e) {
      if (run === runRef.current) setError(errorText(e, "Không tạo được phiên. Bạn có thể mở lại từ lịch sử."));
    } finally {
      if (run === runRef.current) { busyRef.current = false; setLoading(false); }
    }
  };

  const replayQuestion = async () => {
    if (!question || busyRef.current || !["WAITING_ANSWER", "REVIEW_TRANSCRIPT"].includes(phase)) return;
    const run = runRef.current;
    const returnPhase = phase;
    busyRef.current = true;
    setPhase("AI_ASKING");
    const completed = await speech.speak(question.text);
    if (run === runRef.current) {
      busyRef.current = false;
      if (completed) setPhase(returnPhase);
    }
  };

  const startAnswer = () => {
    if (busyRef.current || !["WAITING_ANSWER", "REVIEW_TRANSCRIPT"].includes(phase)) return;
    const run = runRef.current;
    // Pressing the microphone explicitly switches from text fallback to voice.
    setUseFallback(false);
    setFallbackText("");
    setTranscript("");
    setError(null);
    setPhase("RECORDING");
    stopListenRef.current = speech.startListening(
      (text) => { if (run === runRef.current) setTranscript(text); },
      (err) => {
        if (run !== runRef.current) return;
        setError(`Micro/STT: ${err}. Bạn có thể dùng nhập text bên dưới.`);
        setUseFallback(true);
        setPhase("REVIEW_TRANSCRIPT");
      },
      () => {
        if (run !== runRef.current) return;
        stopListenRef.current = null;
        setPhase("REVIEW_TRANSCRIPT");
      },
    );
  };

  const stopRecording = () => {
    if (phase !== "RECORDING") return;
    setPhase("TRANSCRIBING");
    stopListenRef.current?.();
    stopListenRef.current = null;
  };

  const confirmAnswer = async () => {
    if (!session || !question || busyRef.current || phase !== "REVIEW_TRANSCRIPT") return;
    const run = runRef.current;
    const text = (useFallback ? fallbackText : transcript).trim();
    if (!text) { setError("Câu trả lời không được để trống"); return; }
    setError(null);
    busyRef.current = true;
    setPhase("EVALUATING");
    setLoading(true);
    try {
      const duration = useFallback ? undefined : speech.getRecordingDurationSec();
      const result = await evaluateAnswer(session.id, {
        question_index: questionIndex,
        transcript: text,
        answer_source: useFallback ? "text_fallback" : "voice",
        audio_duration: duration,
      });
      if (run !== runRef.current) return;
      setLastFeedback(result.spoken_feedback);
      setPhase("AI_FEEDBACK_SPEAKING");
      const completed = await speech.speak(result.spoken_feedback);
      if (!completed || run !== runRef.current) return;
      const next = questionIndex + 1;
      if (next >= question.total) {
        const fin = await finalizeSession(session.id);
        if (run !== runRef.current) return;
        setReport(fin.report);
        setSession((previous) => previous ? { ...previous, status: "completed" } : previous);
        setPhase("FINAL_REPORT");
        refreshDashboard();
        const overview = fin.report.overview;
        const score = typeof overview?.total_score === "number"
          ? `Bạn đạt ${Number.isInteger(overview.total_score) ? overview.total_score : overview.total_score.toFixed(1)} điểm${overview.grade_label ? `, xếp loại ${overview.grade_label}` : ""}.`
          : "";
        const reportClosing = fin.closing_remarks?.trim() ?? "";
        const thanks = /cảm ơn/i.test(reportClosing)
          ? ""
          : "Cảm ơn bạn đã dành thời gian tham gia và chia sẻ câu trả lời. ";
        const spokenClosing = `Chúc mừng ${session.candidate_name}, bạn đã hoàn thành buổi phỏng vấn thử cho vị trí ${session.position}. ${score} ${thanks}${reportClosing} Buổi phỏng vấn của chúng ta đến đây là kết thúc. Chúc bạn tự tin và thành công!`;
        try { await speech.speak(spokenClosing); } catch { /* report remains available on screen */ }
      } else {
        await loadAndAsk(session.id, next, run);
      }
    } catch (e) {
      if (run === runRef.current) {
        setError(errorText(e, "Lỗi đánh giá. Bạn có thể gửi lại hoặc khôi phục từ lịch sử."));
        setPhase("REVIEW_TRANSCRIPT");
      }
    } finally {
      if (run === runRef.current) { busyRef.current = false; setLoading(false); }
    }
  };

  const renderMockInterview = () => (
    <section className="mock-page">
      {!session && (
        <>
          <div className="hero-card">
            <div className="hero-card__icon" aria-hidden>□</div>
            <div><strong>Sẵn sàng luyện phỏng vấn lập trình viên?</strong><p>AI interviewer đọc câu hỏi bằng giọng nói, ghi nhận câu trả lời và tạo bảng đánh giá chi tiết.</p></div>
            <button className="btn hero-btn" type="button" onClick={startInterview} disabled={loading}>Voice interview mode</button>
          </div>
          <div className="video-grid">
            <section className="call-card"><span className="pill pill--blue">AI HOST</span><Avatar mode="idle" /><div className="participant-label"><strong>AI Interviewer</strong><small>Technical interviewer</small></div></section>
            <UserCamera statusLabel="Candidate" />
          </div>
          <p className="privacy-note">Camera là tùy chọn, chỉ xem trước trên thiết bị và không được phân tích. Trình duyệt nhận dạng giọng nói; transcript được lưu trên máy chủ và có thể gửi tới Gemini. Nếu bật ElevenLabs, nội dung cần đọc được gửi tới dịch vụ này để tạo âm thanh.</p>
          <div className="start-panel">
            <div className="setup-grid">
              <label>Họ tên ứng viên<input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nguyễn Văn A" /></label>
              <label>Vị trí luyện tập<select value={position} onChange={(e) => setPosition(e.target.value)}>{positions.map((p) => <option key={p} value={p}>{p}</option>)}</select></label>
              <label>Trình độ<select value={level} onChange={(e) => setLevel(e.target.value)}>{LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}</select></label>
              <label>Mô tả công việc (tùy chọn)<select value={selectedJobDescriptionId} onChange={(e) => setSelectedJobDescriptionId(e.target.value)}><option value="">Không chọn mô tả đã lưu</option>{jobDescriptions.map((item) => <option key={item.id} value={item.id}>{item.title}{item.company ? ` · ${item.company}` : ""}</option>)}</select></label>
              <label>Nguồn câu hỏi<select value={questionMode} onChange={e=>setQuestionMode(e.target.value as "ai" | "bank")}><option value="ai">AI theo CV/JD, có dự phòng ngân hàng</option><option value="bank">Ngân hàng câu hỏi đã duyệt</option></select></label>
              {questionMode === "bank" && <label>Độ khó<select value={difficulty} onChange={e=>setDifficulty(e.target.value as typeof difficulty)}><option value="">Mọi độ khó</option><option>Dễ</option><option>Trung bình</option><option>Khó</option></select></label>}
            </div>
            <InterviewContextPreview jobDescriptionId={selectedJobDescriptionId} enabled={useCandidateContext} onChange={setUseCandidateContext} onPrepare={()=>navigate("Resumes")} />
            {error && <p className="error">{error}</p>}
            <button className="btn primary start-btn" type="button" disabled={loading} onClick={startInterview}>Bắt đầu mock interview</button>
          </div>
          <section className="question-stage question-stage--empty"><div className="panel-heading"><span className="pill pill--blue">Interviewer</span></div><p>Các câu hỏi của interviewer sẽ xuất hiện tại đây</p></section>
        </>
      )}

      {session && (
        <>
          <div className="interview-toolbar">
            <div className="interview-toolbar__identity">
              <p className="eyebrow">BUỔI PHỎNG VẤN</p>
              <h2>{session.position}</h2>
              <p>{session.candidate_name} <span aria-hidden>·</span> {session.level}</p>
              <span className="interview-source-chip">{session.question_source === "gemini" ? "Câu hỏi cá nhân hóa bởi Gemini" : session.question_source === "question_bank_fallback" ? "Gemini đang lỗi · đang dùng câu hỏi mẫu" : "Bộ câu hỏi phỏng vấn mẫu"}</span>
            </div>
            <div className="interview-toolbar__actions">
              <span className="interview-clock"><i aria-hidden />{formatElapsed(elapsedSeconds)}</span>
              <span className="interview-progress-label">{question ? `Câu ${questionIndex + 1} / ${question.total}` : `Chuẩn bị ${session.total_questions} câu hỏi`}</span>
              <StatusBadge phase={phase} />
            </div>
            <div className="interview-progress-track" aria-label={question ? `Tiến độ câu ${questionIndex + 1} trên ${question.total}` : "Chưa bắt đầu câu hỏi"}>
              <span style={{ width: question ? `${((questionIndex + 1) / question.total) * 100}%` : "0%" }} />
            </div>
          </div>
          {phase !== "FINAL_REPORT" && <><div className="video-grid"><section className="call-card"><span className="pill pill--blue">AI HOST</span><Avatar mode={avatarMode()} /><div className="participant-label"><strong>AI Interviewer</strong><small>{phase === "AI_ASKING" ? "Đang đặt câu hỏi" : phase === "RECORDING" ? "Đang lắng nghe" : "Người phỏng vấn AI"}</small></div></section><UserCamera statusLabel="Ứng viên" recordingActive={phase === "RECORDING"} canRecord={phase === "WAITING_ANSWER" || phase === "RECORDING" || phase === "REVIEW_TRANSCRIPT"} onToggleRecording={phase === "RECORDING" ? stopRecording : startAnswer} /></div><p className="privacy-note">Micro chỉ dùng để nhận diện câu trả lời; camera không bắt buộc.</p></>}
          <div className="interview-main">
            {phase !== "FINAL_REPORT" && question && <><div className="question-meta"><p className="meta">CÂU {questionIndex + 1} / {question.total}</p><span>{question.group}</span></div><section className="question-stage question-stage--live"><div className="panel-heading"><span className="pill pill--blue">AI INTERVIEWER</span><button type="button" className="question-replay" onClick={replayQuestion} disabled={loading || !["WAITING_ANSWER", "REVIEW_TRANSCRIPT"].includes(phase)} aria-label="Nghe lại câu hỏi">↻ <span>Nghe lại</span></button></div><h2>{question.text}</h2>{question.difficulty && <p className="muted">{question.difficulty}{question.skills?.length ? ` · ${question.skills.join(", ")}` : ""}</p>}{!!question.rubric?.length && <details><summary>Tiêu chí đánh giá câu hỏi</summary><ul>{question.rubric.map(r=><li key={r.metric}>{r.description}: {r.weight}%</li>)}</ul></details>}<p className="question-hint">Bạn có thể chia sẻ cách suy nghĩ, kinh nghiệm và mong muốn của mình. Không cần trả lời theo khuôn mẫu.</p></section></>}
            {phase === "WAITING_ANSWER" && <button type="button" className="btn secondary" disabled={loading} onClick={() => { setUseFallback(true); setFallbackText(transcript); setPhase("REVIEW_TRANSCRIPT"); }}>Nhập câu trả lời bằng văn bản</button>}
            {phase === "WAITING_ANSWER" && <div className="answer-prompt"><span className="answer-prompt__dot" /><div><strong>Đến lượt bạn</strong><p>Nhấn biểu tượng micro trên khung hình để bắt đầu trả lời.</p></div></div>}
            {phase === "RECORDING" && <div className="card transcript-card"><div className="answer-live-heading"><h3>Đang lắng nghe câu trả lời</h3><span className="recording-indicator">ĐANG GHI ÂM</span></div><p className="transcript transcript--live">{transcript || "Hãy bắt đầu nói, nội dung sẽ xuất hiện tại đây..."}</p></div>}
            {phase === "REVIEW_TRANSCRIPT" && <div className="card transcript-card"><h3>Transcript — kiểm tra trước khi gửi</h3>{useFallback ? <><p className="muted">Nhận diện giọng nói chưa hoạt động. Bạn có thể nhập câu trả lời ở đây hoặc nhấn biểu tượng micro để thử lại.</p><textarea rows={5} value={fallbackText} onChange={(e) => setFallbackText(e.target.value)} placeholder="Nhập câu trả lời của bạn" /></> : <><p className="transcript">{transcript || "(Chưa có nội dung — nhấn biểu tượng micro để ghi âm lại)"}</p><button type="button" className="btn secondary" onClick={() => { setFallbackText(transcript); setUseFallback(true); }}>Sửa hoặc nhập bằng bàn phím</button></>}</div>}
            {lastFeedback && phase !== "FINAL_REPORT" && phase !== "AI_ASKING" && <p className="feedback-hint"><small>Nhận xét vừa rồi: {lastFeedback}</small></p>}
            {error && <p className="error">{error}</p>}
            {phase !== "FINAL_REPORT" && <div className="control-panel">{(phase === "WAITING_ANSWER" || phase === "REVIEW_TRANSCRIPT") && <button type="button" className="btn secondary" onClick={replayQuestion}>Nghe lại câu hỏi</button>}{phase === "REVIEW_TRANSCRIPT" && <button type="button" className="btn primary" onClick={confirmAnswer} disabled={loading}>Xác nhận câu trả lời</button>}</div>}
            {phase === "FINAL_REPORT" && report && <><button type="button" className="btn primary" onClick={() => { sessionStorage.removeItem(`interview_ai_active_${user.id}`); resetInterview(); }}>Luyện phiên mới</button><FinalReportView sessionId={session.id} report={report} onOpenLearning={()=>navigate("Luyện tập & tiến bộ")} /></>}
            {(error || !question) && phase !== "FINAL_REPORT" && !loading && <button type="button" className="btn secondary" onClick={() => restoreInterview(session.id)}>Thử khôi phục phiên</button>}
          </div>
          {!speech.ttsSupported && <p className="warn">Không có dịch vụ đọc tiếng nói khả dụng — câu hỏi vẫn hiển thị bằng chữ.</p>}
        </>
      )}
    </section>
  );

  let content: ReactNode = renderMockInterview();
  if (activePage === "Overview") content = <OverviewPage stats={stats} sessions={sessions} onOpenReport={openReport} onStart={() => setActivePage("Mock Interview")} />;
  if (activePage === "Interview Records") content = <RecordsPage sessions={sessions} onOpenReport={openReport} />;
  if (activePage === "Resumes") content = <ResumePage />;
  if (activePage === "Job Descriptions") content = <JobDescriptionsPage />;
  if (activePage === "Prepared Answers") content = <PreparedAnswersPage bank={questionBank} />;
  if (activePage === "Reports") content = <ReportsPage sessions={sessions} selectedReport={selectedReport} selectedReportId={selectedReportId} onOpenReport={openReport} />;
  if (activePage === "Luyện tập & tiến bộ") content = <LearningPage />;
  if (activePage === "Quản trị câu hỏi") content = user.role === "admin" ? <QuestionAdminPage /> : <p role="alert" className="error">Chỉ quản trị viên được truy cập ngân hàng câu hỏi.</p>;
  if (activePage === "Account") content = <AccountPage user={user} onLogout={handleLogout} />;

  return <AppShell activePage={activePage} onNavigate={navigate} user={user}>
    {activePage !== "Mock Interview" && error && <p className="error" role="alert">{error}</p>}
    {content}
  </AppShell>;
}
















