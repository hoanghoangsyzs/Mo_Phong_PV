import { useEffect, useState } from "react";
import { previewInterviewContext } from "../api/client";
import type { InterviewContext } from "../types";

export function InterviewContextPreview({ jobDescriptionId, enabled, onChange, onPrepare }: {
  jobDescriptionId: string; enabled: boolean; onChange: (value: boolean) => void; onPrepare: () => void;
}) {
  const [context,setContext] = useState<InterviewContext | null>(null);
  const [error,setError] = useState("");
  const [loading,setLoading] = useState(true);
  useEffect(() => {
    let canceled = false;
    setLoading(true);setError("");
    previewInterviewContext(jobDescriptionId).then(result => {if (!canceled) { setContext(result); if (!result.candidate) onChange(false); }})
      .catch(e => {if (!canceled) {setContext(null);setError(e instanceof Error ? e.message : "Không tải được ngữ cảnh.");}})
      .finally(() => {if (!canceled) setLoading(false);});
    return () => {canceled=true;};
  },[jobDescriptionId]);
  return <div className="context-preview">
    <label className="checkbox"><input type="checkbox" disabled={loading || !context?.candidate} checked={enabled && !!context?.candidate} onChange={e=>onChange(e.target.checked)} />Dùng kỹ năng và dự án từ CV tôi đã duyệt</label>
    {loading && <p className="muted">Đang đối chiếu hồ sơ...</p>}
    {!loading && !context?.candidate && <p className="muted">Chưa có thông tin CV đã duyệt. <button type="button" className="btn secondary compact" onClick={onPrepare}>Chuẩn bị hồ sơ CV</button></p>}
    {context?.candidate && <><p><b>Hồ sơ:</b> {context.candidate.position} · {context.candidate.skills.join(", ") || "Đã duyệt dự án"}</p>
      {context.job_title && <p><b>JD:</b> {context.job_title}</p>}
      {context.required_skills.length > 0 ? <><p><b>Từ khóa trùng hồ sơ:</b> {context.matched_skills.join(", ") || "Chưa xác định"}</p><p><b>Yêu cầu nên xác minh thêm:</b> {context.skills_to_verify.join(", ") || "Không có khoảng trống từ khóa trong phạm vi đối chiếu"}</p></> : <p className="muted">Chọn JD để đối chiếu yêu cầu. Bộ đối chiếu từ khóa có thể chưa nhận diện mọi kỹ năng.</p>}
      <small>{context.notice}</small></>}
    <p className="privacy-note">AI có thể hỏi từ dự án và yêu cầu JD cần xác minh. Chế độ ngân hàng chỉ ưu tiên câu hỏi liên quan đã có, không tự sinh câu hỏi mới.</p>
    {context?.job_description_truncated && <p className="warn">JD dài đã được rút gọn còn 12.000 ký tự khi gửi tạo câu hỏi. Bạn nên rút gọn JD để giữ rõ các yêu cầu quan trọng.</p>}
    {error && <p className="error" role="alert">{error}</p>}
  </div>;
}
