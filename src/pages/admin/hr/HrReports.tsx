import { useCallback, useEffect, useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Download, Users, UserCheck, CalendarDays, Wallet, FileText, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import HrSubNav from '@/components/hr/HrSubNav';
import { kes, MONTHS } from '@/lib/payroll';

type Employee = { id: string; employee_code: string; full_name: string; department_id: string | null; employment_status: string; employment_type: string | null; hire_date: string | null };
type Department = { id: string; name: string };
type Attendance = { id: string; employee_id: string; work_date: string; attendance_status: string; clock_in: string | null; clock_out: string | null };
type Leave = { id: string; request_number: string; employee_id: string; leave_type: string; start_date: string; end_date: string; days_requested: number; status: string; created_at: string };
type PayrollRun = { id: string; payroll_code: string; period_month: number; period_year: number; status: string; employee_count: number; total_gross: number; total_deductions: number; total_net: number; total_employer_cost: number };
type Contract = { id: string; contract_number: string; employee_id: string; status: string; contract_type: string; start_date: string; end_date: string | null; executed_at: string | null };
type ReportTab = 'workforce' | 'attendance' | 'leave' | 'payroll' | 'contracts';

const dateISO = (d: Date) => d.toISOString().slice(0, 10);
const startOfYear = () => String(new Date().getFullYear()) + '-01-01';
const dateText = (v?: string | null) => v ? new Date(v.slice(0, 10) + 'T00:00:00').toLocaleDateString('en-KE') : '—';
const label = (v: string) => v.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
const money = (v: unknown) => kes(Number(v || 0));
const csvCell = (v: unknown) => '"' + String(v ?? '').replace(/"/g, '""') + '"';
const downloadCsv = (filename: string, headers: string[], rows: unknown[][]) => {
  const csv = [headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' }));
  const a = document.createElement('a'); a.href = url; a.download = filename; a.click(); URL.revokeObjectURL(url);
};

export default function HrReports() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [attendance, setAttendance] = useState<Attendance[]>([]);
  const [leave, setLeave] = useState<Leave[]>([]);
  const [payroll, setPayroll] = useState<PayrollRun[]>([]);
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [from, setFrom] = useState(startOfYear());
  const [to, setTo] = useState(dateISO(new Date()));
  const [departmentId, setDepartmentId] = useState('all');
  const [tab, setTab] = useState<ReportTab>('workforce');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (from > to) { toast.error('Start date must be before end date.'); return; }
    setLoading(true);
    const [e, d, a, l, p, c] = await Promise.all([
      (supabase as any).from('employees').select('id,employee_code,full_name,department_id,employment_status,employment_type,hire_date').order('full_name'),
      (supabase as any).from('hr_departments').select('id,name').order('name'),
      (supabase as any).from('hr_attendance_records').select('id,employee_id,work_date,attendance_status,clock_in,clock_out').gte('work_date', from).lte('work_date', to).order('work_date', { ascending: false }),
      (supabase as any).from('hr_leave_requests').select('id,request_number,employee_id,leave_type,start_date,end_date,days_requested,status,created_at').gte('start_date', from).lte('start_date', to).order('start_date', { ascending: false }),
      (supabase as any).from('payroll_runs').select('id,payroll_code,period_month,period_year,status,employee_count,total_gross,total_deductions,total_net,total_employer_cost').gte('start_date', from).lte('end_date', to).order('period_year', { ascending: false }).order('period_month', { ascending: false }),
      (supabase as any).from('hr_employee_contracts').select('id,contract_number,employee_id,status,contract_type,start_date,end_date,executed_at').gte('start_date', from).lte('start_date', to).order('start_date', { ascending: false }),
    ]);
    const errors = [e.error, d.error, a.error, l.error, p.error, c.error].filter(Boolean);
    if (errors.length) toast.error(errors.map((x: any) => x.message).join(' · '));
    setEmployees(e.data || []); setDepartments(d.data || []); setAttendance(a.data || []);
    setLeave(l.data || []); setPayroll(p.data || []); setContracts(c.data || []);
    setLoading(false);
  }, [from, to]);
  useEffect(() => { load(); }, [load]);

  const scopedEmployees = useMemo(() => employees.filter((e) => departmentId === 'all' || e.department_id === departmentId), [employees, departmentId]);
  const scopedIds = useMemo(() => new Set(scopedEmployees.map((e) => e.id)), [scopedEmployees]);
  const scopedAttendance = useMemo(() => attendance.filter((a) => scopedIds.has(a.employee_id)), [attendance, scopedIds]);
  const scopedLeave = useMemo(() => leave.filter((l) => scopedIds.has(l.employee_id)), [leave, scopedIds]);
  const scopedContracts = useMemo(() => contracts.filter((c) => scopedIds.has(c.employee_id)), [contracts, scopedIds]);
  const employeeById = useMemo(() => Object.fromEntries(employees.map((e) => [e.id, e])), [employees]);
  const departmentById = useMemo(() => Object.fromEntries(departments.map((d) => [d.id, d.name])), [departments]);
  const active = scopedEmployees.filter((e) => e.employment_status === 'active').length;
  const statusCounts = useMemo(() => scopedEmployees.reduce((acc: Record<string, number>, e) => { acc[e.employment_status || 'unknown'] = (acc[e.employment_status || 'unknown'] || 0) + 1; return acc; }, {}), [scopedEmployees]);
  const attendanceCounts = useMemo(() => scopedAttendance.reduce((acc: Record<string, number>, a) => { acc[a.attendance_status] = (acc[a.attendance_status] || 0) + 1; return acc; }, {}), [scopedAttendance]);
  const leaveCounts = useMemo(() => scopedLeave.reduce((acc: Record<string, number>, l) => { acc[l.status] = (acc[l.status] || 0) + 1; return acc; }, {}), [scopedLeave]);
  const annualDaysApproved = scopedLeave.filter((l) => l.leave_type === 'annual' && l.status === 'approved').reduce((s, l) => s + Number(l.days_requested || 0), 0);
  const payrollTotals = payroll.reduce((acc, r) => ({ gross: acc.gross + Number(r.total_gross || 0), deductions: acc.deductions + Number(r.total_deductions || 0), net: acc.net + Number(r.total_net || 0), employer: acc.employer + Number(r.total_employer_cost || 0) }), { gross: 0, deductions: 0, net: 0, employer: 0 });
  const departmentCounts = departments.map((d) => ({ name: d.name, count: scopedEmployees.filter((e) => e.department_id === d.id).length })).filter((d) => d.count > 0).sort((a, b) => b.count - a.count);
  const employeeName = (id: string) => employeeById[id]?.full_name || 'Unknown employee';

  const exportCurrent = () => {
    const suffix = from + '_to_' + to;
    if (tab === 'workforce') downloadCsv('hr-workforce-' + suffix + '.csv', ['Employee code','Employee name','Department','Employment status','Employment type','Hire date'], scopedEmployees.map((e) => [e.employee_code,e.full_name,departmentById[e.department_id || ''] || '',e.employment_status,e.employment_type || '',e.hire_date || '']));
    if (tab === 'attendance') downloadCsv('hr-attendance-' + suffix + '.csv', ['Employee code','Employee name','Date','Status','Clock in','Clock out'], scopedAttendance.map((a) => [employeeById[a.employee_id]?.employee_code || '',employeeName(a.employee_id),a.work_date,a.attendance_status,a.clock_in || '',a.clock_out || '']));
    if (tab === 'leave') downloadCsv('hr-leave-' + suffix + '.csv', ['Request number','Employee code','Employee name','Type','Start date','End date','Days','Status'], scopedLeave.map((l) => [l.request_number,employeeById[l.employee_id]?.employee_code || '',employeeName(l.employee_id),l.leave_type,l.start_date,l.end_date,l.days_requested,l.status]));
    if (tab === 'payroll') downloadCsv('hr-payroll-' + suffix + '.csv', ['Payroll code','Period','Status','Employees','Gross','Deductions','Net','Employer cost'], payroll.map((r) => [r.payroll_code,MONTHS[r.period_month - 1] + ' ' + r.period_year,r.status,r.employee_count,r.total_gross,r.total_deductions,r.total_net,r.total_employer_cost]));
    if (tab === 'contracts') downloadCsv('hr-contracts-' + suffix + '.csv', ['Contract number','Employee code','Employee name','Contract type','Status','Start date','End date','Executed at'], scopedContracts.map((c) => [c.contract_number,employeeById[c.employee_id]?.employee_code || '',employeeName(c.employee_id),c.contract_type,c.status,c.start_date,c.end_date || '',c.executed_at || '']));
  };

  const Stat = ({ title, value, icon: Icon, detail }: { title: string; value: string | number; icon: any; detail?: string }) => (
    <Card><CardContent className="p-4"><div className="flex items-center justify-between text-muted-foreground"><span className="text-xs">{title}</span><Icon className="h-4 w-4 text-primary" /></div><p className="text-2xl font-bold mt-1 tabular-nums">{value}</p>{detail && <p className="text-xs text-muted-foreground mt-1">{detail}</p>}</CardContent></Card>
  );

  return <div className="space-y-4">
    <HrSubNav title="HR Reports" subtitle="Workforce, attendance, leave, payroll and contract reporting" actions={<Button variant="outline" onClick={load} disabled={loading}><RefreshCw className="h-4 w-4 mr-2" />Refresh</Button>} />
    <Card><CardContent className="p-4 flex flex-wrap items-end gap-3">
      <div className="space-y-1"><label className="text-xs font-medium">From</label><Input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} /></div>
      <div className="space-y-1"><label className="text-xs font-medium">To</label><Input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} /></div>
      <div className="space-y-1 min-w-48"><label className="text-xs font-medium">Department</label><Select value={departmentId} onValueChange={setDepartmentId}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All departments</SelectItem>{departments.map((d) => <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>)}</SelectContent></Select></div>
      <Button onClick={exportCurrent} disabled={loading}><Download className="h-4 w-4 mr-2" />Export CSV</Button>
    </CardContent></Card>
    <div className="flex gap-2 overflow-x-auto pb-1">
      {([{id:'workforce',name:'Workforce'},{id:'attendance',name:'Attendance'},{id:'leave',name:'Leave'},{id:'payroll',name:'Payroll'},{id:'contracts',name:'Contracts'}] as {id:ReportTab;name:string}[]).map((t) => <Button key={t.id} size="sm" variant={tab === t.id ? 'default' : 'outline'} onClick={() => setTab(t.id)}>{t.name}</Button>)}
    </div>
    {loading ? <Card><CardContent className="p-10 text-center text-sm text-muted-foreground">Loading HR reports…</CardContent></Card> : <>
      {tab === 'workforce' && <>
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-3"><Stat title="Employees in scope" value={scopedEmployees.length} icon={Users} /><Stat title="Active employees" value={active} icon={UserCheck} /><Stat title="On leave" value={statusCounts.on_leave || 0} icon={CalendarDays} /><Stat title="New hires in period" value={scopedEmployees.filter((e) => e.hire_date && e.hire_date >= from && e.hire_date <= to).length} icon={Users} /></div>
        <Card><CardHeader><CardTitle className="text-base">Department headcount</CardTitle></CardHeader><CardContent className="space-y-3">{departmentCounts.length ? departmentCounts.map((d) => <div key={d.name}><div className="flex justify-between text-sm"><span>{d.name}</span><b>{d.count}</b></div><div className="h-2 rounded-full bg-muted mt-1 overflow-hidden"><div className="h-full bg-primary rounded-full" style={{ width: (scopedEmployees.length ? d.count / scopedEmployees.length * 100 : 0) + '%' }} /></div></div>) : <p className="text-sm text-muted-foreground">No employees match this filter.</p>}</CardContent></Card>
        <Card><CardHeader><CardTitle className="text-base">Employment status</CardTitle></CardHeader><CardContent className="flex flex-wrap gap-2">{Object.entries(statusCounts).map(([s,n]) => <Badge key={s} variant="outline">{label(s)} · {n}</Badge>)}</CardContent></Card>
      </>}
      {tab === 'attendance' && <>
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-3"><Stat title="Attendance entries" value={scopedAttendance.length} icon={CalendarDays} /><Stat title="Present" value={attendanceCounts.present || 0} icon={UserCheck} /><Stat title="Late" value={attendanceCounts.late || 0} icon={CalendarDays} /><Stat title="Absent" value={attendanceCounts.absent || 0} icon={Users} /></div>
        <Card><CardHeader><CardTitle className="text-base">Attendance by employee</CardTitle></CardHeader><CardContent className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left text-xs text-muted-foreground border-b"><th className="p-2">Employee</th><th className="p-2">Present</th><th className="p-2">Late</th><th className="p-2">Absent</th><th className="p-2">Other</th></tr></thead><tbody className="divide-y">{scopedEmployees.map((e) => { const mine = scopedAttendance.filter((a) => a.employee_id === e.id); return <tr key={e.id}><td className="p-2">{e.full_name}<span className="block text-xs text-muted-foreground">{e.employee_code}</span></td><td className="p-2">{mine.filter((a) => a.attendance_status === 'present').length}</td><td className="p-2">{mine.filter((a) => a.attendance_status === 'late').length}</td><td className="p-2">{mine.filter((a) => a.attendance_status === 'absent').length}</td><td className="p-2">{mine.filter((a) => !['present','late','absent'].includes(a.attendance_status)).length}</td></tr>; })}</tbody></table></CardContent></Card>
      </>}
      {tab === 'leave' && <>
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-3"><Stat title="Requests" value={scopedLeave.length} icon={FileText} /><Stat title="Approved" value={leaveCounts.approved || 0} icon={UserCheck} /><Stat title="Pending" value={leaveCounts.pending || 0} icon={CalendarDays} /><Stat title="Annual days approved" value={annualDaysApproved.toFixed(1)} icon={CalendarDays} /></div>
        <Card><CardHeader><CardTitle className="text-base">Leave request register</CardTitle></CardHeader><CardContent className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left text-xs text-muted-foreground border-b"><th className="p-2">Reference</th><th className="p-2">Employee</th><th className="p-2">Leave type</th><th className="p-2">Dates</th><th className="p-2">Days</th><th className="p-2">Status</th></tr></thead><tbody className="divide-y">{scopedLeave.map((l) => <tr key={l.id}><td className="p-2 font-mono">{l.request_number}</td><td className="p-2">{employeeName(l.employee_id)}</td><td className="p-2">{label(l.leave_type)}</td><td className="p-2 whitespace-nowrap">{dateText(l.start_date)} – {dateText(l.end_date)}</td><td className="p-2">{Number(l.days_requested).toFixed(1)}</td><td className="p-2"><Badge variant="outline">{label(l.status)}</Badge></td></tr>)}</tbody></table>{!scopedLeave.length && <p className="text-sm text-center text-muted-foreground py-6">No leave requests in this period.</p>}</CardContent></Card>
      </>}
      {tab === 'payroll' && <>
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-3"><Stat title="Payroll runs" value={payroll.length} icon={Wallet} /><Stat title="Gross payroll" value={money(payrollTotals.gross)} icon={Wallet} /><Stat title="Total deductions" value={money(payrollTotals.deductions)} icon={Wallet} /><Stat title="Net payroll" value={money(payrollTotals.net)} icon={Wallet} detail="Totals for runs within selected dates" /></div>
        <Card><CardHeader><CardTitle className="text-base">Payroll register</CardTitle></CardHeader><CardContent className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left text-xs text-muted-foreground border-b"><th className="p-2">Payroll</th><th className="p-2">Period</th><th className="p-2">Employees</th><th className="p-2 text-right">Gross</th><th className="p-2 text-right">Deductions</th><th className="p-2 text-right">Net</th><th className="p-2">Status</th></tr></thead><tbody className="divide-y">{payroll.map((r) => <tr key={r.id}><td className="p-2 font-mono">{r.payroll_code}</td><td className="p-2">{MONTHS[r.period_month - 1]} {r.period_year}</td><td className="p-2">{r.employee_count}</td><td className="p-2 text-right">{money(r.total_gross)}</td><td className="p-2 text-right">{money(r.total_deductions)}</td><td className="p-2 text-right font-semibold">{money(r.total_net)}</td><td className="p-2"><Badge variant="outline">{label(r.status)}</Badge></td></tr>)}</tbody></table>{!payroll.length && <p className="text-sm text-center text-muted-foreground py-6">No payroll runs in this period.</p>}</CardContent></Card>
      </>}
      {tab === 'contracts' && <>
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-3"><Stat title="Contracts started" value={scopedContracts.length} icon={FileText} /><Stat title="Executed" value={scopedContracts.filter((c) => c.status === 'executed').length} icon={UserCheck} /><Stat title="Awaiting signatures" value={scopedContracts.filter((c) => ['sent','pending_signature'].includes(c.status)).length} icon={FileText} /><Stat title="Voided" value={scopedContracts.filter((c) => c.status === 'voided').length} icon={FileText} /></div>
        <Card><CardHeader><CardTitle className="text-base">Contract register</CardTitle></CardHeader><CardContent className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left text-xs text-muted-foreground border-b"><th className="p-2">Contract</th><th className="p-2">Employee</th><th className="p-2">Type</th><th className="p-2">Start</th><th className="p-2">End</th><th className="p-2">Status</th></tr></thead><tbody className="divide-y">{scopedContracts.map((c) => <tr key={c.id}><td className="p-2 font-mono">{c.contract_number}</td><td className="p-2">{employeeName(c.employee_id)}</td><td className="p-2">{label(c.contract_type)}</td><td className="p-2">{dateText(c.start_date)}</td><td className="p-2">{dateText(c.end_date)}</td><td className="p-2"><Badge variant="outline">{label(c.status)}</Badge></td></tr>)}</tbody></table>{!scopedContracts.length && <p className="text-sm text-center text-muted-foreground py-6">No contracts started in this period.</p>}</CardContent></Card>
      </>}
    </>}
  </div>;
}
