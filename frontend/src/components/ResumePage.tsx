import { useEffect, useState } from "react";
import { fetchProfile, saveProfile } from "../api/client";
import type { CandidateProfile } from "../types";

export function ResumePage() {
  const [profile, setProfile] = useState<CandidateProfile | null>(null);
  const [targetPosition, setTargetPosition] = useState("");
  const [skillsText, setSkillsText] = useState("");
  const [experienceSummary, setExperienceSummary] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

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
    </section>
  );
}
