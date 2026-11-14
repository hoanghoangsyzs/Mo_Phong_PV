import { useEffect, useState } from "react";
import { evaluateCV, fetchProfile, saveProfile } from "../api/client";
import type { CandidateProfile, CVReview } from "../types";
import { CandidateContextPanel } from "./CandidateContextPanel";

export function ResumePage() {
  const [profile, setProfile] = useState<CandidateProfile | null>(null);
  const [targetPosition, setTargetPosition] = useState("");
  const [skillsText, setSkillsText] = useState("");
  const [experienceSummary, setExperienceSummary] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [cvFile, setCvFile] = useState<File | null>(null);
  const [cvJobDescription, setCvJobDescription] = useState("");
  const [cvReview, setCvReview] = useState<CVReview | null>(null);
  const [cvError, setCvError] = useState("");
  const [evaluatingCv, setEvaluatingCv] = useState(false);

  useEffect(() => {
    fetchProfile().then((result) => {
      setProfile(result);
      setTargetPosition(result.target_position);
      setSkillsText(result.skills_text);
      setExperienceSummary(result.experience_summary);
    }).catch((e: unknown) => setError(e instanceof Error ? e.message : "Không tải được hồ sơ."))
      .finally(() => setLoading(false));
  }, []);

  const submit = async () => {
    setError("");
    setSaved(false);
    setSaving(true);
    try {
      const result = await saveProfile({
        target_position: targetPosition,
        skills_text: skillsText,
        experience_summary: experienceSummary,
      });
      setProfile(result);
      setSaved(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không lưu được hồ sơ.");
    } finally {
      setSaving(false);
    }
  };

  const reviewCv = async () => {
    setCvError("");
    setCvReview(null);
    if (!cvFile) { setCvError("Vui lòng chọn tệp CV."); return; }
    if (!targetPosition.trim()) { setCvError("Hãy nhập vị trí ứng tuyển ở phần hồ sơ trước."); return; }
    setEvaluatingCv(true);
    try {
      setCvReview(await evaluateCV(cvFile, targetPosition.trim(), cvJobDescription.trim()));
    } catch (e) {
      setCvError(e instanceof Error ? e.message : "Không thể đánh giá CV lúc này.");
    } finally {
      setEvaluatingCv(false);
    }
  };

  return (
    <section className="mock-page">
      <div className="section-title"><h2>Hồ sơ ứng viên</h2><p>Hồ sơ được lưu vào tài khoản của bạn để chuẩn bị cho các buổi luyện tập.</p></div>
      <div className="grid-2">
        <div className="card form-card">
          <label>Họ tên tài khoản<input value={profile?.name ?? ""} readOnly /></label>
          <label>Email<input value={profile?.email ?? ""} readOnly /></label>
          <label>Vị trí mục tiêu<input value={targetPosition} onChange={(e) => setTargetPosition(e.target.value)} maxLength={255} placeholder="Backend Developer Intern" /></label>
          <label>Kỹ năng chính<textarea value={skillsText} onChange={(e) => setSkillsText(e.target.value)} maxLength={8000} placeholder="Java, SQL, REST API, Git..." /></label>
          <label>Kinh nghiệm / dự án tiêu biểu<textarea value={experienceSummary} onChange={(e) => setExperienceSummary(e.target.value)} maxLength={12000} placeholder="Mô tả vai trò, công nghệ đã dùng và kết quả đạt được." /></label>
          {error && <p className="error">{error}</p>}
          {saved && <p className="success-message">Đã lưu hồ sơ.</p>}
          <button className="btn primary" type="button" onClick={submit} disabled={loading || saving}>{saving ? "Đang lưu..." : "Lưu hồ sơ"}</button>
        </div>
        <div className="card checklist-card">
          <h3>Checklist CV lập trình viên</h3>
          <ul>
            <li>Có dự án cá nhân hoặc đồ án nổi bật.</li>
            <li>Mô tả công nghệ, vai trò và kết quả đo được.</li>
            <li>Nêu rõ GitHub, demo, database, API và kiểm thử.</li>
            <li>Chuẩn bị ví dụ STAR cho các câu hỏi hành vi.</li>
          </ul>
        </div>
      </div>

      <section className="card form-card cv-review-form">
        <div className="section-title">
          <div><h3>AI đánh giá CV</h3><p>Gemini đối chiếu CV với vị trí mục tiêu và mô tả công việc.</p></div>
        </div>
        <label>CV (PDF, DOCX hoặc TXT, tối đa 10 MB)
          <input
            className="cv-file-input"
            type="file"
            accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
            onChange={(event) => { setCvFile(event.target.files?.[0] ?? null); setCvReview(null); setCvError(""); }}
          />
        </label>
        {cvFile && <p className="muted cv-file-name">Đã chọn: {cvFile.name} · {(cvFile.size / (1024 * 1024)).toFixed(2)} MB</p>}
        <label>Mô tả công việc (không bắt buộc)<textarea value={cvJobDescription} onChange={(event) => setCvJobDescription(event.target.value)} maxLength={12000} placeholder="Dán trách nhiệm và yêu cầu của vị trí để nhận đánh giá sát hơn." /></label>
        <p className="privacy-note cv-privacy-note">Tệp và văn bản CV chỉ được xử lý tạm thời, không lưu vào database hay hồ sơ tài khoản. Nội dung CV được gửi tới Gemini để phân tích; hãy cân nhắc xóa số điện thoại, địa chỉ và thông tin cá nhân không cần thiết trước khi tải lên. Kết quả chỉ mang tính tham khảo, không phải quyết định tuyển dụng.</p>
        {cvError && <p className="error">{cvError}</p>}
        <button className="btn primary" type="button" onClick={reviewCv} disabled={evaluatingCv || loading}>{evaluatingCv ? "Gemini đang phân tích CV..." : "Đánh giá CV bằng Gemini"}</button>
      </section>

      <CandidateContextPanel file={cvFile} position={targetPosition} />

      {cvReview && <section className="card cv-review-result">
        <div className="cv-review-summary">
          <div><p className="eyebrow">KẾT QUẢ THAM KHẢO</p><h3>{cvReview.overall_score}/100 · {cvReview.match_level}</h3></div>
          <p>{cvReview.summary}</p>
        </div>
        <h4>Đánh giá theo tiêu chí</h4>
        <div className="cv-criteria-list">
          {cvReview.criteria.map((criterion, index) => <article className="cv-criterion" key={`${criterion.name}-${index}`}>
            <div className="cv-criterion-heading"><strong>{criterion.name}</strong><b>{criterion.score}/100</b></div>
            <div className="cv-score-track"><span style={{ width: `${criterion.score}%` }} /></div>
            <p>{criterion.evidence}</p>
          </article>)}
        </div>
        <div className="cv-review-columns">
          {[
            ["Điểm mạnh", cvReview.strengths],
            ["Khoảng còn thiếu", cvReview.gaps],
            ["Gợi ý cải thiện", cvReview.recommendations],
            ["Câu hỏi nên chuẩn bị", cvReview.interview_questions],
          ].map(([heading, items]) => <section className="cv-review-list" key={heading as string}>
            <h4>{heading as string}</h4>
            {(items as string[]).length ? <ul>{(items as string[]).map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}</ul> : <p className="muted">Chưa có gợi ý.</p>}
          </section>)}
        </div>
      </section>}
    </section>
  );
}
