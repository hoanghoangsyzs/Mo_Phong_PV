import { useEffect, useState } from "react";
import { createPreparedAnswer, deletePreparedAnswer, fetchPreparedAnswers, updatePreparedAnswer } from "../api/client";
import type { PreparedAnswer, QuestionBank } from "../types";

export function PreparedAnswersPage({ bank }: { bank: QuestionBank }) {
  const [items, setItems] = useState<PreparedAnswer[]>([]);
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const bankQuestions = Object.values(bank).flatMap((questions) => questions.map((item) => item.text));

  useEffect(() => {
    fetchPreparedAnswers().then(setItems)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Không tải được câu trả lời đã chuẩn bị."))
      .finally(() => setLoading(false));
  }, []);

  const resetForm = () => { setQuestion(""); setAnswer(""); setEditingId(null); };
  const submit = async () => {
    setError("");
    setSaving(true);
    try {
      const body = { question, answer };
      const saved = editingId === null
        ? await createPreparedAnswer(body)
        : await updatePreparedAnswer(editingId, body);
      setItems((previous) => editingId === null
        ? [saved, ...previous]
        : previous.map((item) => item.id === saved.id ? saved : item));
      resetForm();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không lưu được câu trả lời.");
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id: number) => {
    setError("");
    try {
      await deletePreparedAnswer(id);
      setItems((previous) => previous.filter((item) => item.id !== id));
      if (editingId === id) resetForm();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không xóa được câu trả lời.");
    }
  };

  return (
    <section className="mock-page">
      <div className="section-title"><h2>Câu trả lời đã chuẩn bị</h2><p>Lưu bản nháp cho các câu hỏi thường gặp; chỉ bạn mới xem và chỉnh sửa được.</p></div>
      <div className="card form-card">
        <label>Chọn câu hỏi trong ngân hàng (hoặc nhập câu hỏi riêng)
          <select value="" onChange={(e) => { if (e.target.value) setQuestion(e.target.value); }}>
            <option value="">Chọn câu hỏi gợi ý...</option>
            {bankQuestions.map((item, index) => <option key={`${index}-${item}`} value={item}>{item}</option>)}
          </select>
        </label>
        <label>Câu hỏi<input value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={2000} placeholder="Nhập câu hỏi muốn chuẩn bị" /></label>
        <label>Bản nháp câu trả lời<textarea value={answer} onChange={(e) => setAnswer(e.target.value)} maxLength={12000} placeholder="Ghi ý chính, ví dụ thực tế và kết quả..." /></label>
        {error && <p className="error">{error}</p>}
        <div className="btn-row">
          <button className="btn primary" type="button" onClick={submit} disabled={saving || loading || !question.trim() || !answer.trim()}>{saving ? "Đang lưu..." : editingId === null ? "Lưu câu trả lời" : "Cập nhật câu trả lời"}</button>
          {editingId !== null && <button className="btn secondary" type="button" onClick={resetForm}>Hủy sửa</button>}
        </div>
      </div>
      <div className="prepared-answer-list">
        {items.map((item) => (
          <article className="card answer-card" key={item.id}>
            <h3>{item.question}</h3>
            <p className="prepared-answer-text">{item.answer}</p>
            <div className="btn-row">
              <button className="btn secondary compact" type="button" onClick={() => { setEditingId(item.id); setQuestion(item.question); setAnswer(item.answer); }}>Sửa</button>
              <button className="btn danger compact" type="button" onClick={() => remove(item.id)}>Xóa</button>
            </div>
          </article>
        ))}
        {!loading && items.length === 0 && <div className="card muted">Chưa lưu câu trả lời nào.</div>}
      </div>
    </section>
  );
}
