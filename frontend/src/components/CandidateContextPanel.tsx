import { useEffect, useState } from "react";
import { approveCandidateContext, clearCandidateContext, fetchCandidateContext, prepareCandidateCV } from "../api/client";
import type { CandidateFacts } from "../types";

const lines = (value: string) => value.split("\n").map(s => s.trim()).filter(Boolean);

export function CandidateContextPanel({ file, position }: { file: File | null; position: string }) {
  const [draft, setDraft] = useState<CandidateFacts>({position:"",skills:[],projects:[]});
  const [skills, setSkills] = useState("");
  const [projects, setProjects] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const apply = (facts: CandidateFacts) => { setDraft(facts); setSkills(facts.skills.join("\n")); setProjects(facts.projects.join("\n")); setConfirmed(false); };
  useEffect(() => {
    let canceled = false;
    fetchCandidateContext().then(result => { if (!canceled && result.context) apply(result.context); })
      .catch(e => { if (!canceled) setError(e instanceof Error ? e.message : "Không tải được thông tin đã duyệt."); })
      .finally(() => { if (!canceled) setLoading(false); });
    return () => { canceled = true; };
  }, []);
  const extract = async () => {
    setError(""); setMessage("");
    if (!file) { setError("Chọn tệp CV ở phần trên trước khi trích xuất."); return; }
    if (!position.trim()) { setError("Nhập vị trí mục tiêu trước khi trích xuất."); return; }
    if (file.size > 10 * 1024 * 1024) { setError("CV không được vượt quá 10 MB."); return; }
    setBusy(true);
    try { apply(await prepareCandidateCV(file, position.trim())); }
    catch (e) { setError(e instanceof Error ? e.message : "Không trích xuất được CV."); }
    finally { setBusy(false); }
  };
  const save = async () => {
    if (!confirmed) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const result = await approveCandidateContext({position:draft.position || position, skills:lines(skills), projects:lines(projects), approved:true});
      apply(result.context); setMessage("Đã lưu thông tin bạn duyệt. Bạn có thể chọn dùng phần này khi bắt đầu phỏng vấn với JD.");
    } catch (e) { setError(e instanceof Error ? e.message : "Không lưu được thông tin."); }
    finally { setBusy(false); }
  };
  const clear = async () => {
    setBusy(true); setError(""); setMessage("");
    try { await clearCandidateContext(); apply({position,skills:[],projects:[]}); setMessage("Đã xóa thông tin CV dùng cho phiên mới. Các phiên cũ vẫn giữ bản chụp đã sử dụng."); }
    catch (e) { setError(e instanceof Error ? e.message : "Không xóa được thông tin."); }
    finally { setBusy(false); }
  };
  return <section className="card form-card">
    <div><h3>Duyệt CV để cá nhân hóa phỏng vấn</h3><p className="muted">Chỉ kỹ năng và dự án bạn xác nhận mới được lưu và dùng với JD. Tệp CV gốc không được lưu.</p></div>
    <button className="btn secondary" type="button" disabled={busy || loading} onClick={extract}>{busy ? "Đang xử lý..." : "Trích kỹ năng và dự án từ CV đã chọn"}</button>
    {draft.notice && <p className="privacy-note">{draft.notice}</p>}
    {draft.approved_at && <p className="muted">Bản đã duyệt: {new Date(draft.approved_at).toLocaleString("vi-VN")}</p>}
    <label>Vị trí của hồ sơ đã duyệt<input maxLength={255} value={draft.position} onChange={e => {setDraft({...draft,position:e.target.value});setConfirmed(false);}} placeholder={position || "Backend Developer"} /></label>
    <label>Kỹ năng đã kiểm tra (mỗi dòng một kỹ năng)<textarea value={skills} onChange={e => {setSkills(e.target.value);setConfirmed(false);}} rows={5} /></label>
    <label>Dự án và đóng góp đã kiểm tra (mỗi dòng một dự án)<textarea value={projects} onChange={e => {setProjects(e.target.value);setConfirmed(false);}} rows={5} /></label>
    <p className="privacy-note">Bạn có thể nhập thủ công nếu không dùng AI. Bỏ thông tin cá nhân không cần thiết. Khi bật cá nhân hóa, các mục đã duyệt được gửi tới Gemini cùng JD nếu máy chủ có cấu hình AI.</p>
    <label className="checkbox"><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />Tôi đã kiểm tra nội dung và đồng ý lưu để sử dụng cho phỏng vấn.</label>
    <div className="btn-row"><button className="btn primary" type="button" disabled={busy || loading || !confirmed || !(draft.position || position).trim() || (!skills.trim() && !projects.trim())} onClick={save}>Lưu thông tin CV đã duyệt</button>
      {draft.approved_at && <button className="btn danger" type="button" disabled={busy} onClick={clear}>Xóa thông tin đã duyệt</button>}</div>
    {error && <p className="error" role="alert">{error}</p>}{message && <p className="success-message" role="status">{message}</p>}
  </section>;
}
