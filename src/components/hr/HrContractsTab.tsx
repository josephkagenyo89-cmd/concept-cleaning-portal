import { useEffect, useRef, useState } from 'react';
import jsPDF from 'jspdf';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Plus, FileText, Download, Pencil, Send, PenLine, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import type { Employee } from '@/lib/hr';
import { EMPLOYMENT_TEMPLATE_VERSION, renderEmploymentAgreement, type EmploymentTemplateData } from '@/lib/hr/employmentContractTemplate';

type Contract = {
  id: string; contract_number: string; employee_id: string; contract_title: string; contract_type: string;
  status: 'draft' | 'sent' | 'employee_signed' | 'executed' | 'voided';
  employment_type: string | null; job_title: string | null; department_name: string | null; work_location: string | null;
  start_date: string; end_date: string | null; salary_amount: number | null; salary_frequency: string | null;
  working_hours: string | null; probation_period: string | null; annual_leave_days: number | null; notice_period: string | null;
  responsibilities: string; terms_and_conditions: string; notes: string | null;
  employee_signed_name: string | null; employee_signature_data: string | null; employee_signed_at: string | null;
  employee_acknowledged_at: string | null; employee_acknowledgement_text: string | null; employee_acknowledgement_version: string | null;
  management_signed_name: string | null; management_signature_data: string | null; management_signed_at: string | null;
  executed_file_path: string | null; created_at: string;
  employment_template_data?: EmploymentTemplateData; employment_template_version?: string | null;
  employment_agreement_snapshot?: string | null; employment_agreement_snapshot_at?: string | null;
};
type ContractForm = {
  contract_title: string; contract_type: string; employment_type: string; job_title: string; department_name: string;
  work_location: string; start_date: string; end_date: string; salary_amount: string; salary_frequency: string;
  working_hours: string; probation_period: string; annual_leave_days: string; notice_period: string;
  responsibilities: string; terms_and_conditions: string; notes: string; template_data: EmploymentTemplateData;
};

const today = () => new Date().toISOString().slice(0, 10);
const money = (v?: number | null) => v == null ? 'Not specified' : 'KES ' + Number(v).toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dateLabel = (v?: string | null) => v ? new Date(v.slice(0, 10) + 'T00:00:00').toLocaleDateString('en-KE', { day: '2-digit', month: 'short', year: 'numeric' }) : 'Not specified';
const statusStyle = (s: string) => s === 'executed' ? 'bg-success/15 text-success border-success/30' : s === 'employee_signed' ? 'bg-info/15 text-info border-info/30' : s === 'sent' ? 'bg-warning/15 text-warning border-warning/30' : 'bg-muted text-muted-foreground';

function makeForm(employee: Employee, jobTitle: string, departmentName: string, salary?: number | null): ContractForm {
  return {
    contract_title: 'Employment Agreement',
    contract_type: employee.employment_type === 'casual' ? 'casual' : employee.employment_type === 'intern' ? 'internship' : 'employment',
    employment_type: employee.employment_type || 'permanent', job_title: jobTitle || '', department_name: departmentName || '',
    work_location: employee.work_location || '', start_date: employee.hire_date || today(), end_date: '',
    salary_amount: salary != null ? String(salary) : '', salary_frequency: 'monthly', working_hours: '',
    probation_period: '', annual_leave_days: '', notice_period: '', responsibilities: '', terms_and_conditions: '', notes: '', template_data: { other_allowances: '0.00', contract_duration: 'Ongoing / indefinite' },
  };
}

function buildPdf(contract: Contract | ContractForm, employee: Employee, employeeSignature?: string | null, managementSignature?: string | null, agreementText?: string | null) {
  const doc = new jsPDF();
  const c = contract as any;
  let y = 18;
  const pageIfNeeded = (height = 5) => { if (y + height > 278) { doc.addPage(); y = 18; } };
  const writeText = (value: string, fontSize = 9, lineHeight = 4.5) => {
    doc.setFont('helvetica', 'normal'); doc.setFontSize(fontSize);
    const lines = doc.splitTextToSize(value, 180);
    lines.forEach((line: string) => { pageIfNeeded(lineHeight); doc.text(line, 15, y); y += lineHeight; });
  };
  doc.setTextColor(35, 35, 35); doc.setFont('helvetica', 'bold'); doc.setFontSize(15);
  doc.text('CONCEPT CLEANING SERVICES', 15, y); y += 10; doc.setDrawColor(190); doc.line(15, y, 195, y); y += 8;
  writeText(agreementText || 'EMPLOYMENT AGREEMENT DRAFT — complete all required particulars before sending.', 9, 4.5);
  if (c.employee_acknowledgement_text || employeeSignature || managementSignature) {
    y += 5; pageIfNeeded(10); doc.setFont('helvetica', 'bold'); doc.setFontSize(11);
    doc.text('EMPLOYEE ACKNOWLEDGEMENT & SIGNATURE RECORD', 15, y); y += 8;
    if (c.employee_acknowledgement_text) writeText(c.employee_acknowledgement_text, 8, 4);
    if (c.employee_acknowledged_at) writeText('Acknowledged: ' + new Date(c.employee_acknowledged_at).toLocaleString('en-KE'), 8, 4);
    if (employeeSignature) {
      pageIfNeeded(35); writeText('Employee: ' + (c.employee_signed_name || employee.full_name || ''), 8, 4);
      doc.addImage(employeeSignature, 'PNG', 15, y, 58, 20); y += 24;
      writeText('Employee signed: ' + (c.employee_signed_at ? new Date(c.employee_signed_at).toLocaleString('en-KE') : 'Recorded electronically'), 8, 4);
    }
    if (managementSignature) {
      pageIfNeeded(35); writeText('For Concept Cleaning Services: ' + (c.management_signed_name || ''), 8, 4);
      doc.addImage(managementSignature, 'PNG', 15, y, 58, 20); y += 24;
      writeText('Management countersigned: ' + (c.management_signed_at ? new Date(c.management_signed_at).toLocaleString('en-KE') : 'Recorded electronically'), 8, 4);
    }
  }
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i); doc.setFontSize(8); doc.setTextColor(120);
    doc.text('Concept Cleaning Services · Confidential employment record · ' + (c.employment_template_version || EMPLOYMENT_TEMPLATE_VERSION), 15, 287);
    doc.text('Page ' + i + ' of ' + pages, 195, 287, { align: 'right' });
  }
  return doc;
}
function SignaturePad({ title, onChange }: { title: string; onChange: (value: string) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [hasInk, setHasInk] = useState(false);
  const point = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!; const rect = canvas.getBoundingClientRect();
    return { x: (e.clientX - rect.left) * canvas.width / rect.width, y: (e.clientY - rect.top) * canvas.height / rect.height };
  };
  const start = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.preventDefault(); const canvas = canvasRef.current!; const ctx = canvas.getContext('2d'); if (!ctx) return;
    const p = point(e); ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#202020';
    drawing.current = true; canvas.setPointerCapture(e.pointerId);
  };
  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return; e.preventDefault(); const ctx = canvasRef.current?.getContext('2d'); if (!ctx) return;
    const p = point(e); ctx.lineTo(p.x, p.y); ctx.stroke(); setHasInk(true);
  };
  const stop = () => { if (!drawing.current) return; drawing.current = false; const canvas = canvasRef.current; if (canvas) onChange(canvas.toDataURL('image/png')); };
  const clear = () => { const canvas = canvasRef.current; canvas?.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height); setHasInk(false); onChange(''); };
  return <div className="space-y-2">
    <div className="flex items-center justify-between"><Label>{title}</Label><Button type="button" size="sm" variant="ghost" onClick={clear}>Clear</Button></div>
    <canvas ref={canvasRef} width={720} height={180} onPointerDown={start} onPointerMove={move} onPointerUp={stop} onPointerCancel={stop}
      className="w-full h-28 rounded-md border bg-white touch-none cursor-crosshair" aria-label={title + ' signature area'} />
    <p className="text-xs text-muted-foreground">{hasInk ? 'Signature captured on this device.' : 'Sign in the box using a finger, stylus or mouse.'}</p>
  </div>;
}

export default function HrContractsTab({ employee, jobTitle, departmentName }: { employee: Employee; jobTitle: string; departmentName: string }) {
  const { user } = useAuth();
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [salary, setSalary] = useState<number | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Contract | null>(null);
  const [form, setForm] = useState<ContractForm>(() => makeForm(employee, jobTitle, departmentName));
  const [saving, setSaving] = useState(false);
  const [employeeName, setEmployeeName] = useState(employee.full_name || '');
  const [employeeSignature, setEmployeeSignature] = useState('');
  const [acknowledgedContractId, setAcknowledgedContractId] = useState<string | null>(null);
  const [readContractId, setReadContractId] = useState<string | null>(null);
  const [managementName, setManagementName] = useState('');
  const [managementSignature, setManagementSignature] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = async () => {
    const { data, error } = await (supabase as any).from('hr_employee_contracts').select('*').eq('employee_id', employee.id).order('created_at', { ascending: false });
    if (error) toast.error(error.message); setContracts(data || []);
  };
  useEffect(() => {
    setEmployeeName(employee.full_name || '');
    load();
    supabase.from('employee_compensation').select('basic_salary').eq('employee_id', employee.id).maybeSingle()
      .then(({ data }) => setSalary(data?.basic_salary == null ? null : Number(data.basic_salary)));
  }, [employee.id]);

  const openNew = () => { setEditing(null); setForm(makeForm(employee, jobTitle, departmentName, salary)); setDialogOpen(true); };
  const openEdit = (c: Contract) => {
    setEditing(c);
    setForm({
      contract_title: c.contract_title, contract_type: c.contract_type, employment_type: c.employment_type || '',
      job_title: c.job_title || '', department_name: c.department_name || '', work_location: c.work_location || '',
      start_date: c.start_date || today(), end_date: c.end_date || '', salary_amount: c.salary_amount == null ? '' : String(c.salary_amount),
      salary_frequency: c.salary_frequency || 'monthly', working_hours: c.working_hours || '', probation_period: c.probation_period || '',
      annual_leave_days: c.annual_leave_days == null ? '' : String(c.annual_leave_days), notice_period: c.notice_period || '',
      responsibilities: c.responsibilities || '', terms_and_conditions: c.terms_and_conditions || '', notes: c.notes || '', template_data: c.employment_template_data || { other_allowances: '0.00', contract_duration: 'Ongoing / indefinite' },
    });
    setDialogOpen(true);
  };

  const saveDraft = async () => {
    if (!form.contract_title.trim() || !form.job_title.trim() || !form.start_date || !form.terms_and_conditions.trim()) {
      toast.error('Complete the contract title, position, start date and terms before saving.'); return;
    }
    setSaving(true);
    const payload: any = {
      employee_id: employee.id, contract_title: form.contract_title.trim(), contract_type: form.contract_type,
      employment_type: form.employment_type || null, job_title: form.job_title.trim(), department_name: form.department_name || null,
      work_location: form.work_location || null, start_date: form.start_date, end_date: form.end_date || null,
      salary_amount: form.salary_amount === '' ? null : Number(form.salary_amount), salary_frequency: form.salary_frequency || null,
      working_hours: form.working_hours || null, probation_period: form.probation_period || null,
      annual_leave_days: form.annual_leave_days === '' ? null : Number(form.annual_leave_days), notice_period: form.notice_period || null,
      responsibilities: form.responsibilities, terms_and_conditions: form.terms_and_conditions, notes: form.notes || null,
      employment_template_data: form.template_data,
      updated_by: user?.id || null,
    };
    const result = editing
      ? await (supabase as any).from('hr_employee_contracts').update(payload).eq('id', editing.id).eq('status', 'draft').select('*').single()
      : await (supabase as any).from('hr_employee_contracts').insert({ ...payload, created_by: user?.id || null }).select('*').single();
    setSaving(false);
    if (result.error) return toast.error(result.error.message);
    toast.success(editing ? 'Contract draft updated' : 'Contract ' + result.data.contract_number + ' created');
    setDialogOpen(false); load();
  };

  const addTimeline = async (c: Contract, title: string, description: string) => {
    await supabase.from('employee_timeline').insert({
      employee_id: employee.id, event_type: 'contract', event_title: title, description,
      reference_type: 'hr_employee_contract', reference_id: c.id, created_by: user?.id || null,
    });
  };

  const markSent = async (c: Contract) => {
    const rendered = renderEmploymentAgreement(c as any, employee as any, c.employment_template_data || {});
    if (rendered.missing.length) return toast.error('Complete these required agreement particulars before sending: ' + rendered.missing.join(', ').replace(/_/g, ' '));
    setBusyId(c.id);
    const sentAt = new Date().toISOString();
    const { error } = await (supabase as any).from('hr_employee_contracts').update({
      status: 'sent', sent_at: sentAt, employment_template_version: EMPLOYMENT_TEMPLATE_VERSION,
      employment_agreement_snapshot: rendered.text, employment_agreement_snapshot_at: sentAt, updated_by: user?.id || null,
    }).eq('id', c.id).eq('status', 'draft');
    setBusyId(null); if (error) return toast.error(error.message);
    await addTimeline(c, 'Employment Contract Sent', c.contract_number + ' sent for review using ' + EMPLOYMENT_TEMPLATE_VERSION + '.');
    toast.success('Complete employment agreement saved and sent for employee review.'); load();
  };

  const signEmployee = async (c: Contract) => {
    if (!c.employment_agreement_snapshot || !c.employment_template_version) return toast.error('The complete employment agreement snapshot is missing. Return this contract to HR.');
    if (readContractId !== c.id || acknowledgedContractId !== c.id) return toast.error('The employee must read the complete contract and acknowledge it before signing.');
    if (!employeeName.trim() || !employeeSignature) return toast.error('Enter the employee name and capture their digital signature.');
    setBusyId(c.id);
    const { error } = await (supabase as any).from('hr_employee_contracts').update({
      status: 'employee_signed', employee_signed_name: employeeName.trim(), employee_signature_data: employeeSignature,
      employee_signed_at: new Date().toISOString(), employee_signing_method: 'in_person',
      employee_acknowledged_at: new Date().toISOString(),
      employee_acknowledgement_text: 'I confirm that I have read the complete employment contract, including its schedules, understand the terms and conditions, have had an opportunity to ask questions, and acknowledge my agreement to sign it.',
      employee_acknowledgement_version: 'CCS-EMPLOYMENT-ACKNOWLEDGEMENT-V1', updated_by: user?.id || null,
    }).eq('id', c.id).eq('status', 'sent');
    setBusyId(null); if (error) return toast.error(error.message);
    await addTimeline(c, 'Employee Signed Contract', employeeName.trim() + ' signed ' + c.contract_number + ' on the HR device.');
    setEmployeeSignature(''); setAcknowledgedContractId(null); setReadContractId(null); toast.success('Employee acknowledgement and digital signature recorded. Management countersignature is now required.'); load();
  };

  const countersign = async (c: Contract) => {
    if (!managementName.trim() || !managementSignature) return toast.error('Enter the management signatory name and capture the countersignature.');
    setBusyId(c.id);
    try {
      const signedAt = new Date().toISOString();
      const signedContract = { ...c, management_signed_name: managementName.trim(), management_signed_at: signedAt };
      if (!c.employment_agreement_snapshot || !c.employment_template_version) throw new Error('The saved employment agreement snapshot is missing. Recreate this draft before signing.');
      const pdf = buildPdf(signedContract, employee, c.employee_signature_data, managementSignature, c.employment_agreement_snapshot);
      const blob = pdf.output('blob');
      const path = employee.id + '/' + c.id + '/' + c.contract_number + '.pdf';
      const { error: uploadError } = await supabase.storage.from('hr-employee-contracts').upload(path, blob, { contentType: 'application/pdf', upsert: true });
      if (uploadError) throw uploadError;
      const { error } = await (supabase as any).from('hr_employee_contracts').update({
        status: 'executed', management_signed_name: managementName.trim(), management_signature_data: managementSignature,
        management_signed_by: user?.id || null, management_signed_at: signedAt, executed_file_path: path,
        executed_at: signedAt, updated_by: user?.id || null,
      }).eq('id', c.id).eq('status', 'employee_signed');
      if (error) throw error;
      await addTimeline(c, 'Employment Contract Executed', c.contract_number + ' was signed by the employee and countersigned by ' + managementName.trim() + '.');
      setManagementSignature(''); toast.success('Contract executed and the signed PDF stored securely.'); load();
    } catch (e: any) { toast.error(e.message || 'Could not complete the contract.'); }
    finally { setBusyId(null); }
  };

  const downloadDraft = (c: Contract) => {
    const agreement = c.employment_agreement_snapshot || renderEmploymentAgreement(c as any, employee as any, c.employment_template_data || {}).text;
    const pdf = buildPdf(c, employee, c.employee_signature_data, null, agreement);
    pdf.save(c.contract_number + '-draft.pdf');
  };
  const downloadExecuted = async (c: Contract) => {
    if (!c.executed_file_path) return;
    const { data, error } = await supabase.storage.from('hr-employee-contracts').download(c.executed_file_path);
    if (error || !data) return toast.error(error?.message || 'Could not download the executed contract.');
    const url = URL.createObjectURL(data); const a = document.createElement('a');
    a.href = url; a.download = c.contract_number + '-executed.pdf'; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
  };
  const templateField = (key: string, label: string) => (
    <div className="space-y-1"><Label>{label}</Label><Input value={form.template_data[key] || ''} onChange={(e) => setForm({ ...form, template_data: { ...form.template_data, [key]: e.target.value } })} /></div>
  );
  const field = (k: keyof Omit<ContractForm, 'template_data'>, label: string, type = 'text') => (
    <div className="space-y-1"><Label>{label}</Label><Input type={type} value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} /></div>
  );

  return <div className="space-y-4 mt-4">
    <Card><CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
      <div><h3 className="font-semibold">Employment contracts</h3><p className="text-xs text-muted-foreground">Prepare, review, sign and securely retain employee agreements.</p></div>
      <Button onClick={openNew}><Plus className="h-4 w-4 mr-1" />New Contract</Button>
    </CardContent></Card>

    {contracts.map((c) => <Card key={c.id}>
      <CardHeader className="pb-2"><div className="flex flex-wrap items-center justify-between gap-2">
        <div><CardTitle className="text-base">{c.contract_title}</CardTitle><p className="font-mono text-xs text-muted-foreground mt-1">{c.contract_number}</p></div>
        <Badge variant="outline" className={statusStyle(c.status)}>{c.status.replace(/_/g, ' ')}</Badge>
      </div></CardHeader>
      <CardContent className="space-y-3">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
          <div><p className="text-xs text-muted-foreground">Position</p><p>{c.job_title || '—'}</p></div>
          <div><p className="text-xs text-muted-foreground">Start date</p><p>{dateLabel(c.start_date)}</p></div>
          <div><p className="text-xs text-muted-foreground">Salary</p><p>{money(c.salary_amount)}</p></div>
          <div><p className="text-xs text-muted-foreground">Created</p><p>{dateLabel(c.created_at)}</p></div>
        </div>
        <div className="flex flex-wrap gap-2">
          {c.status !== 'executed' && c.status !== 'voided' && <Button size="sm" variant="outline" onClick={() => downloadDraft(c)}><FileText className="h-4 w-4 mr-1" />Download draft</Button>}
          {c.status === 'draft' && <>
            <Button size="sm" variant="outline" onClick={() => openEdit(c)}><Pencil className="h-4 w-4 mr-1" />Edit</Button>
            <Button size="sm" onClick={() => markSent(c)} disabled={busyId === c.id}><Send className="h-4 w-4 mr-1" />Mark as Sent</Button>
          </>}
          {c.status === 'executed' && <Button size="sm" onClick={() => downloadExecuted(c)}><Download className="h-4 w-4 mr-1" />Executed PDF</Button>}
        </div>
        {c.status === 'sent' && <div className="border rounded-lg p-3 space-y-3">
          <div><p className="font-semibold text-sm">Employee review & signature</p><p className="text-xs text-muted-foreground">Let the employee read the agreement above before signing. The signature is captured on this device.</p></div>
          <div className="rounded-lg border bg-muted/20 p-3 space-y-2">
            <p className="font-semibold text-sm">Read the complete employment agreement</p>
            <p className="text-xs text-muted-foreground">The employee must review the entire document below. Scroll to the very end to enable the acknowledgement.</p>
            <div className="max-h-72 overflow-y-auto rounded-md border bg-background p-3 text-sm whitespace-pre-wrap leading-relaxed" onScroll={(e) => { const el = e.currentTarget; if (el.scrollTop + el.clientHeight >= el.scrollHeight - 8) setReadContractId(c.id); }}>
              {c.employment_agreement_snapshot || 'The saved employment agreement is missing. Please return this contract to HR for correction.'}
            </div>
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-1 h-4 w-4" checked={acknowledgedContractId === c.id} disabled={readContractId !== c.id} onChange={(e) => setAcknowledgedContractId(e.target.checked ? c.id : null)} />
              <span>I confirm that I have read the complete employment contract, including Schedule A, understand its terms and conditions, and have had an opportunity to ask questions before signing.</span>
            </label>
            {readContractId !== c.id && <p className="text-xs text-muted-foreground">Scroll to the end of the contract above to enable this acknowledgement.</p>}
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div className="space-y-1"><Label>Employee's full name</Label><Input value={employeeName} onChange={(e) => setEmployeeName(e.target.value)} /></div>
            <div className="text-xs text-muted-foreground flex items-end pb-2">Employee: {employee.full_name} · {employee.employee_code}</div>
          </div>
          <SignaturePad title="Employee signature" onChange={setEmployeeSignature} />
          <Button onClick={() => signEmployee(c)} disabled={busyId === c.id || acknowledgedContractId !== c.id || readContractId !== c.id || !employeeSignature}><PenLine className="h-4 w-4 mr-1" />Acknowledge & Sign Contract</Button>
        </div>}
        {c.status === 'employee_signed' && <div className="border rounded-lg p-3 space-y-3">
          <div><p className="font-semibold text-sm">Management countersignature</p><p className="text-xs text-muted-foreground">Employee signature recorded for {c.employee_signed_name}. A different authorised manager should review and countersign to execute the agreement.</p></div>
          <div className="space-y-1"><Label>Management signatory full name</Label><Input value={managementName} onChange={(e) => setManagementName(e.target.value)} /></div>
          <SignaturePad title="Management signature" onChange={setManagementSignature} />
          <Button onClick={() => countersign(c)} disabled={busyId === c.id}><CheckCircle2 className="h-4 w-4 mr-1" />Countersign & Execute</Button>
        </div>}
        {c.status === 'executed' && <div className="rounded-md bg-success/10 border border-success/20 p-3 text-sm">
          <p className="font-medium">Executed</p><p className="text-xs text-muted-foreground mt-1">Employee: {c.employee_signed_name} · Management: {c.management_signed_name}</p>
          <p className="text-xs text-muted-foreground">Both signatures and the final PDF are retained in the private HR contracts store.</p>
        </div>}
      </CardContent>
    </Card>)}

    {contracts.length === 0 && <Card><CardContent className="p-8 text-center"><FileText className="h-8 w-8 mx-auto text-muted-foreground mb-2" /><p className="font-medium">No employment contracts yet</p><p className="text-sm text-muted-foreground mt-1">Create a draft agreement for this employee to begin the signing workflow.</p></CardContent></Card>}

    <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{editing ? 'Edit Contract Draft' : 'Create Employment Contract'}</DialogTitle></DialogHeader>
        <div className="grid sm:grid-cols-2 gap-3">
          {field('contract_title', 'Contract title *')}
          <div className="space-y-1"><Label>Contract type</Label><select className="w-full h-10 rounded-md border bg-background px-3 text-sm" value={form.contract_type} onChange={(e) => setForm({ ...form, contract_type: e.target.value })}>
            <option value="employment">Employment</option><option value="fixed_term">Fixed term</option><option value="casual">Casual</option><option value="internship">Internship</option><option value="probation">Probation</option><option value="consultancy">Consultancy</option>
          </select></div>
          {field('job_title', 'Job title / position *')}{field('department_name', 'Department')}
          {field('employment_type', 'Employment type')}{field('work_location', 'Work location')}
          {field('start_date', 'Start date *', 'date')}{field('end_date', 'End date', 'date')}
          {field('salary_amount', 'Salary (KES)', 'number')}
          <div className="space-y-1"><Label>Salary frequency</Label><select className="w-full h-10 rounded-md border bg-background px-3 text-sm" value={form.salary_frequency} onChange={(e) => setForm({ ...form, salary_frequency: e.target.value })}>
            <option value="monthly">Monthly</option><option value="weekly">Weekly</option><option value="daily">Daily</option><option value="hourly">Hourly</option><option value="annual">Annual</option><option value="one_off">One-off</option>
          </select></div>
          {field('working_hours', 'Working hours')}{field('probation_period', 'Probation period')}
          {field('annual_leave_days', 'Annual leave days', 'number')}{field('notice_period', 'Notice period')}
        </div>
        <div className="border-t pt-3 space-y-2">
          <p className="font-semibold text-sm">Additional particulars required by the employment agreement</p>
          <p className="text-xs text-muted-foreground">Complete these accurately. They will appear in the agreement exactly as entered. Enter 0.00 where no other allowance is paid.</p>
          <div className="grid sm:grid-cols-2 gap-3">
            {templateField('employer_pobox', 'Employer P.O. Box')}
            {templateField('employer_town', 'Employer town')}
            {templateField('employer_address', 'Employer physical address')}
            {templateField('employee_pobox', 'Employee P.O. Box')}
            {templateField('employee_town', 'Employee town')}
            {templateField('employee_age', 'Employee age (years)')}
            {templateField('employee_sex', 'Employee sex')}
            {templateField('employee_permanent_address', 'Employee permanent address')}
            {templateField('work_region', 'Work region / counties')}
            {templateField('rest_day', 'Weekly rest day')}
            {templateField('housing_allowance', 'Housing allowance (KES)')}
            {templateField('other_allowances', 'Other allowances (KES)')}
            {templateField('gross_salary', 'Gross monthly remuneration (KES)')}
            {templateField('payment_method', 'Payment method')}
            {templateField('payment_day', 'Payment day of month')}
            {templateField('continuous_employment_date', 'Continuous employment date (YYYY-MM-DD)')}
            {templateField('probation_months', 'Probation period (months)')}
            {templateField('principal_work_location', 'Principal work location')}
            {templateField('contract_duration', 'Contract duration')}
            {templateField('supervisor_title', 'Supervisor title')}
            {templateField('employer_signatory_name', 'Employer signatory full name')}
            {templateField('employer_signatory_title', 'Employer signatory title')}
          </div>
        </div>
        <div className="space-y-1"><Label>Duties & responsibilities</Label><Textarea rows={3} value={form.responsibilities} onChange={(e) => setForm({ ...form, responsibilities: e.target.value })} /></div>
        <div className="space-y-1"><Label>Terms and conditions *</Label><Textarea rows={7} value={form.terms_and_conditions} onChange={(e) => setForm({ ...form, terms_and_conditions: e.target.value })} placeholder="Enter the agreed employment terms, obligations, leave, confidentiality, termination and other conditions." /></div>
        <div className="space-y-1"><Label>Internal notes (not included in the agreement)</Label><Textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
        <p className="text-xs text-muted-foreground">Review all terms before sending. This tool records signatures and retains the executed PDF; it does not generate legal advice or automatically email the employee.</p>
        <DialogFooter><Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button><Button onClick={saveDraft} disabled={saving}>{saving ? 'Saving…' : 'Save Draft'}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  </div>;
}
