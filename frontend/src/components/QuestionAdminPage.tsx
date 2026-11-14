import { useEffect, useState } from "react";
import { addAdminQuestion, fetchAdminQuestions, updateAdminQuestion } from "../api/client";
import type { ManagedQuestion, QuestionWrite, RubricCriterion } from "../types";

const baseRubric: RubricCriterion[] = [
  {metric:"focus_score",weight:28,description:"Đúng trọng tâm"},
  {metric:"coherence_score",weight:22,description:"Mạch lạc"},
  {metric:"fluency_score",weight:20,description:"Trôi chảy"},
  {metric:"keyword_score",weight:15,description:"Từ khóa"},
  {metric:"star_score",weight:10,description:"STAR"},
  {metric:"emotional_clarity_score",weight:5,description:"Diễn đạt"},
];
const empty = (): QuestionWrite => ({position:"Backend Developer",level:"All",group:"Kiến thức chuyên môn",text:"",keywords:[],skills:[],difficulty:"Trung bình",sample_answer:"",answer_tips:[],rubric:baseRubric.map(r=>({...r})),is_active:true});
const lines = (text: string) => text.split("\n").map(s=>s.trim()).filter(Boolean);

export function QuestionAdminPage() {
  const [items,setItems]=useState<ManagedQuestion[]>([]);
  const [draft,setDraft]=useState<QuestionWrite>(empty);
  const [editing,setEditing]=useState<{id:number;revision:number}|null>(null);
  const [keywords,setKeywords]=useState("");
  const [skills,setSkills]=useState("");
  const [tips,setTips]=useState("");
  const [filter,setFilter]=useState("");
  const [showArchived,setShowArchived]=useState(false);
  const [loading,setLoading]=useState(true);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState("");
  const [message,setMessage]=useState("");
  const reload=async()=>{setItems(await fetchAdminQuestions());};
  useEffect(()=>{let canceled=false;fetchAdminQuestions().then(data=>{if(!canceled)setItems(data);}).catch(e=>{if(!canceled)setError(e instanceof Error?e.message:"Không tải được ngân hàng câu hỏi.");}).finally(()=>{if(!canceled)setLoading(false);});return()=>{canceled=true;};},[]);
  const reset=()=>{setDraft(empty());setKeywords("");setSkills("");setTips("");setEditing(null);};
  const select=(q:ManagedQuestion)=>{
    setDraft({position:q.position,level:q.level,group:q.group,text:q.text,keywords:q.keywords,skills:q.skills,difficulty:q.difficulty,sample_answer:q.sample_answer,answer_tips:q.answer_tips,rubric:q.rubric.map(r=>({...r})),is_active:q.is_active});
    setKeywords(q.keywords.join("\n"));setSkills(q.skills.join("\n"));setTips(q.answer_tips.join("\n"));setEditing({id:q.id,revision:q.revision});setError("");setMessage("");
  };
  const weight=draft.rubric.reduce((sum,r)=>sum+r.weight,0);
  const save=async()=>{
    setError("");setMessage("");
    if(weight!==100){setError("Tổng trọng số rubric phải bằng 100%.");return;}
    setSaving(true);
    try {
      const body={...draft,keywords:lines(keywords),skills:lines(skills),answer_tips:lines(tips)};
      const row=editing?await updateAdminQuestion(editing.id,{...body,revision:editing.revision}):await addAdminQuestion(body);
      setItems(old=>editing?old.map(q=>q.id===row.id?row:q):[...old,row]);
      setMessage(`Đã lưu câu hỏi #${row.id}, phiên bản ${row.revision}. Các phiên đã tạo giữ nguyên câu hỏi cũ.`);reset();
    }catch(e){setError(e instanceof Error?e.message:"Không lưu được câu hỏi.");}
    finally{setSaving(false);}
  };
  const visible=items.filter(q=>(showArchived||q.is_active)&&`${q.position} ${q.text} ${q.skills.join(" ")}`.toLocaleLowerCase().includes(filter.toLocaleLowerCase()));
  return <section className="mock-page">
    <div className="section-title"><h2>Quản trị ngân hàng câu hỏi</h2><p>Quản lý câu hỏi, kỹ năng, độ khó, rubric và đáp án tham chiếu. Chỉ admin có quyền thay đổi.</p></div>
    <div className="card form-card"><h3>{editing?`Sửa câu #${editing.id} · phiên bản ${editing.revision}`:"Thêm câu hỏi"}</h3>
      <div className="grid-2"><label>Vị trí<input maxLength={255} value={draft.position} onChange={e=>setDraft({...draft,position:e.target.value})} /></label><label>Trình độ<select value={draft.level} onChange={e=>setDraft({...draft,level:e.target.value})}>{["All","Intern","Junior","Middle","Senior"].map(level=><option key={level} value={level}>{level==="All"?"Mọi trình độ":level}</option>)}</select></label></div>
      <div className="grid-2"><label>Nhóm câu hỏi<input maxLength={128} value={draft.group} onChange={e=>setDraft({...draft,group:e.target.value})} /></label><label>Độ khó<select value={draft.difficulty} onChange={e=>setDraft({...draft,difficulty:e.target.value as ManagedQuestion["difficulty"]})}>{["Dễ","Trung bình","Khó"].map(d=><option key={d}>{d}</option>)}</select></label></div>
      <label>Nội dung câu hỏi<textarea maxLength={2000} value={draft.text} onChange={e=>setDraft({...draft,text:e.target.value})} /></label>
      <div className="grid-2"><label>Từ khóa kỳ vọng (mỗi dòng một mục)<textarea value={keywords} onChange={e=>setKeywords(e.target.value)} /></label><label>Kỹ năng được kiểm tra (mỗi dòng một mục)<textarea value={skills} onChange={e=>setSkills(e.target.value)} /></label></div>
      <label>Đáp án tham chiếu<textarea rows={6} maxLength={12000} value={draft.sample_answer} onChange={e=>setDraft({...draft,sample_answer:e.target.value})} /></label>
      <label>Gợi ý trả lời (mỗi dòng một gợi ý)<textarea value={tips} onChange={e=>setTips(e.target.value)} /></label>
      <fieldset className="rubric-editor"><legend>Rubric · tổng {weight}%</legend><p className="muted">Trọng số áp dụng vào các chỉ số theo transcript. Mô tả hướng dẫn nhận xét; chưa phải bộ chấm đúng/sai ngữ nghĩa.</p>{draft.rubric.map((r,index)=><div className="rubric-editor-row" key={r.metric}><label>{baseRubric.find(b=>b.metric===r.metric)?.description??r.metric}<input aria-label={`Trọng số ${r.metric}`} type="number" min={0} max={100} step={1} value={r.weight} onChange={e=>setDraft({...draft,rubric:draft.rubric.map((v,i)=>i===index?{...v,weight:Number(e.target.value)}:v)})} /></label><label>Mô tả tiêu chí<input maxLength={500} value={r.description} onChange={e=>setDraft({...draft,rubric:draft.rubric.map((v,i)=>i===index?{...v,description:e.target.value}:v)})} /></label></div>)}</fieldset>
      <label className="checkbox"><input type="checkbox" checked={draft.is_active} onChange={e=>setDraft({...draft,is_active:e.target.checked})} />Đang sử dụng trong ngân hàng câu hỏi</label>
      <small>Bỏ chọn để ngừng dùng cho phiên mới. Câu hỏi đã nằm trong phiên hoặc bài luyện vẫn được giữ nguyên.</small>
      <div className="btn-row"><button type="button" className="btn primary" disabled={saving||loading||weight!==100||!draft.text.trim()||!draft.position.trim()||!keywords.trim()||!skills.trim()} onClick={save}>{saving?"Đang lưu...":editing?"Lưu thay đổi":"Thêm câu hỏi"}</button>{editing&&<button className="btn secondary" type="button" disabled={saving} onClick={reset}>Hủy sửa</button>}</div>
      {error&&<p className="error" role="alert">{error}</p>}{message&&<p className="success-message" role="status">{message}</p>}
    </div>
    <div className="card form-card"><h3>Danh sách câu hỏi</h3><label>Tìm nội dung, vị trí hoặc kỹ năng<input value={filter} onChange={e=>setFilter(e.target.value)} /></label><label className="checkbox"><input type="checkbox" checked={showArchived} onChange={e=>setShowArchived(e.target.checked)} />Hiện cả câu đã ngừng dùng</label><button className="btn secondary compact" type="button" disabled={saving} onClick={()=>reload().then(()=>setError("")).catch(e=>setError(String(e)))}>Tải lại ngân hàng</button>
      {loading&&<p>Đang tải...</p>}{!loading&&visible.length===0&&<p className="muted">Không có câu hỏi phù hợp bộ lọc.</p>}
      {visible.map(q=><article className="question-admin-item" key={q.id}><h4>{q.text}</h4><p>{q.position} · {q.level} · {q.difficulty} · v{q.revision} · {q.is_active?"Đang dùng":"Đã ngừng"}</p><p className="muted">{q.skills.join(", ")}</p><button className="btn secondary compact" type="button" disabled={saving} onClick={()=>select(q)}>Sửa câu #{q.id}</button></article>)}
    </div>
  </section>;
}
