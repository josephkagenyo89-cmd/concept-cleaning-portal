import { useEffect, useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { CalendarCheck, Clock, Plus, Pencil, CheckCircle2, XCircle, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import type { Employee } from '@/lib/hr';

type Attendance = {
  id: string; employee_id: string; work_date: string; attendance_status: string;
  clock_in: string | null; clock_out: string | null; notes: string | null;
};
type LeaveRequest = {
  id: string; request_number: string; employee_id: string; leave_year: number; leave_type: string;
  start_date: string; end_date: string; days_requested: number; reason: string; status: string;
  approval_note: string | null; rejection_reason: string | null; created_at: string;
};
type LeaveBalance = {
  id: string; leave_year: number; annual_entitlement_days: number; carry_forward_days: number;
  adjustment_days: number; notes: string | null;
};
type AttendanceForm = { work_date: string; attendance_status: string; clock_in: string; clock_out: string; notes: string };
type LeaveForm = { leave_type: string; start_date: string; end_date: string; days_requested: string; reason: string };
const today = () => new Date().toISOString().slice(0, 10);
const dateLabel = (v: string) => new Date(v.slice(0, 10) + 'T00:00:00').toLocaleDateString('en-KE', { day: '2-digit', month: 'short', year: 'numeric' });
const timeLabel = (v?: string | null) => v ? v.slice(0, 5) : '—';
const leaveTypeLabel = (v: string) => ({ annual: 'Annual', sick: 'Sick', compassionate: 'Compassionate', maternity: 'Maternity', paternity: 'Paternity', unpaid: 'Unpaid', study: 'Study', other: 'Other' } as Record<string, string>)[v] || v;
const statusClass = (s: string) => s === 'approved' || s === 'present' || s === 'remote' ? 'bg-success/10 text-success border-success/30' : s === 'pending' || s === 'late' ? 'bg-warning/10 text-warning border-warning/30' : s === 'rejected' || s === 'absent' ? 'bg-destructive/10 text-destructive border-destructive/30' : 'bg-muted text-muted-foreground';

export default function HrAttendanceLeaveTab({ employee }: { employee: Employee }) {
  const { user } = useAuth();
  const year = new Date().getFullYear();
  const [attendance, setAttendance] = useState<Attendance[]>([]);
  const [requests, setRequests] = useState<LeaveRequest[]>([]);
  const [balance, setBalance] = useState<LeaveBalance | null>(null);
  const [attendanceOpen, setAttendanceOpen] = useState(false);
  const [editingAttendance, setEditingAttendance] = useState<Attendance | null>(null);
  const [attendanceForm, setAttendanceForm] = useState<AttendanceForm>({ work_date: today(), attendance_status: 'present', clock_in: '', clock_out: '', notes: '' });
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [leaveForm, setLeaveForm] = useState<LeaveForm>({ leave_type: 'annual', start_date: today(), end_date: today(), days_requested: '1', reason: '' });
  const [balanceOpen, setBalanceOpen] = useState(false);
  const [balanceForm, setBalanceForm] = useState({ annual_entitlement_days: '0', carry_forward_days: '0', adjustment_days: '0', notes: '' });
  const [rejecting, setRejecting] = useState<LeaveRequest | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [saving, setSaving] = useState(false);

  const load = async () => {
    const [a, l, b] = await Promise.all([
      (supabase as any).from('hr_attendance_records').select('*').eq('employee_id', employee.id).order('work_date', { ascending: false }).limit(45),
      (supabase as any).from('hr_leave_requests').select('*').eq('employee_id', employee.id).order('created_at', { ascending: false }).limit(50),
      (supabase as any).from('hr_leave_balances').select('*').eq('employee_id', employee.id).eq('leave_year', year).maybeSingle(),
    ]);
    if (a.error) toast.error(a.error.message);
    if (l.error) toast.error(l.error.message);
    if (b.error) toast.error(b.error.message);
    setAttendance(a.data || []); setRequests(l.data || []); setBalance(b.data || null);
    if (b.data) setBalanceForm({
      annual_entitlement_days: String(b.data.annual_entitlement_days ?? 0),
      carry_forward_days: String(b.data.carry_forward_days ?? 0),
      adjustment_days: String(b.data.adjustment_days ?? 0), notes: b.data.notes || '',
    });
    else setBalanceForm({ annual_entitlement_days: '0', carry_forward_days: '0', adjustment_days: '0', notes: '' });
  };
  useEffect(() => { load(); }, [employee.id, year]);

  const annualUsed = useMemo(() => requests
    .filter((r) => r.leave_type === 'annual' && r.status === 'approved' && r.leave_year === year)
    .reduce((sum, r) => sum + Number(r.days_requested), 0), [requests, year]);
  const annualAvailable = Number(balance?.annual_entitlement_days || 0) + Number(balance?.carry_forward_days || 0)
    + Number(balance?.adjustment_days || 0) - annualUsed;
  const attendanceStats = useMemo(() => ({
    present: attendance.filter((a) => a.attendance_status === 'present').length,
    late: attendance.filter((a) => a.attendance_status === 'late').length,
    absent: attendance.filter((a) => a.attendance_status === 'absent').length,
  }), [attendance]);

  const openAttendance = (record?: Attendance) => {
    setEditingAttendance(record || null);
    setAttendanceForm(record ? {
      work_date: record.work_date, attendance_status: record.attendance_status,
      clock_in: record.clock_in?.slice(0, 5) || '', clock_out: record.clock_out?.slice(0, 5) || '', notes: record.notes || '',
    } : { work_date: today(), attendance_status: 'present', clock_in: '', clock_out: '', notes: '' });
    setAttendanceOpen(true);
  };
  const saveAttendance = async () => {
    if (!attendanceForm.work_date) return toast.error('Select the attendance date.');
    setSaving(true);
    const payload: any = {
      attendance_status: attendanceForm.attendance_status,
      clock_in: attendanceForm.clock_in || null, clock_out: attendanceForm.clock_out || null,
      notes: attendanceForm.notes || null,
    };
    const result = editingAttendance
      ? await (supabase as any).from('hr_attendance_records').update(payload).eq('id', editingAttendance.id)
      : await (supabase as any).from('hr_attendance_records').insert({ ...payload, employee_id: employee.id, work_date: attendanceForm.work_date });
    setSaving(false);
    if (result.error) return toast.error(result.error.message);
    await supabase.from('employee_timeline').insert({
      employee_id: employee.id, event_type: 'attendance', event_title: editingAttendance ? 'Attendance Updated' : 'Attendance Recorded',
      description: dateLabel(attendanceForm.work_date) + ' · ' + attendanceForm.attendance_status.replace(/_/g, ' '),
      reference_type: 'attendance', reference_id: editingAttendance?.id || null, created_by: user?.id || null,
    });
    toast.success(editingAttendance ? 'Attendance updated' : 'Attendance recorded');
    setAttendanceOpen(false); load();
  };

  const openBalance = () => {
    if (balance) setBalanceForm({
      annual_entitlement_days: String(balance.annual_entitlement_days ?? 0),
      carry_forward_days: String(balance.carry_forward_days ?? 0),
      adjustment_days: String(balance.adjustment_days ?? 0), notes: balance.notes || '',
    });
    setBalanceOpen(true);
  };
  const saveBalance = async () => {
    setSaving(true);
    const payload = {
      employee_id: employee.id, leave_year: year,
      annual_entitlement_days: Number(balanceForm.annual_entitlement_days || 0),
      carry_forward_days: Number(balanceForm.carry_forward_days || 0),
      adjustment_days: Number(balanceForm.adjustment_days || 0), notes: balanceForm.notes || null,
      updated_by: user?.id || null,
    };
    const { error } = await (supabase as any).from('hr_leave_balances').upsert(payload, { onConflict: 'employee_id,leave_year' });
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success('Annual leave balance saved'); setBalanceOpen(false); load();
  };

  const saveLeaveRequest = async () => {
    if (!leaveForm.start_date || !leaveForm.end_date || !leaveForm.reason.trim() || !Number(leaveForm.days_requested)) {
      return toast.error('Complete the leave dates, number of days and reason.');
    }
    if (leaveForm.end_date < leaveForm.start_date) return toast.error('End date cannot be before start date.');
    if (leaveForm.start_date.slice(0, 4) !== leaveForm.end_date.slice(0, 4)) {
      return toast.error('Split leave that crosses calendar years into separate requests so each year balance stays accurate.');
    }
    setSaving(true);
    const { data, error } = await (supabase as any).from('hr_leave_requests').insert({
      employee_id: employee.id, leave_type: leaveForm.leave_type, start_date: leaveForm.start_date,
      end_date: leaveForm.end_date, days_requested: Number(leaveForm.days_requested), reason: leaveForm.reason.trim(),
    }).select('*').single();
    setSaving(false);
    if (error) return toast.error(error.message);
    await supabase.from('employee_timeline').insert({
      employee_id: employee.id, event_type: 'leave', event_title: 'Leave Request Created',
      description: data.request_number + ' · ' + leaveTypeLabel(data.leave_type) + ' · ' + dateLabel(data.start_date) + ' to ' + dateLabel(data.end_date),
      reference_type: 'hr_leave_request', reference_id: data.id, created_by: user?.id || null,
    });
    toast.success('Leave request ' + data.request_number + ' created'); setLeaveOpen(false);
    setLeaveForm({ leave_type: 'annual', start_date: today(), end_date: today(), days_requested: '1', reason: '' }); load();
  };

  const approveLeave = async (request: LeaveRequest) => {
    const { error } = await (supabase as any).from('hr_leave_requests').update({ status: 'approved' }).eq('id', request.id).eq('status', 'pending');
    if (error) return toast.error(error.message);
    await supabase.from('employee_timeline').insert({
      employee_id: employee.id, event_type: 'leave_approved', event_title: 'Leave Approved',
      description: request.request_number + ' · ' + leaveTypeLabel(request.leave_type), reference_type: 'hr_leave_request',
      reference_id: request.id, created_by: user?.id || null,
    });
    toast.success('Leave request approved'); load();
  };
  const rejectLeave = async () => {
    if (!rejecting || !rejectionReason.trim()) return toast.error('A rejection reason is required.');
    const { error } = await (supabase as any).from('hr_leave_requests').update({ status: 'rejected', rejection_reason: rejectionReason.trim() }).eq('id', rejecting.id).eq('status', 'pending');
    if (error) return toast.error(error.message);
    await supabase.from('employee_timeline').insert({
      employee_id: employee.id, event_type: 'leave_rejected', event_title: 'Leave Rejected',
      description: rejecting.request_number + ' · ' + rejectionReason.trim(), reference_type: 'hr_leave_request',
      reference_id: rejecting.id, created_by: user?.id || null,
    });
    toast.success('Leave request rejected'); setRejecting(null); setRejectionReason(''); load();
  };

  return <div className="space-y-4 mt-4">
    <div className="grid grid-cols-3 gap-2">
      <Card><CardContent className="p-3"><p className="text-xs text-muted-foreground">Present days</p><p className="text-xl font-semibold">{attendanceStats.present}</p></CardContent></Card>
      <Card><CardContent className="p-3"><p className="text-xs text-muted-foreground">Late days</p><p className="text-xl font-semibold">{attendanceStats.late}</p></CardContent></Card>
      <Card><CardContent className="p-3"><p className="text-xs text-muted-foreground">Absent days</p><p className="text-xl font-semibold">{attendanceStats.absent}</p></CardContent></Card>
    </div>

    <Card>
      <CardHeader className="pb-2"><div className="flex flex-wrap items-center justify-between gap-2">
        <div><CardTitle className="text-base flex items-center gap-2"><CalendarCheck className="h-4 w-4" />Attendance register</CardTitle><p className="text-xs text-muted-foreground">Daily attendance records · latest 45 entries</p></div>
        <Button size="sm" onClick={() => openAttendance()}><Plus className="h-4 w-4 mr-1" />Record Attendance</Button>
      </div></CardHeader>
      <CardContent className="p-0">
        {attendance.length === 0 ? <p className="p-6 text-center text-sm text-muted-foreground">No attendance recorded yet.</p> :
          <div className="divide-y">{attendance.map((a) => <div key={a.id} className="p-3 flex flex-wrap items-center gap-3 justify-between">
            <div className="min-w-0"><p className="text-sm font-medium">{dateLabel(a.work_date)}</p>
              <p className="text-xs text-muted-foreground"><Clock className="inline h-3 w-3 mr-1" />{timeLabel(a.clock_in)} – {timeLabel(a.clock_out)}{a.notes ? ' · ' + a.notes : ''}</p></div>
            <div className="flex items-center gap-2"><Badge variant="outline" className={statusClass(a.attendance_status)}>{a.attendance_status.replace(/_/g, ' ')}</Badge>
              <Button size="icon" variant="ghost" onClick={() => openAttendance(a)} aria-label="Edit attendance"><Pencil className="h-4 w-4" /></Button></div>
          </div>)}</div>}
      </CardContent>
    </Card>

    <Card>
      <CardHeader className="pb-2"><div className="flex flex-wrap items-center justify-between gap-2">
        <div><CardTitle className="text-base flex items-center gap-2"><Wallet className="h-4 w-4" />Annual leave balance · {year}</CardTitle><p className="text-xs text-muted-foreground">Used days are calculated from approved annual leave requests.</p></div>
        <Button size="sm" variant="outline" onClick={openBalance}>{balance ? 'Edit Balance' : 'Set Balance'}</Button>
      </div></CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
          <div><p className="text-xs text-muted-foreground">Entitlement</p><p className="font-semibold">{Number(balance?.annual_entitlement_days || 0).toFixed(2)} days</p></div>
          <div><p className="text-xs text-muted-foreground">Carry forward</p><p className="font-semibold">{Number(balance?.carry_forward_days || 0).toFixed(2)} days</p></div>
          <div><p className="text-xs text-muted-foreground">Used</p><p className="font-semibold">{annualUsed.toFixed(2)} days</p></div>
          <div><p className="text-xs text-muted-foreground">Available</p><p className="font-semibold">{annualAvailable.toFixed(2)} days</p></div>
        </div>
        {!balance && <p className="text-xs text-muted-foreground mt-3">Set this employee's annual entitlement before approving annual leave.</p>}
      </CardContent>
    </Card>

    <Card>
      <CardHeader className="pb-2"><div className="flex flex-wrap items-center justify-between gap-2">
        <div><CardTitle className="text-base">Leave requests</CardTitle><p className="text-xs text-muted-foreground">Create, review and approve employee leave.</p></div>
        <Button size="sm" onClick={() => setLeaveOpen(true)}><Plus className="h-4 w-4 mr-1" />New Leave Request</Button>
      </div></CardHeader>
      <CardContent className="p-0">
        {requests.length === 0 ? <p className="p-6 text-center text-sm text-muted-foreground">No leave requests recorded.</p> :
          <div className="divide-y">{requests.map((r) => <div key={r.id} className="p-4 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div><p className="text-sm font-semibold">{leaveTypeLabel(r.leave_type)} leave · {r.days_requested} days</p><p className="font-mono text-xs text-muted-foreground">{r.request_number}</p></div>
              <Badge variant="outline" className={statusClass(r.status)}>{r.status}</Badge>
            </div>
            <p className="text-sm">{dateLabel(r.start_date)} – {dateLabel(r.end_date)}</p>
            <p className="text-xs text-muted-foreground">{r.reason}</p>
            {r.rejection_reason && <p className="text-xs text-destructive">Rejection reason: {r.rejection_reason}</p>}
            {r.status === 'pending' && <div className="flex flex-wrap gap-2 pt-1">
              <Button size="sm" onClick={() => approveLeave(r)}><CheckCircle2 className="h-4 w-4 mr-1" />Approve</Button>
              <Button size="sm" variant="outline" onClick={() => { setRejecting(r); setRejectionReason(''); }}><XCircle className="h-4 w-4 mr-1" />Reject</Button>
            </div>}
          </div>)}</div>}
      </CardContent>
    </Card>

    <Dialog open={attendanceOpen} onOpenChange={setAttendanceOpen}>
      <DialogContent className="max-w-lg"><DialogHeader><DialogTitle>{editingAttendance ? 'Edit Attendance' : 'Record Attendance'}</DialogTitle></DialogHeader>
        <div className="grid sm:grid-cols-2 gap-3">
          <div className="space-y-1"><Label>Work date</Label><Input type="date" value={attendanceForm.work_date} disabled={!!editingAttendance} onChange={(e) => setAttendanceForm({ ...attendanceForm, work_date: e.target.value })} /></div>
          <div className="space-y-1"><Label>Status</Label><select className="w-full h-10 rounded-md border bg-background px-3 text-sm" value={attendanceForm.attendance_status} onChange={(e) => setAttendanceForm({ ...attendanceForm, attendance_status: e.target.value })}>
            <option value="present">Present</option><option value="late">Late</option><option value="half_day">Half day</option><option value="absent">Absent</option><option value="remote">Remote</option><option value="excused">Excused</option>
          </select></div>
          <div className="space-y-1"><Label>Clock in</Label><Input type="time" value={attendanceForm.clock_in} onChange={(e) => setAttendanceForm({ ...attendanceForm, clock_in: e.target.value })} /></div>
          <div className="space-y-1"><Label>Clock out</Label><Input type="time" value={attendanceForm.clock_out} onChange={(e) => setAttendanceForm({ ...attendanceForm, clock_out: e.target.value })} /></div>
        </div>
        <div className="space-y-1"><Label>Notes</Label><Textarea rows={2} value={attendanceForm.notes} onChange={(e) => setAttendanceForm({ ...attendanceForm, notes: e.target.value })} /></div>
        <DialogFooter><Button variant="outline" onClick={() => setAttendanceOpen(false)}>Cancel</Button><Button onClick={saveAttendance} disabled={saving}>{saving ? 'Saving…' : 'Save Attendance'}</Button></DialogFooter>
      </DialogContent>
    </Dialog>

    <Dialog open={leaveOpen} onOpenChange={setLeaveOpen}>
      <DialogContent className="max-w-lg"><DialogHeader><DialogTitle>Create Leave Request</DialogTitle></DialogHeader>
        <div className="space-y-1"><Label>Leave type</Label><select className="w-full h-10 rounded-md border bg-background px-3 text-sm" value={leaveForm.leave_type} onChange={(e) => setLeaveForm({ ...leaveForm, leave_type: e.target.value })}>
          <option value="annual">Annual</option><option value="sick">Sick</option><option value="compassionate">Compassionate</option><option value="maternity">Maternity</option><option value="paternity">Paternity</option><option value="unpaid">Unpaid</option><option value="study">Study</option><option value="other">Other</option>
        </select></div>
        <div className="grid sm:grid-cols-2 gap-3">
          <div className="space-y-1"><Label>Start date</Label><Input type="date" value={leaveForm.start_date} onChange={(e) => setLeaveForm({ ...leaveForm, start_date: e.target.value })} /></div>
          <div className="space-y-1"><Label>End date</Label><Input type="date" value={leaveForm.end_date} onChange={(e) => setLeaveForm({ ...leaveForm, end_date: e.target.value })} /></div>
          <div className="space-y-1"><Label>Days requested</Label><Input type="number" min="0.5" step="0.5" value={leaveForm.days_requested} onChange={(e) => setLeaveForm({ ...leaveForm, days_requested: e.target.value })} /></div>
        </div>
        <div className="space-y-1"><Label>Reason</Label><Textarea rows={3} value={leaveForm.reason} onChange={(e) => setLeaveForm({ ...leaveForm, reason: e.target.value })} /></div>
        <p className="text-xs text-muted-foreground">Requests crossing calendar years must be split into separate entries. Annual leave approval is checked against the configured balance.</p>
        <DialogFooter><Button variant="outline" onClick={() => setLeaveOpen(false)}>Cancel</Button><Button onClick={saveLeaveRequest} disabled={saving}>{saving ? 'Saving…' : 'Submit Request'}</Button></DialogFooter>
      </DialogContent>
    </Dialog>

    <Dialog open={balanceOpen} onOpenChange={setBalanceOpen}>
      <DialogContent className="max-w-lg"><DialogHeader><DialogTitle>Annual Leave Balance · {year}</DialogTitle></DialogHeader>
        <div className="grid sm:grid-cols-2 gap-3">
          <div className="space-y-1"><Label>Annual entitlement (days)</Label><Input type="number" min="0" step="0.5" value={balanceForm.annual_entitlement_days} onChange={(e) => setBalanceForm({ ...balanceForm, annual_entitlement_days: e.target.value })} /></div>
          <div className="space-y-1"><Label>Carry forward (days)</Label><Input type="number" min="0" step="0.5" value={balanceForm.carry_forward_days} onChange={(e) => setBalanceForm({ ...balanceForm, carry_forward_days: e.target.value })} /></div>
          <div className="space-y-1"><Label>Adjustment (+/- days)</Label><Input type="number" step="0.5" value={balanceForm.adjustment_days} onChange={(e) => setBalanceForm({ ...balanceForm, adjustment_days: e.target.value })} /></div>
        </div>
        <div className="space-y-1"><Label>Notes</Label><Textarea rows={2} value={balanceForm.notes} onChange={(e) => setBalanceForm({ ...balanceForm, notes: e.target.value })} /></div>
        <DialogFooter><Button variant="outline" onClick={() => setBalanceOpen(false)}>Cancel</Button><Button onClick={saveBalance} disabled={saving}>{saving ? 'Saving…' : 'Save Balance'}</Button></DialogFooter>
      </DialogContent>
    </Dialog>

    <Dialog open={!!rejecting} onOpenChange={(open) => { if (!open) { setRejecting(null); setRejectionReason(''); } }}>
      <DialogContent className="max-w-lg"><DialogHeader><DialogTitle>Reject Leave Request</DialogTitle></DialogHeader>
        <p className="text-sm text-muted-foreground">{rejecting?.request_number} · {leaveTypeLabel(rejecting?.leave_type || '')}</p>
        <div className="space-y-1"><Label>Reason for rejection *</Label><Textarea rows={3} value={rejectionReason} onChange={(e) => setRejectionReason(e.target.value)} /></div>
        <DialogFooter><Button variant="outline" onClick={() => setRejecting(null)}>Cancel</Button><Button variant="destructive" onClick={rejectLeave}>Confirm Rejection</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  </div>;
}
