import type { FinalReport } from "../types";
import { downloadReport } from "../api/client";
import { useState } from "react";

type Props = {
  sessionId: number;
  report: FinalReport;
  onOpenLearning?: () => void;
};

function value(row: Record<string, unknown>, key: string, fallback = "--") {
  const raw = row[key];
  return raw == null || raw === "" ? fallback : String(raw);
}

function scaledScore(row: Record<string, unknown>, key: string, fallbackKey?: string) {
  const raw = row[key] ?? (fallbackKey ? row[fallbackKey] : undefined);
  if (raw == null || raw === "") return "--";
  const score = Number(raw);
  return Number.isFinite(score) ? `${Math.round(score * 5)}/100` : "--";
}

function skillLabel(label: string) {
  if (label === "Mạch lạc cảm xúc") return "Mạch lạc lập luận (ước lượng từ transcript)";
  if (label === "Giọng nói / thời lượng") return "Độ dài câu trả lời (ước lượng)";
  return label;
}

export function FinalReportView({ sessionId, report, onOpenLearning }: Props) {
  const [exportError, setExportError] = useState("");
  const [exporting, setExporting] = useState<string | null>(null);
  const info = report.session_info as {
    candidate_name: string;
    position: string;
    level: string;
    started_at: string;
    ended_at: string;
    total_questions: number;
  };
  const ov = report.overview;

  const handleExport = async (format: "json" | "csv" | "html") => {
    setExportError("");
    setExporting(format);
    try {
      await downloadReport(sessionId, format);
    } catch (error) {
      setExportError(error instanceof Error ? error.message : "Không tải được báo cáo.");
    } finally {
      setExporting(null);
    }
  };

  return (
    <section className="final-report">
      <h2>Bảng đánh giá tổng hợp</h2>

      <div className="card">
        <h3>1. Thông tin phiên phỏng vấn</h3>
        <ul className="info-list">
          <li><b>Họ tên:</b> {info.candidate_name}</li>
          <li><b>Vị trí:</b> {info.position}</li>
          <li><b>Trình độ:</b> {info.level}</li>
          <li><b>Bắt đầu:</b> {info.started_at}</li>
          <li><b>Kết thúc:</b> {info.ended_at}</li>
          <li><b>Tổng câu hỏi:</b> {info.total_questions}</li>
        </ul>
      </div>

      <div className="card highlight">
        <h3>2. Điểm tổng quan</h3>
        <p className="score-big">{ov.total_score}/100 - <em>{ov.grade_label}</em></p>
        <p>{ov.overall_comment}</p>
        <p className="scoring-disclosure">Điểm là ước lượng để luyện tập, không phải kết luận tuyển dụng. Rubric mặc định theo transcript: trọng tâm 28%, mạch lạc 22%, trôi chảy 20%, từ khóa 15%, STAR 10%, diễn đạt 5%. Gemini hỗ trợ viết nhận xét và tóm tắt, không quyết định điểm số. Câu hỏi do admin cấu hình có thể dùng trọng số riêng; xem tiêu chí bên dưới. Các chỉ số này không phân tích cảm xúc hay danh tính. Hệ thống đối chiếu từ/cụm từ có ranh giới và giảm điểm câu chỉ liệt kê từ khóa hoặc lặp nội dung; chưa xác minh được mọi trường hợp đúng/sai chuyên môn.</p>
      </div>

      <div className="card">
        <h3>3. Bảng điểm theo từng câu hỏi</h3>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>STT</th>
                <th>Nhóm</th>
                <th>Câu hỏi</th>
                <th>Tóm tắt trả lời</th>
                <th>Trọng tâm</th>
                <th>Mạch lạc</th>
                <th>Trôi chảy</th>
                <th>Diễn đạt</th>
                <th>Điểm</th>
                <th>Nhận xét</th>
              </tr>
            </thead>
            <tbody>
              {report.per_question.map((row) => (
                <tr key={String(row.stt)}>
                  <td>{value(row, "stt")}</td>
                  <td>{value(row, "group")}</td>
                  <td>{value(row, "question")}{Array.isArray(row.rubric) && <details><summary>Rubric đã dùng</summary><ul>{(row.rubric as Array<{metric:string;description:string;weight:number}>).map(r=><li key={r.metric}>{r.description}: {r.weight}%</li>)}</ul></details>}</td>
                  <td>{value(row, "answer_summary")}</td>
                  <td>{scaledScore(row, "focus_score", "content_score")}</td>
                  <td>{scaledScore(row, "coherence_score", "structure_score")}</td>
                  <td>{scaledScore(row, "fluency_score")}</td>
                  <td>{scaledScore(row, "emotional_clarity_score")}</td>
                  <td>{value(row, "question_score")}</td>
                  <td>{value(row, "short_feedback")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <h3>4. Phân tích kỹ năng</h3>
        <ul>
          {report.skill_analysis.map((s) => (
            <li key={s.skill_group}>
              <b>{skillLabel(s.skill_group)}:</b> {s.score}/100 {s.notes ? <small>- {s.notes}</small> : null}
            </li>
          ))}
        </ul>
      </div>

      <div className="grid-2">
        <div className="card">
          <h3>5. Điểm mạnh (top 3)</h3>
          <ol>{report.strengths_top3.map((s) => <li key={s}>{s}</li>)}</ol>
        </div>
        <div className="card">
          <h3>6. Cần cải thiện (top 3)</h3>
          <ol>{report.weaknesses_top3.map((s) => <li key={s}>{s}</li>)}</ol>
        </div>
      </div>

      <div className="card">
        <h3>7. Từ khóa chuyên môn còn thiếu</h3>
        <p>{report.missing_keywords.join(", ") || "--"}</p>
      </div>

      <div className="card">
        <h3>8. Gợi ý cải thiện</h3>
        <ul>
          <li><b>Ôn kiến thức:</b> {Array.isArray(report.improvement_roadmap.topics_to_review) ? (report.improvement_roadmap.topics_to_review as string[]).join(", ") : report.improvement_roadmap.topics_to_review}</li>
          <li><b>Cấu trúc trả lời:</b> {report.improvement_roadmap.answer_structure}</li>
          <li><b>Ví dụ dự án:</b> {report.improvement_roadmap.project_examples}</li>
          <li><b>Diễn đạt:</b> {report.improvement_roadmap.clarity_tips}</li>
        </ul>
      </div>

      {report.interview_context?.candidate && <div className="card"><h3>Ngữ cảnh CV và JD đã dùng</h3><p><b>Kỹ năng đã duyệt:</b> {report.interview_context.candidate.skills.join(", ")}</p><p><b>JD:</b> {report.interview_context.job_title || "Mô tả nhập trực tiếp"}</p><p><b>Yêu cầu cần xác minh:</b> {report.interview_context.skills_to_verify.join(", ") || "Không có khoảng trống từ khóa được ghi nhận"}</p></div>}
      {!!report.practice_tasks?.length && <div className="card"><h3>Bài luyện sau phiên</h3><ol>{report.practice_tasks.map(task=><li key={task.id}><strong>{task.question}</strong><p>{task.instructions}</p><small>Mốc văn bản {task.baseline_score}/100 · Mục tiêu {task.target_score}/100</small></li>)}</ol>{onOpenLearning ? <button className="btn primary" type="button" onClick={onOpenLearning}>Mở bài luyện và theo dõi tiến bộ</button> : <p className="muted">Mở “Luyện tập & tiến bộ” trong menu để nộp bài.</p>}</div>}
      <div className="card">
        <h3>9. Xuất báo cáo</h3>
        <div className="btn-row">
          <button className="btn secondary" type="button" onClick={() => handleExport("json")} disabled={exporting !== null}>JSON</button>
          <button className="btn secondary" type="button" onClick={() => handleExport("csv")} disabled={exporting !== null}>CSV</button>
          <button className="btn secondary" type="button" onClick={() => handleExport("html")} disabled={exporting !== null}>HTML</button>
        </div>
        {exporting && <p className="muted">Đang tải báo cáo {exporting.toUpperCase()}...</p>}
        {exportError && <p className="error">{exportError}</p>}
      </div>
    </section>
  );
}
