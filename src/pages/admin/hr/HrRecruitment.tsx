import { useEffect, useMemo, useState } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { BriefcaseBusiness, Plus, Search, Users, Eye, FileDown, X, CheckCircle2, CalendarDays } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import HrSubNav from '@/components/hr/HrSubNav';
import { useAuth } from '@/contexts/AuthContext';
import { useErpDraftAutosave } from '@/hooks/useErpDraftAutosave';

const db = supabase as any;
const statuses = ['received','under_review','shortlisted','interview','selected','rejected','withdrawn'];
const statusLabel = (s: string) => s.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
const employmentTypes = ['full_time','part_time','contract','casual','internship','temporary'];
const workplaceTypes = ['on_site','hybrid','remote'];
type Vacancy = { id:string; title:string; location:string; employment_type:string; workplace_type:string; summary:string; description:string; responsibilities:string[]; requirements:string[]; benefits:string[]; experience_required:string|null; education_required:string|null; salary_range:string|null; openings:number; status:string; closes_at:string|null; created_at:string };
type Application = { id:string; application_number:string; vacancy_id:string; applicant_name:string; email:string; phone:string; county:string|null; experience_years:number|null; highest_qualification:string|null; availability_date:string|null; cover_letter:string|null; cv_file_path:string; status:string; hr_notes:string|null; interview_at:string|null; rating:number|null; created_at:string; vacancy?:{title:string}|null };

const emptyJob = { title:'', location:'Nairobi, Kenya', employment_type:'full_time', workplace_type:'on_site', summary:'', description:'', responsibilities:'', requirements:'', benefits:'', experience_required:'', education_required:'', salary_range:'', openings:'1', closes_at:'' };

export default function HrRecruitment() {
  const { user } = useAuth();
  const jobDraft = useErpDraftAutosave(user?.id, 'hr-vacancy-editor', emptyJob);
  const job = jobDraft.value;
  const setJob = (value: typeof emptyJob) => jobDraft.setValue(value);
  const [tab,setTab] = useState<'vacancies'|'applications'>('vacancies');
  const [vacancies,setVacancies] = useState<Vacancy[]>([]);
  const [applications,setApplications] = useState<Application[]>([]);
  const [loading,setLoading] = useState(true);
  const [showForm,setShowForm] = useState(false);
  const [editing,setEditing] = useState<Vacancy|null>(null);
  const [saving,setSaving] = useState(false);
  const [search,setSearch] = useState('');
  const [filter,setFilter] = useState('all');
  const [activeApp,setActiveApp] = useState<Application|null>(null);
  const [notes,setNotes] = useState('');
  const [interviewAt,setInterviewAt] = useState('');

  const load = async () => {
    setLoading(true);
    const [v,a] = await Promise.all([
      db.from('hr_job_vacancies').select('*').order('created_at',{ascending:false}),
      db.from('hr_job_applications').select('*, vacancy:hr_job_vacancies(title)').order('created_at',{ascending:false}),
    ]);
    if(v.error) toast.error(v.error.message);
    if(a.error) toast.error(a.error.message);
    setVacancies(v.data||[]); setApplications(a.data||[]); setLoading(false);
  };
  useEffect(()=>{ load(); },[]);

  const counts = useMemo(()=>({
    published:vacancies.filter(v=>v.status==='published').length,
    draft:vacancies.filter(v=>v.status==='draft').length,
    received:applications.filter(a=>a.status==='received').length,
    inProgress:applications.filter(a=>['under_review','shortlisted','interview'].includes(a.status)).length,
  }),[vacancies,applications]);

  const filteredApps = applications.filter(a=>
    (filter==='all'||a.status===filter) &&
    (!search||[a.application_number,a.applicant_name,a.email,a.phone,a.vacancy?.title].some(v=>v?.toLowerCase().includes(search.toLowerCase())))
  );

  const openNew = () => { setEditing(null); setJob(emptyJob); setShowForm(true); };
  const openEdit = (v:Vacancy) => { setEditing(v); setJob({title:v.title,location:v.location,employment_type:v.employment_type,workplace_type:v.workplace_type,summary:v.summary,description:v.description,responsibilities:(v.responsibilities||[]).join('\n'),requirements:(v.requirements||[]).join('\n'),benefits:(v.benefits||[]).join('\n'),experience_required:v.experience_required||'',education_required:v.education_required||'',salary_range:v.salary_range||'',openings:String(v.openings),closes_at:v.closes_at?v.closes_at.slice(0,10):''}); setShowForm(true); };

  const saveJob = async (event:React.FormEvent) => {
    event.preventDefault(); setSaving(true);
    const payload = {
      title:job.title.trim(), location:job.location.trim(), employment_type:job.employment_type, workplace_type:job.workplace_type,
      summary:job.summary.trim(), description:job.description.trim(),
      responsibilities:job.responsibilities.split('\n').map(x=>x.trim()).filter(Boolean),
      requirements:job.requirements.split('\n').map(x=>x.trim()).filter(Boolean),
      benefits:job.benefits.split('\n').map(x=>x.trim()).filter(Boolean),
      experience_required:job.experience_required.trim()||null, education_required:job.education_required.trim()||null,
      salary_range:job.salary_range.trim()||null, openings:Number(job.openings), closes_at:job.closes_at?new Date(job.closes_at+'T23:59:59').toISOString():null,
      updated_by:(await supabase.auth.getUser()).data.user?.id||null,
    };
    const result = editing
      ? await db.from('hr_job_vacancies').update(payload).eq('id',editing.id)
      : await db.from('hr_job_vacancies').insert({...payload,created_by:(await supabase.auth.getUser()).data.user?.id||null});
    setSaving(false);
    if(result.error){toast.error(result.error.message);return;}
    toast.success(editing?'Vacancy updated':'Vacancy created as draft');
    setShowForm(false); jobDraft.clearDraft(); load();
  };

  const setVacancyStatus = async (v:Vacancy,status:string) => {
    const {error}=await db.from('hr_job_vacancies').update({status,updated_by:(await supabase.auth.getUser()).data.user?.id||null}).eq('id',v.id);
    if(error) toast.error(error.message); else {toast.success(status==='published'?'Vacancy published on the website':`Vacancy marked ${status}`);load();}
  };

  const updateApplication = async (app:Application,patch:Record<string,unknown>) => {
    const user=(await supabase.auth.getUser()).data.user;
    const {error}=await db.from('hr_job_applications').update({...patch,reviewed_by:user?.id||null,reviewed_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq('id',app.id);
    if(error){toast.error(error.message);return;}
    toast.success('Application updated'); setActiveApp(null); load();
  };

  const downloadCv = async (app:Application) => {
    const {data,error}=await supabase.storage.from('hr-applicant-documents').createSignedUrl(app.cv_file_path,60);
    if(error||!data?.signedUrl){toast.error('Could not create a secure CV download link.');return;}
    window.open(data.signedUrl,'_blank','noopener,noreferrer');
  };

  const openReview = (a:Application) => {setActiveApp(a);setNotes(a.hr_notes||'');setInterviewAt(a.interview_at?new Date(a.interview_at).toISOString().slice(0,16):'');};

  return <div>
    <HrSubNav title="Recruitment" subtitle="Manage vacancies, applicants, interviews and candidate decisions." actions={<Button onClick={openNew}><Plus className="h-4 w-4 mr-1"/>Create vacancy</Button>}/>
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
      {[['Published vacancies',counts.published],['Draft vacancies',counts.draft],['New applications',counts.received],['In recruitment',counts.inProgress]].map(([label,value])=><Card key={label} className="p-4"><p className="text-xs text-muted-foreground">{label}</p><p className="text-2xl font-bold mt-1">{value}</p></Card>)}
    </div>
    <div className="flex gap-2 border-b mb-4">
      <Button variant={tab==='vacancies'?'default':'ghost'} onClick={()=>setTab('vacancies')}>Vacancies ({vacancies.length})</Button>
      <Button variant={tab==='applications'?'default':'ghost'} onClick={()=>setTab('applications')}>Applications ({applications.length})</Button>
    </div>
    {tab==='vacancies' ? <div className="space-y-3">
      {vacancies.map(v=><Card key={v.id} className="p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="min-w-0"><div className="flex flex-wrap gap-2 items-center"><h3 className="font-semibold text-lg">{v.title}</h3><Badge variant="outline">{statusLabel(v.status)}</Badge></div><p className="text-sm text-muted-foreground mt-1">{v.location} · {statusLabel(v.employment_type)} · {v.openings} opening(s)</p><p className="text-sm mt-3">{v.summary}</p><p className="text-xs text-muted-foreground mt-2">{applications.filter(a=>a.vacancy_id===v.id).length} applications {v.closes_at? '· Closes '+new Date(v.closes_at).toLocaleDateString('en-KE'):''}</p></div>
          <div className="flex flex-wrap gap-2 shrink-0"><Button size="sm" variant="outline" onClick={()=>openEdit(v)}>Edit</Button>{v.status==='published'?<Button size="sm" variant="outline" onClick={()=>setVacancyStatus(v,'closed')}>Close vacancy</Button>:v.status==='closed'?<Button size="sm" onClick={()=>setVacancyStatus(v,'published')}>Reopen & publish</Button>:<Button size="sm" onClick={()=>setVacancyStatus(v,'published')}>Publish</Button>}<Button size="sm" variant="ghost" onClick={()=>{setTab('applications');setSearch(v.title);}}>View applicants</Button></div>
        </div>
      </Card>)}
      {!loading&&vacancies.length===0&&<Card className="p-10 text-center"><BriefcaseBusiness className="h-8 w-8 mx-auto text-muted-foreground mb-3"/><h3 className="font-semibold">No vacancies created</h3><p className="text-sm text-muted-foreground mt-1">Create a vacancy and publish it when it is ready for applicants.</p></Card>}
    </div> : <div>
      <Card className="p-3 mb-3 flex flex-col sm:flex-row gap-2"><div className="relative flex-1"><Search className="h-4 w-4 absolute left-3 top-2.5 text-muted-foreground"/><Input className="pl-9" placeholder="Search candidate, reference, role or contact" value={search} onChange={e=>setSearch(e.target.value)}/></div><Select value={filter} onValueChange={setFilter}><SelectTrigger className="w-full sm:w-48"><SelectValue placeholder="Filter status"/></SelectTrigger><SelectContent><SelectItem value="all">All statuses</SelectItem>{statuses.map(s=><SelectItem key={s} value={s}>{statusLabel(s)}</SelectItem>)}</SelectContent></Select></Card>
      <div className="space-y-2">{filteredApps.map(a=><Card key={a.id} className="p-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><span className="font-semibold">{a.applicant_name}</span><Badge variant="outline">{statusLabel(a.status)}</Badge></div><p className="text-xs text-muted-foreground font-mono mt-1">{a.application_number}</p><p className="text-sm text-muted-foreground mt-1">{a.vacancy?.title||'Vacancy'} · {a.email} · {a.phone}</p><p className="text-xs text-muted-foreground mt-1">Received {new Date(a.created_at).toLocaleString('en-KE')}</p></div><div className="flex gap-2 shrink-0"><Button size="sm" variant="outline" onClick={()=>downloadCv(a)}><FileDown className="h-4 w-4 mr-1"/>CV</Button><Button size="sm" onClick={()=>openReview(a)}><Eye className="h-4 w-4 mr-1"/>Review</Button></div></div>
      </Card>)}{!loading&&filteredApps.length===0&&<Card className="p-8 text-center text-sm text-muted-foreground">No applications match this search.</Card>}</div>
    </div>}
    {showForm&&<div className="fixed inset-0 z-[70] bg-black/50 flex items-start justify-center p-3 sm:p-6 overflow-y-auto" onMouseDown={e=>{if(e.target===e.currentTarget)setShowForm(false);}}>
      <Card className="w-full max-w-3xl my-5 p-5 sm:p-7">
        <div className="flex items-center justify-between mb-5"><div><h2 className="text-xl font-bold">{editing?'Edit vacancy':'Create vacancy'}</h2><p className="text-sm text-muted-foreground">New vacancies are saved as drafts until published.</p></div><Button size="icon" variant="ghost" onClick={()=>setShowForm(false)}><X className="h-4 w-4"/></Button></div>
        <form onSubmit={saveJob} className="space-y-4">
          {jobDraft.hasRecovery && <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-blue-200 bg-blue-50 p-3 text-xs text-blue-900"><span>Recovered an unfinished vacancy draft on this device. Changes are saved automatically ({jobDraft.saveState === 'saving' ? 'saving…' : 'saved'}).</span><Button type="button" size="sm" variant="outline" onClick={() => jobDraft.discardRecovery()}>Discard recovery</Button></div>}
          {!jobDraft.hasRecovery && <p className="mb-3 text-xs text-muted-foreground">Vacancy form autosave is active on this device.</p>}
          <div className="grid sm:grid-cols-2 gap-3">
            <label className="text-sm font-medium">Job title *<Input required className="mt-1" value={job.title} onChange={e=>setJob({...job,title:e.target.value})}/></label>
            <label className="text-sm font-medium">Location<Input className="mt-1" value={job.location} onChange={e=>setJob({...job,location:e.target.value})}/></label>
            <label className="text-sm font-medium">Employment type<select className="w-full h-10 mt-1 rounded-md border bg-background px-3" value={job.employment_type} onChange={e=>setJob({...job,employment_type:e.target.value})}>{employmentTypes.map(t=><option key={t} value={t}>{statusLabel(t)}</option>)}</select></label>
            <label className="text-sm font-medium">Work arrangement<select className="w-full h-10 mt-1 rounded-md border bg-background px-3" value={job.workplace_type} onChange={e=>setJob({...job,workplace_type:e.target.value})}>{workplaceTypes.map(t=><option key={t} value={t}>{statusLabel(t)}</option>)}</select></label>
            <label className="text-sm font-medium">Number of openings<Input type="number" min="1" required className="mt-1" value={job.openings} onChange={e=>setJob({...job,openings:e.target.value})}/></label>
            <label className="text-sm font-medium">Application closing date<Input type="date" className="mt-1" value={job.closes_at} onChange={e=>setJob({...job,closes_at:e.target.value})}/></label>
            <label className="text-sm font-medium sm:col-span-2">Short summary *<Input required maxLength={400} className="mt-1" value={job.summary} onChange={e=>setJob({...job,summary:e.target.value})}/></label>
            <label className="text-sm font-medium sm:col-span-2">Full description *<Textarea required rows={4} className="mt-1" value={job.description} onChange={e=>setJob({...job,description:e.target.value})}/></label>
            <label className="text-sm font-medium sm:col-span-2">Responsibilities (one per line)<Textarea rows={3} className="mt-1" value={job.responsibilities} onChange={e=>setJob({...job,responsibilities:e.target.value})}/></label>
            <label className="text-sm font-medium sm:col-span-2">Requirements (one per line)<Textarea rows={3} className="mt-1" value={job.requirements} onChange={e=>setJob({...job,requirements:e.target.value})}/></label>
            <label className="text-sm font-medium sm:col-span-2">Benefits (one per line)<Textarea rows={2} className="mt-1" value={job.benefits} onChange={e=>setJob({...job,benefits:e.target.value})}/></label>
            <label className="text-sm font-medium">Experience requirement<Input className="mt-1" value={job.experience_required} onChange={e=>setJob({...job,experience_required:e.target.value})}/></label>
            <label className="text-sm font-medium">Education requirement<Input className="mt-1" value={job.education_required} onChange={e=>setJob({...job,education_required:e.target.value})}/></label>
            <label className="text-sm font-medium sm:col-span-2">Salary / remuneration display (optional)<Input className="mt-1" value={job.salary_range} onChange={e=>setJob({...job,salary_range:e.target.value})} placeholder="Leave blank if not disclosed"/></label>
          </div>
          <div className="flex justify-end gap-2 pt-2"><Button type="button" variant="outline" onClick={()=>setShowForm(false)}>Cancel</Button><Button type="submit" disabled={saving}>{saving?'Saving…':editing?'Save changes':'Save as draft'}</Button></div>
        </form>
      </Card>
    </div>}
    {activeApp&&<div className="fixed inset-0 z-[70] bg-black/50 flex items-start justify-center p-3 sm:p-6 overflow-y-auto" onMouseDown={e=>{if(e.target===e.currentTarget)setActiveApp(null);}}>
      <Card className="w-full max-w-2xl my-5 p-5 sm:p-7">
        <div className="flex justify-between gap-3"><div><h2 className="text-xl font-bold">{activeApp.applicant_name}</h2><p className="text-xs font-mono text-muted-foreground mt-1">{activeApp.application_number}</p></div><Button size="icon" variant="ghost" onClick={()=>setActiveApp(null)}><X className="h-4 w-4"/></Button></div>
        <div className="grid sm:grid-cols-2 gap-3 text-sm my-5"><div><span className="text-muted-foreground">Position</span><p>{activeApp.vacancy?.title}</p></div><div><span className="text-muted-foreground">Email</span><p>{activeApp.email}</p></div><div><span className="text-muted-foreground">Phone</span><p>{activeApp.phone}</p></div><div><span className="text-muted-foreground">Location</span><p>{activeApp.county||'—'}</p></div><div><span className="text-muted-foreground">Experience</span><p>{activeApp.experience_years??'—'} years</p></div><div><span className="text-muted-foreground">Qualification</span><p>{activeApp.highest_qualification||'—'}</p></div><div><span className="text-muted-foreground">Available from</span><p>{activeApp.availability_date||'—'}</p></div><div><span className="text-muted-foreground">Received</span><p>{new Date(activeApp.created_at).toLocaleString('en-KE')}</p></div></div>
        <div className="mb-4"><Button variant="outline" onClick={()=>downloadCv(activeApp)}><FileDown className="h-4 w-4 mr-2"/>Download CV securely</Button></div>
        {activeApp.cover_letter&&<div className="rounded-lg bg-muted p-3 text-sm whitespace-pre-wrap mb-4"><p className="font-semibold mb-1">Cover letter</p>{activeApp.cover_letter}</div>}
        <label className="text-sm font-medium block mb-1">Recruitment status<select className="w-full h-10 rounded-md border bg-background px-3" value={activeApp.status} onChange={e=>setActiveApp({...activeApp,status:e.target.value})}>{statuses.map(s=><option key={s} value={s}>{statusLabel(s)}</option>)}</select></label>
        {activeApp.status==='interview'&&<label className="text-sm font-medium block mt-3">Interview date & time<Input type="datetime-local" className="mt-1" value={interviewAt} onChange={e=>setInterviewAt(e.target.value)}/></label>}
        <label className="text-sm font-medium block mt-3">Private HR notes<Textarea rows={4} className="mt-1" value={notes} onChange={e=>setNotes(e.target.value)} placeholder="Interview feedback, screening notes, next steps…"/></label>
        <div className="flex justify-end gap-2 mt-5"><Button variant="outline" onClick={()=>setActiveApp(null)}>Cancel</Button><Button onClick={()=>updateApplication(activeApp,{status:activeApp.status,hr_notes:notes.trim()||null,interview_at:activeApp.status==='interview'&&interviewAt?new Date(interviewAt).toISOString():null})}>Save candidate review</Button></div>
      </Card>
    </div>}
  </div>;
}
