const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

// Dependency-free hook/JSX harness. Browser primitives and API calls are mocked;
// this covers state transitions, cancellation and recovery, not microphone quality.
function renderer(source, imports, globals = {}) {
  const cells = []; let index = 0, dirty = true, tree, effects = [];
  const changed = (a,b) => !a || !b || a.length !== b.length || a.some((x,i) => !Object.is(x,b[i]));
  const hooks = {
    useState(initial) { const i=index++; cells[i] ??= {value:typeof initial==='function'?initial():initial};
      return [cells[i].value, value => { const next=typeof value==='function'?value(cells[i].value):value;
        if (!Object.is(next,cells[i].value)) { cells[i].value=next; dirty=true; } }]; },
    useRef(value) { const i=index++; cells[i] ??= {current:value}; return cells[i]; },
    useCallback(fn,deps) { const i=index++; if (!cells[i] || changed(cells[i].deps,deps)) cells[i]={fn,deps}; return cells[i].fn; },
    useEffect(fn,deps) { const i=index++; const previous=cells[i];
      if (!previous || changed(previous.deps,deps)) { cells[i]={deps}; effects.push(() => {previous?.cleanup?.();cells[i].cleanup=fn();}); } },
  };
  const jsx = (type,props) => ({type,props:props??{}});
  const context={exports:{},console,Error,AbortController,URL,Date,setTimeout,clearTimeout,...globals,
    require(name) { if(name==='react') return hooks;
      if(name==='react/jsx-runtime') return {jsx,jsxs:jsx,Fragment:'fragment'};
      if(name in imports) return imports[name]; throw Error('Missing import '+name); }};
  vm.runInNewContext(ts.transpileModule(source.replaceAll('import.meta.env','({})'),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText,context);
  let component, componentProps = {};
  return {
    mount(exportName='default', props = {}) {component=context.exports[exportName];componentProps=props;return this.render();},
    render() {index=0;dirty=false;tree=component(componentProps);const pending=effects;effects=[];pending.forEach(f=>f());return tree;},
    async flush() {for(let i=0;i<30;i++){await Promise.resolve();if(dirty)this.render();}return tree;},
    get tree(){return tree;},
    unmount(){cells.forEach(c=>c?.cleanup?.());},
  };
}
function storage(values = new Map()) { return {getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,String(v)),removeItem:k=>values.delete(k),values}; }
function nodes(element) {
  if (element==null || typeof element!=='object') return [];
  if (Array.isArray(element)) return element.flatMap(nodes);
  return [element,...nodes(element.props?.children)];
}
const text = e => typeof e==='string'||typeof e==='number'?String(e):Array.isArray(e)?e.map(text).join(''):text(e?.props?.children??'');
function button(r,label) { const found=nodes(r.tree).find(e=>e.type==='button' && text(e)===label);assert.ok(found,'Button '+label);return found; }
function named(r,name) { const found=nodes(r.tree).find(e=>e.type?.name===name);assert.ok(found,'Component '+name);return found; }

function speechHarness() {
  let now=100000, currentRecognition, currentAudio, currentUtter, requests=0;
  class Recognition {constructor(){currentRecognition=this;}start(){}stop(){}}
  class Audio {constructor(){currentAudio=this;}async play(){}pause(){this.paused=true;}}
  class Utterance {constructor(value){this.text=value;}}
  const timers=new Map();let timerId=0;
  const window={SpeechRecognition:Recognition,setTimeout:fn=>{timers.set(++timerId,fn);return timerId;},clearTimeout:id=>timers.delete(id),
    speechSynthesis:{cancel(){},getVoices:()=>[],speak:u=>{currentUtter=u;}}};
  const r=renderer(fs.readFileSync(path.join(__dirname,'../src/hooks/useSpeech.ts'),'utf8'),{
    '../api/client':{synthesizeSpeech:async()=>{requests++;return {};}}},
    {window,Audio,SpeechSynthesisUtterance:Utterance,Date:{now:()=>now},localStorage:storage(),URL:{createObjectURL:()=> 'blob:test',revokeObjectURL(){}}});
  r.mount('useSpeech');
  return {r,window,get speech(){return r.tree;},get rec(){return currentRecognition;},get audio(){return currentAudio;},get utter(){return currentUtter;},
    advance(ms){now+=ms;},expire(){[...timers.values()].forEach(fn=>fn());},get requests(){return requests;}};
}
test('recording duration freezes when stopped; natural end notifies once', async()=>{
  const h=speechHarness();let ended=0;
  h.speech.startListening(()=>{},()=>{},()=>ended++);h.advance(10000);
  h.speech.stopListening();h.advance(20000);
  assert.equal(h.speech.getRecordingDurationSec(),10);
  h.rec.onend();assert.equal(ended,1);h.expire();assert.equal(ended,1);h.r.unmount();
});
test('STT natural end and no-speech error release the UI', ()=>{
  const h=speechHarness();let ended=0,error='';
  h.speech.startListening(()=>{},v=>error=v,()=>ended++);h.rec.onend();assert.equal(ended,1);
  h.speech.startListening(()=>{},v=>error=v,()=>ended++);h.rec.onerror({error:'no-speech'});
  assert.ok(error.includes('Chưa nhận'));assert.equal(ended,1);h.r.unmount();
});
test('final results arrive before review and repeated result events do not duplicate transcript',()=>{
  const h=speechHarness();let transcript='',review='';
  h.speech.startListening(v=>transcript=v,()=>{},()=>review=transcript);
  const results=[[{transcript:'Câu trả lời'}]];
  h.rec.onresult({results});h.speech.stopListening();
  h.rec.onresult({results});h.rec.onend();assert.equal(review,'Câu trả lời');h.r.unmount();
});
test('stopping Audio resolves canceled promise and unmount cancels active TTS',async()=>{
  const h=speechHarness();const p=h.speech.speak('Question');await h.r.flush();
  h.speech.stopSpeaking();assert.equal(await p,false);assert.equal(h.audio.paused,true);
  const second=h.speech.speak('Next');await h.r.flush();h.r.unmount();assert.equal(await second,false);
});
test('replay settles previous TTS, natural end settles current TTS',async()=>{
  const h=speechHarness();const p=h.speech.speak('First');await h.r.flush();
  const second=h.speech.speak('Second');assert.equal(await p,false);await h.r.flush();
  h.audio.onended();assert.equal(await second,true);h.r.unmount();
});
test('TTS timeout releases state and a new recording cancels speech',async()=>{
  const h=speechHarness();const p=h.speech.speak('Timeout');await h.r.flush();h.expire();assert.equal(await p,true);
  const second=h.speech.speak('Cancel for recording');await h.r.flush();h.speech.startListening(()=>{},()=>{});
  assert.equal(await second,false);h.r.unmount();
});

function appEnvironment() {
  const saved=storage(); const sessions=[];let nextId=1;
  const user={id:1,name:'Review',email:'review@example.test',role:'user'};
  const report={overview:{total_score:70,grade_label:'Khá'},session_info:{},per_question:[],closing_remarks:'Kết thúc'};
  const speech={sttSupported:true,ttsSupported:true,isSpeaking:false,speak:async()=>true,stopSpeaking(){},stopListening(){},
    startListening(onResult,onError,onEnd){this.onResult=onResult;this.onError=onError;this.onEnd=onEnd;return ()=>onEnd();},getRecordingDurationSec:()=>10};
  const api={getToken:()=>"test-token",fetchMe:async()=>user,fetchPositions:async()=>['Backend Developer'],fetchSessions:async()=>sessions,
    fetchStatistics:async()=>({}),fetchQuestionBank:async()=>({}),fetchJobDescriptions:async()=>[],
    createSession:async body=>{const s={...body,id:nextId++,total_questions:2,started_at:new Date().toISOString(),status:'active',answered:[]};sessions.push(s);return s;},
    fetchQuestion:async(id,index)=>({index,text:'Question '+index,group:'Kỹ thuật',total:2}),
    evaluateAnswer:async(id,body)=>{sessions.find(s=>s.id===id).answered.push(body.question_index);return {spoken_feedback:'Feedback'};},
    finalizeSession:async id=>{sessions.find(s=>s.id===id).status='completed';return {report,closing_remarks:'Kết thúc'};},
    fetchSessionProgress:async id=>{const s=sessions.find(s=>s.id===id);return {session:s,answered_indices:s.answered,next_question_index:[0,1].find(i=>!s.answered.includes(i))??null};},
    fetchReport:async()=>report,logout(){},fetchUsers:async()=>[],googleLogin(){},login(){},register(){}};
  const imports={'./api/client':api,'./hooks/useSpeech':{useSpeech:()=>speech}};
  for(const name of ['LandingPage','Avatar','FinalReportView','JobDescriptionsPage','PreparedAnswersPage','ResumePage','StatusBadge','UserCamera','InterviewContextPreview','LearningPage','QuestionAdminPage']){
    const stub={ [name]:function(){} };Object.defineProperty(stub[name],'name',{value:name});imports['./components/'+name]=stub;
  }
  const globals={sessionStorage:saved,localStorage:storage(),window:{setInterval:()=>1,clearInterval(){},setTimeout,clearTimeout}};
  function mount(){const r=renderer(fs.readFileSync(path.join(__dirname,'../src/App.tsx'),'utf8'),imports,globals);r.mount();return r;}
  return {mount,saved,sessions,api,speech,user};
}
async function start(r){await r.flush();await button(r,'Bắt đầu mock interview').props.onClick();await r.flush();}
async function answerText(r){button(r,'Nhập câu trả lời bằng văn bản').props.onClick();await r.flush();
  nodes(r.tree).find(e=>e.type==='textarea').props.onChange({target:{value:'Đây là câu trả lời thử nghiệm có giải thích.'}});await r.flush();
  await button(r,'Xác nhận câu trả lời').props.onClick();await r.flush();}
test('text mode completes a session, then starts another without logging out',async()=>{
  const e=appEnvironment(),r=e.mount();await start(r);await answerText(r);await answerText(r);
  assert.ok(named(r,'FinalReportView'));assert.equal(e.saved.getItem('interview_ai_active_1'),null);
  button(r,'Luyện phiên mới').props.onClick();await r.flush();await start(r);assert.equal(e.sessions.length,2);r.unmount();
});
test('reload restores first unanswered question and keeps user-specific session key',async()=>{
  const e=appEnvironment(),r=e.mount();await start(r);await answerText(r);r.unmount();
  const restored=e.mount();await restored.flush();
  assert.ok(text(restored.tree).includes('Question 1'));assert.ok(!text(restored.tree).includes('Question 0'));
  assert.equal(e.saved.getItem('interview_ai_active_1'),'1');restored.unmount();
});
test('natural STT end reaches review; replay is disabled during recording',async()=>{
  const e=appEnvironment(),r=e.mount();await start(r);
  named(r,'UserCamera').props.onToggleRecording();await r.flush();
  const replay=nodes(r.tree).find(n=>n.props?.['aria-label']==='Nghe lại câu hỏi');assert.equal(replay.props.disabled,true);
  e.speech.onResult('Transcript');e.speech.onEnd();await r.flush();assert.ok(button(r,'Xác nhận câu trả lời'));r.unmount();
});
test('mobile select reaches every page; logout removes selected report from UI',async()=>{
  const e=appEnvironment(),r=e.mount();await start(r);await answerText(r);await answerText(r);
  let shell=r.tree.type(r.tree.props);const select=nodes(shell).find(n=>n.props?.['aria-label']==='Điều hướng trang');
  assert.equal(nodes(select).filter(n=>n.type==='option').length,9);
  select.props.onChange({target:{value:'Account'}});await r.flush();named(r,'AccountPage').props.onLogout();await r.flush();
  named(r,'LandingPage').props.onStart('login');await r.flush();named(r,'AuthPage').props.onAuthenticated({...e.user,id:2});await r.flush();
  r.tree.props.onNavigate('Reports');await r.flush();assert.equal(named(r,'ReportsPage').props.selectedReport,null);r.unmount();
});
test('late interview response after logout cannot repopulate the session',async()=>{
  const e=appEnvironment(),r=e.mount();await r.flush();let release;
  e.api.createSession=()=>new Promise(resolve=>release=resolve);
  const pending=button(r,'Bắt đầu mock interview').props.onClick();await r.flush();
  r.tree.props.onNavigate('Account');await r.flush();named(r,'AccountPage').props.onLogout();await r.flush();
  release({id:99,total_questions:2});await pending;await r.flush();assert.ok(named(r,'LandingPage'));r.unmount();
});
test('stopped STT engine without onend has a bounded review fallback',()=>{
  const h=speechHarness();let ended=0;
  h.speech.startListening(()=>{},()=>{},()=>ended++);h.speech.stopListening();h.expire();assert.equal(ended,1);h.r.unmount();
});
test('browser fallback cancellation settles its promise',async()=>{
  const h=speechHarness();const p=h.speech.speak('Fallback');await h.r.flush();
  h.audio.onerror();assert.equal(h.utter.text,'Fallback');h.speech.stopSpeaking();assert.equal(await p,false);h.r.unmount();
});
test('recovery retries finalization after every answer was already saved',async()=>{
  const e=appEnvironment(),r=e.mount();await start(r);await answerText(r);
  const finalize=e.api.finalizeSession;e.api.finalizeSession=async()=>{throw Error('temporary failure');};
  await answerText(r);assert.ok(button(r,'Thử khôi phục phiên'));
  e.api.finalizeSession=finalize;await button(r,'Thử khôi phục phiên').props.onClick();await r.flush();
  assert.ok(named(r,'FinalReportView'));r.unmount();
});
test('double clicking start creates one session',async()=>{
  const e=appEnvironment(),r=e.mount();await r.flush();const click=button(r,'Bắt đầu mock interview').props.onClick;
  await Promise.all([click(),click()]);await r.flush();assert.equal(e.sessions.length,1);r.unmount();
});


function field(r,label) {
  const node=nodes(r.tree).find(n=>n.type==='label' && text(n).startsWith(label));
  assert.ok(node,'Field '+label);
  const control=nodes(node).find(n=>['input','select','textarea'].includes(n.type));
  assert.ok(control);return control;
}
function componentHarness(name,api,props={}) {
  const r=renderer(fs.readFileSync(path.join(__dirname,'../src/components/'+name+'.tsx'),'utf8'),{'../api/client':api});
  r.mount(name,props);return r;
}
test('reviewed CV needs confirmation, and editing revokes confirmation',async()=>{
  let saved;
  const api={fetchCandidateContext:async()=>({context:null}),prepareCandidateCV:async()=>({position:'Backend Developer',skills:['Python'],projects:['Dự án thư viện'],source:'local_extraction'}),
    approveCandidateContext:async body=>{saved=body;return {context:{...body,approved_at:'2026-11-14T00:00:00Z'}};}};
  const r=componentHarness('CandidateContextPanel',api,{file:{size:100},position:'Backend Developer'});await r.flush();
  await button(r,'Trích kỹ năng và dự án từ CV đã chọn').props.onClick();await r.flush();
  assert.equal(button(r,'Lưu thông tin CV đã duyệt').props.disabled,true);assert.equal(saved,undefined);
  const consent=nodes(r.tree).find(n=>n.type==='input'&&n.props.type==='checkbox');consent.props.onChange({target:{checked:true}});await r.flush();
  field(r,'Kỹ năng đã kiểm tra').props.onChange({target:{value:'Python\nSQL'}});await r.flush();assert.equal(button(r,'Lưu thông tin CV đã duyệt').props.disabled,true);
  nodes(r.tree).find(n=>n.type==='input'&&n.props.type==='checkbox').props.onChange({target:{checked:true}});await r.flush();
  await button(r,'Lưu thông tin CV đã duyệt').props.onClick();await r.flush();assert.equal(saved.approved,true);assert.equal(saved.skills.join(','),'Python,SQL');r.unmount();
});
test('CV extraction shows error without a selected file',async()=>{
  let requested=false;
  const r=componentHarness('CandidateContextPanel',{fetchCandidateContext:async()=>({context:null}),prepareCandidateCV:async()=>{requested=true;}},{file:null,position:'Backend'});
  await r.flush();await button(r,'Trích kỹ năng và dự án từ CV đã chọn').props.onClick();await r.flush();
  assert.equal(requested,false);assert.ok(text(r.tree).includes('Chọn tệp CV'));r.unmount();
});
test('interview preview shows reviewed skills and JD evidence gaps',async()=>{
  const r=componentHarness('InterviewContextPreview',{previewInterviewContext:async()=>({candidate:{position:'Backend',skills:['Python'],projects:[]},job_title:'Python API',required_skills:['Python','Docker'],matched_skills:['Python'],skills_to_verify:['Docker'],notice:'Không kết luận thiếu năng lực'})},
    {jobDescriptionId:'7',enabled:false,onChange(){},onPrepare(){}});
  await r.flush();assert.ok(text(r.tree).includes('Docker'));assert.ok(text(r.tree).includes('Python API'));
  assert.equal(nodes(r.tree).find(n=>n.type==='input').props.disabled,false);r.unmount();
});
test('session creation sends approved-CV choice and saved JD ID with bank filters',async()=>{
  const e=appEnvironment();e.api.fetchJobDescriptions=async()=>[{id:7,title:'Python API'}];const r=e.mount();await r.flush();
  named(r,'InterviewContextPreview').props.onChange(true);field(r,'Mô tả công việc (tùy chọn)').props.onChange({target:{value:'7'}});
  field(r,'Nguồn câu hỏi').props.onChange({target:{value:'bank'}});await r.flush();
  field(r,'Độ khó').props.onChange({target:{value:'Khó'}});await r.flush();await start(r);
  assert.equal(e.sessions[0].job_description_id,7);assert.equal(e.sessions[0].use_candidate_context,true);
  assert.equal(e.sessions[0].question_mode,'bank');assert.equal(e.sessions[0].difficulty,'Khó');r.unmount();
});
function practiceFixture(){return {id:1,source_session_id:1,position:'Backend',level:'Junior',question:{text:'Giải thích REST API?',group:'API',difficulty:'Dễ',skills:['REST'],rubric:[],sample_answer:'Tham chiếu'},baseline_score:40,target_score:80,instructions:'Bổ sung ví dụ',status:'todo',attempt_count:0,attempts:[]};}
test('practice submission shows feedback, persists history and refreshes progress',async()=>{
  let body;const task=practiceFixture();
  const api={fetchPracticeTasks:async()=>[task],fetchLearningProgress:async()=>({total_tasks:1,completed_tasks:0,total_attempts:body?1:0,notice:'Cùng rubric',groups:[]}),
    submitPracticeAttempt:async(id,transcript)=>{body={id,transcript};return {...task,status:'practicing',attempt_count:1,latest_score:65,attempts:[{id:4,score:65,created_at:'2026-11-14T00:00:00Z',result:{short_feedback:'Thêm ví dụ cụ thể',feedback_source:'rubric'}}]};}};
  const r=componentHarness('LearningPage',api);await r.flush();
  field(r,'Câu trả lời luyện tập').props.onChange({target:{value:'Câu trả lời có ví dụ'}});await r.flush();await button(r,'Nộp bài luyện').props.onClick();await r.flush();
  assert.equal(body.id,1);assert.ok(text(r.tree).includes('65/100'));assert.ok(text(r.tree).includes('Thêm ví dụ cụ thể'));assert.ok(text(r.tree).includes('Lịch sử 1 lượt luyện'));r.unmount();
});
test('progress renders distinct comparable groups without combining their scores',async()=>{
  const task=practiceFixture();const group={question:'REST API',comparison_key:'A',position:'Backend',level:'Junior',difficulty:'Dễ',skills:['REST'],baseline_score:40,latest_score:60,improvement:20,points:[{kind:'session_baseline',score:40,at:'2026-11-14T00:00:00Z'},{kind:'practice',score:60,at:'2026-11-14T01:00:00Z'}]};
  const r=componentHarness('LearningPage',{fetchPracticeTasks:async()=>[task],fetchLearningProgress:async()=>({total_tasks:1,completed_tasks:0,total_attempts:1,notice:'Cùng rubric',groups:[group,{...group,comparison_key:'B',question:'SQL',difficulty:'Khó'}]})});
  await r.flush();assert.equal(nodes(r.tree).filter(n=>n.type==='article'&&n.props.className==='progress-group').length,2);
  assert.ok(text(r.tree).includes('+20'));r.unmount();
});
test('admin creation submits metadata, reference answer and rubric',async()=>{
  let created;const api={fetchAdminQuestions:async()=>[],addAdminQuestion:async body=>{created=body;return {...body,id:11,revision:1};}};
  const r=componentHarness('QuestionAdminPage',api);await r.flush();
  for(const [label,value] of [['Nội dung câu hỏi','Bạn thiết kế API thế nào?'],['Từ khóa kỳ vọng','REST\nHTTP'],['Kỹ năng được kiểm tra','Thiết kế API'],['Đáp án tham chiếu','REST dùng tài nguyên và HTTP.']])field(r,label).props.onChange({target:{value}});
  await r.flush();await button(r,'Thêm câu hỏi').props.onClick();await r.flush();
  assert.equal(created.rubric.reduce((s,r)=>s+r.weight,0),100);assert.equal(created.skills[0],'Thiết kế API');assert.equal(created.sample_answer,'REST dùng tài nguyên và HTTP.');
  assert.ok(button(r,'Sửa câu #11'));r.unmount();
});
test('admin UI prevents saving an invalid rubric total',async()=>{
  const r=componentHarness('QuestionAdminPage',{fetchAdminQuestions:async()=>[]});await r.flush();
  nodes(r.tree).find(n=>n.props?.['aria-label']==='Trọng số focus_score').props.onChange({target:{value:'0'}});await r.flush();
  assert.equal(button(r,'Thêm câu hỏi').props.disabled,true);assert.ok(text(r.tree).includes('tổng 72%'));r.unmount();
});
test('question bank menu is admin-only and direct user navigation is denied',async()=>{
  const e=appEnvironment(),r=e.mount();await r.flush();const shell=r.tree.type(r.tree.props);
  assert.ok(!text(shell).includes('Quản trị câu hỏi'));r.tree.props.onNavigate('Quản trị câu hỏi');await r.flush();assert.ok(text(r.tree).includes('Chỉ quản trị viên'));r.unmount();
  const a=appEnvironment();a.user.role='admin';const admin=a.mount();await admin.flush();assert.ok(text(admin.tree.type(admin.tree.props)).includes('Quản trị câu hỏi'));admin.unmount();
});

test('anonymous startup shows login without checking the server',async()=>{
  const e=appEnvironment(); let checks=0;
  e.api.getToken=()=>null; e.api.fetchMe=async()=>{checks++;return e.user;};
  const r=e.mount();await r.flush();named(r,'LandingPage').props.onStart('register');await r.flush();assert.equal(named(r,'AuthPage').props.initialMode,'register');assert.equal(checks,0);r.unmount();
});
test('retry restores the existing session after a temporary startup failure',async()=>{
  const e=appEnvironment();e.api.fetchMe=async()=>{throw Error('Máy chủ phản hồi chậm.');};
  const r=e.mount();await r.flush();assert.match(text(r.tree),/Máy chủ phản hồi chậm/);
  e.api.fetchMe=async()=>e.user;button(r,'Thử lại').props.onClick();await r.flush();
  assert.ok(button(r,'Bắt đầu mock interview'));r.unmount();
});