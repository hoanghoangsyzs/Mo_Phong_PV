import { useEffect, useState } from "react";
import { fetchLearningProgress, fetchPracticeTasks, submitPracticeAttempt } from "../api/client";
import type { LearningProgress, PracticeTask } from "../types";

const statusLabel = {todo:"Chưa luyện",practicing:"Đang luyện",completed:"Đạt mục tiêu"};
export function LearningPage() {
  const [tasks,setTasks]=useState<PracticeTask[]>([]);
  const [progress,setProgress]=useState<LearningProgress|null>(null);
  const [selected,setSelected]=useState<number|null>(null);
  const [answer,setAnswer]=useState("");
  const [loading,setLoading]=useState(true);
  const [submitting,setSubmitting]=useState(false);
  const [error,setError]=useState("");
  const load = async () => {
    setLoading(true);setError("");
    try {
      const [nextTasks,nextProgress]=await Promise.all([fetchPracticeTasks(),fetchLearningProgress()]);
      setTasks(nextTasks);setProgress(nextProgress);
      setSelected(old=>old ?? nextTasks.find(t=>t.status!=="completed")?.id ?? nextTasks[0]?.id ?? null);
    } finally { setLoading(false); }
  };
  useEffect(()=>{let canceled=false;
    Promise.all([fetchPracticeTasks(),fetchLearningProgress()]).then(([items,p])=>{if(canceled)return;setTasks(items);setProgress(p);setSelected(items.find(t=>t.status!=="completed")?.id??items[0]?.id??null);})
      .catch(e=>{if(!canceled)setError(e instanceof Error?e.message:"Không tải được bài luyện.");}).finally(()=>{if(!canceled)setLoading(false);});
    return()=>{canceled=true;};
  },[]);
  const task=tasks.find(t=>t.id===selected);
  const submit=async()=>{
    if(!task||!answer.trim()||submitting)return;
    setSubmitting(true);setError("");
    try {const updated=await submitPracticeAttempt(task.id,answer.trim());setTasks(items=>items.map(t=>t.id===updated.id?updated:t));setAnswer("");setProgress(await fetchLearningProgress());}
    catch(e){setError(e instanceof Error?e.message:"Không nộp được bài luyện.");}
    finally{setSubmitting(false);}
  };
  const latest=task?.attempts.at(-1);
  return <section className="mock-page">
    <div className="section-title"><h2>Luyện tập & tiến bộ</h2><p>Bài luyện được tạo sau khi hoàn tất phiên, tập trung vào các câu cần cải thiện.</p></div>
    {error&&<p className="error" role="alert">{error} <button className="btn secondary compact" type="button" onClick={()=>load().catch(e=>setError(String(e)))}>Tải lại dữ liệu</button></p>}
    {loading&&<p>Đang tải lộ trình...</p>}
    {!loading&&tasks.length===0&&!error&&<div className="card"><p>Hoàn tất một phiên phỏng vấn để nhận bài luyện cá nhân và mốc tiến bộ đầu tiên.</p></div>}
    {progress&&tasks.length>0&&<div className="metric-grid"><div className="metric-card"><span>Bài được giao</span><strong>{progress.total_tasks}</strong></div><div className="metric-card"><span>Đạt mục tiêu</span><strong>{progress.completed_tasks}</strong></div><div className="metric-card"><span>Lượt luyện</span><strong>{progress.total_attempts}</strong></div></div>}
    {tasks.length>0&&<div className="learning-layout"><div className="card learning-task-list"><h3>Bài luyện của bạn</h3>{tasks.map(t=><button key={t.id} type="button" disabled={submitting} className={`record-row ${t.id===selected?"record-row--selected":""}`} onClick={()=>{setSelected(t.id);setAnswer("");setError("");}}><span><strong>{t.question.text}</strong><small>{t.position} · {t.level} · {t.question.difficulty} · {statusLabel[t.status]}</small></span></button>)}</div>
    {task&&<div className="card form-card"><h3>{task.question.text}</h3><p>{task.instructions}</p><p><b>Mốc văn bản:</b> {task.baseline_score}/100 · <b>Mục tiêu:</b> {task.target_score}/100 · <b>Trạng thái:</b> {statusLabel[task.status]}</p>
      <small>Điểm mốc và các lượt luyện đều dùng cùng câu hỏi, độ khó và rubric văn bản. Không so trực tiếp với điểm tốc độ nói trong phiên.</small>
      {!!task.question.rubric?.length&&<details><summary>Tiêu chí của bài luyện</summary><ul>{task.question.rubric.map(r=><li key={r.metric}>{r.description} — {r.weight}%</li>)}</ul></details>}
      {task.question.sample_answer&&<details><summary>Đáp án tham chiếu để tự học</summary><p className="prepared-answer-text">{task.question.sample_answer}</p></details>}
      <label>Câu trả lời luyện tập<textarea rows={7} maxLength={12000} disabled={submitting} value={answer} onChange={e=>setAnswer(e.target.value)} /></label>
      <p className="privacy-note">Bài trả lời được lưu vào tài khoản; nếu bật Gemini, văn bản được gửi tới Gemini để nhận góp ý. Điểm vẫn do rubric tham khảo tính.</p>
      <button className="btn primary" type="button" disabled={submitting||!answer.trim()} onClick={submit}>{submitting?"Đang đánh giá...":"Nộp bài luyện"}</button>
      {latest&&<div className="practice-result" role="status"><h4>Lượt gần nhất: {latest.score}/100</h4><p>{latest.result.short_feedback}</p><small>Nguồn góp ý: {latest.result.feedback_source==="gemini"?"Gemini":"Rubric"}</small></div>}
      {task.attempts.length>0&&<details><summary>Lịch sử {task.attempts.length} lượt luyện</summary><ol>{task.attempts.map(a=><li key={a.id}>{new Date(a.created_at).toLocaleString("vi-VN")} — {a.score}/100</li>)}</ol></details>}
    </div>}</div>}
    {progress&&progress.groups.length>0&&<section className="card"><h3>Tiến bộ trên bài tương đương</h3><p className="muted">{progress.notice}</p>{progress.groups.map(g=><article key={g.comparison_key} className="progress-group"><h4>{g.question}</h4><p>{g.position} · {g.level} · {g.difficulty} · {g.skills.join(", ")}</p><p>Mốc {g.baseline_score} → gần nhất {g.latest_score}/100 · Thay đổi {g.improvement>0?"+":""}{g.improvement} điểm</p><ol className="progress-points" aria-label={`Lịch sử điểm ${g.question}`}>{g.points.map((p,i)=><li key={`${p.at}-${i}`}><span>{p.kind==="session_baseline"?"Mốc phiên":"Lượt luyện"} · {new Date(p.at).toLocaleString("vi-VN")}</span><meter min={0} max={100} value={p.score} aria-label={`Điểm ${p.score} trên 100`} /><b>{p.score}/100</b></li>)}</ol></article>)}</section>}
  </section>;
}
