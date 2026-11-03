import { useEffect, useState } from "react";
import { createJobDescription, deleteJobDescription, fetchJobDescriptions, updateJobDescription } from "../api/client";
import type { JobDescription } from "../types";

export function JobDescriptionsPage() {
  const [items, setItems] = useState<JobDescription[]>([]);
  const [title, setTitle] = useState("");
  const [company, setCompany] = useState("");
  const [description, setDescription] = useState("");
  const [requirements, setRequirements] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const reload = async () => setItems(await fetchJobDescriptions());
  useEffect(() => {
    reload().catch((e: unknown) => setError(e instanceof Error ? e.message : "Không tải được mô tả công việc."))
      .finally(() => setLoading(false));
  }, []);

  const submit = async () => {
    setError("");
    if (!title.trim()) { setError("Vui lòng nhập tên vị trí."); return; }
    setSaving(true);
    try {
      const body = { title, company, description, requirements };
      const item = editingId === null
        ? await createJobDescription(body)
        : await updateJobDescription(editingId, body);
      setItems((previous) => editingId === null
        ? [item, ...previous]
        : previous.map((row) => row.id === item.id ? item : row));
      resetForm();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không lưu được mô tả công việc.");
    } finally {
      setSaving(false);
    }
  };

  const resetForm = () => { setTitle(""); setCompany(""); setDescription(""); setRequirements(""); setEditingId(null); };

  const remove = async (id: number) => {
    setError("");
    try {
      await deleteJobDescription(id);
      setItems((previous) => previous.filter((item) => item.id !== id));
      if (editingId === id) resetForm();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không xóa được mô tả công việc.");
    }
  };

  return (
    <section className="mock-page">
      <div className="section-title"><h2>Mô tả công việc</h2><p>Lưu, chỉnh sửa và chọn mô tả ở màn hình phỏng vấn để Gemini cá nhân hóa câu hỏi.</p></div>
      <div className="card form-card job-description-form">
        <label>Tên vị trí<input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={255} placeholder="Backend Developer" /></label>
        <label>Công ty (không bắt buộc)<input value={company} onChange={(e) => setCompany(e.target.value)} maxLength={255} placeholder="Tên công ty" /></label>
        <label>Mô tả<textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={12000} placeholder="Trách nhiệm và môi trường làm việc..." /></label>
        <label>Yêu cầu<textarea value={requirements} onChange={(e) => setRequirements(e.target.value)} maxLength={12000} placeholder="Kỹ năng, kinh nghiệm và công nghệ..." /></label>
        {error && <p className="error">{error}</p>}
        <div className="btn-row">
          <button className="btn primary" type="button" onClick={submit} disabled={saving || loading}>{saving ? "Đang lưu..." : editingId === null ? "Lưu vị trí" : "Cập nhật vị trí"}</button>
          {editingId !== null && <button className="btn secondary" type="button" onClick={resetForm}>Hủy sửa</button>}
        </div>
      </div>
      <div className="job-description-list">
        {items.map((item) => (
          <article className="card job-description-item" key={item.id}>
            <div className="section-title"><div><h3>{item.title}</h3><p>{item.company || "Công ty chưa ghi"}</p></div><div className="btn-row"><button className="btn secondary compact" type="button" onClick={() => { setEditingId(item.id); setTitle(item.title); setCompany(item.company); setDescription(item.description); setRequirements(item.requirements); }}>Sửa</button><button className="btn danger compact" type="button" onClick={() => remove(item.id)}>Xóa</button></div></div>
            {item.description && <p>{item.description}</p>}
            {item.requirements && <p><b>Yêu cầu:</b> {item.requirements}</p>}
          </article>
        ))}
        {!loading && items.length === 0 && <div className="card muted">Chưa có mô tả công việc. Hãy thêm vị trí muốn luyện tập.</div>}
      </div>
    </section>
  );
}
