import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Building2, ClipboardCheck, FilePlus2, Plus, Search, Save, MapPin, CalendarDays, UserRound, RefreshCw, Archive } from 'lucide-react';
import { toast } from 'sonner';

type Row = Record<string, any>;
type AssessmentData = {
  building_type: string;
  area_sqm: string;
  floors: string;
  washrooms: string;
  workstations: string;
  staff_count: string;
  operating_hours: string;
  preferred_cleaning_frequency: string;
  current_condition: string;
  existing_arrangement: string;
  areas: string;
  special_requirements: string;
  access_notes: string;
  waste_requirements: string;
  consumables: string;
  equipment_notes: string;
  photo_permission: string;
  assessor_notes: string;
};
type FormState = {
  client_id: string;
  company_legal_name: string;
  company_registration_number: string;
  contact_person: string;
  contact_email: string;
  contact_phone: string;
  industry: string;
  site_address: string;
  assessment_date: string;
  status: 'draft' | 'scheduled' | 'completed' | 'archived';
  assessment_data: AssessmentData;
};

const today = new Date().toISOString().slice(0, 10);
const blankData: AssessmentData = {
  building_type: '', area_sqm: '', floors: '', washrooms: '', workstations: '',
  staff_count: '', operating_hours: '', preferred_cleaning_frequency: '',
  current_condition: '', existing_arrangement: '', areas: '', special_requirements: '',
  access_notes: '', waste_requirements: '', consumables: '', equipment_notes: '',
  photo_permission: 'not_requested', assessor_notes: '',
};
const blankForm: FormState = {
  client_id: '', company_legal_name: '', company_registration_number: '',
  contact_person: '', contact_email: '', contact_phone: '', industry: '',
  site_address: '', assessment_date: today, status: 'draft',
  assessment_data: { ...blankData },
};
const db = (table: string) => (supabase as any).from(table);
const statusLabel: Record<string, string> = {
  draft: 'Draft', scheduled: 'Scheduled', completed: 'Completed', archived: 'Archived',
};

export default function CommercialSiteAssessments() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [rows, setRows] = useState<Row[]>([]);
  const [clients, setClients] = useState<Row[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('active');
  const [form, setForm] = useState<FormState>(blankForm);
  const [editingId, setEditingId] = useState('');
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const [assessmentResult, clientResult] = await Promise.all([
      db('commercial_site_assessments').select('*').order('created_at', { ascending: false }).limit(500),
      db('clients').select('id,full_name,phone,email,location,client_code').order('full_name').limit(1000),
    ]);
    if (assessmentResult.error) toast.error('Could not load site assessments: ' + assessmentResult.error.message);
    if (clientResult.error) toast.error('Could not load CRM clients: ' + clientResult.error.message);
    setRows(assessmentResult.data || []);
    setClients(clientResult.data || []);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const filtered = useMemo(() => rows.filter((row) => {
    const matchesStatus = statusFilter === 'all' || (statusFilter === 'active' ? row.status !== 'archived' : row.status === statusFilter);
    const q = search.trim().toLowerCase();
    const matchesSearch = !q || [row.assessment_number, row.company_legal_name, row.contact_person, row.contact_phone, row.site_address]
      .some((value) => String(value || '').toLowerCase().includes(q));
    return matchesStatus && matchesSearch;
  }), [rows, search, statusFilter]);

  const patch = (key: keyof FormState, value: any) => setForm((current) => ({ ...current, [key]: value }));
  const patchData = (key: keyof AssessmentData, value: string) => setForm((current) => ({
    ...current, assessment_data: { ...current.assessment_data, [key]: value },
  }));

  const startNew = () => {
    setEditingId('');
    setForm({ ...blankForm, assessment_data: { ...blankData } });
    setOpen(true);
  };

  const edit = (row: Row) => {
    setEditingId(row.id);
    setForm({
      client_id: row.client_id || '',
      company_legal_name: row.company_legal_name || '',
      company_registration_number: row.company_registration_number || '',
      contact_person: row.contact_person || '',
      contact_email: row.contact_email || '',
      contact_phone: row.contact_phone || '',
      industry: row.industry || '',
      site_address: row.site_address || '',
      assessment_date: row.assessment_date || today,
      status: row.status || 'draft',
      assessment_data: { ...blankData, ...(row.assessment_data || {}) },
    });
    setOpen(true);
  };

  const selectClient = (id: string) => {
    const client = clients.find((item) => item.id === id);
    setForm((current) => ({
      ...current, client_id: id,
      company_legal_name: client?.full_name || current.company_legal_name,
      contact_email: client?.email || current.contact_email,
      contact_phone: client?.phone || current.contact_phone,
      site_address: client?.location || current.site_address,
    }));
  };

  const save = async () => {
    if (!user?.id) return toast.error('Your session has expired. Sign in again.');
    if (!form.company_legal_name.trim()) return toast.error('Enter the company or organisation name.');
    if (!form.site_address.trim()) return toast.error('Enter the site address.');
    if (!form.contact_person.trim() || (!form.contact_phone.trim() && !form.contact_email.trim())) {
      return toast.error('Enter a contact person and at least one contact method.');
    }
    setBusy(true);
    const payload = {
      client_id: form.client_id || null,
      company_legal_name: form.company_legal_name.trim(),
      company_registration_number: form.company_registration_number || null,
      contact_person: form.contact_person || null,
      contact_email: form.contact_email || null,
      contact_phone: form.contact_phone || null,
      industry: form.industry || null,
      site_address: form.site_address.trim(),
      assessment_date: form.assessment_date || today,
      status: form.status,
      assessment_data: form.assessment_data,
    };
    const result = editingId
      ? await db('commercial_site_assessments').update(payload).eq('id', editingId).select('*').single()
      : await db('commercial_site_assessments').insert({ ...payload, created_by: user.id }).select('*').single();
    setBusy(false);
    if (result.error) return toast.error('Site assessment could not be saved: ' + result.error.message);
    toast.success('Site assessment saved.');
    setOpen(false);
    await load();
  };

  const setStatus = async (row: Row, status: FormState['status']) => {
    const { error } = await db('commercial_site_assessments').update({ status }).eq('id', row.id);
    if (error) return toast.error('Assessment status could not be updated: ' + error.message);
    toast.success('Assessment status updated.');
    await load();
  };

  const createProposal = (row: Row) => {
    if (row.status === 'archived') return toast.error('Restore this assessment before preparing a proposal.');
    navigate('/admin/proposals?assessment=' + encodeURIComponent(row.id));
  };

  const moneyArea = (value: string) => value ? value + ' m²' : 'Area not recorded';
  const fieldClass = 'h-8 text-xs rounded border-input bg-background';
  const sectionTitle = 'flex items-center gap-2 border-b pb-2 text-xs font-bold uppercase text-primary';

  return (
    <>
    {!open && <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Commercial Site Assessments</h1>
          <p className="text-sm text-muted-foreground">Record office and facility requirements before preparing a commercial cleaning proposal.</p>
        </div>
        <Button onClick={startNew}><Plus className="mr-2 h-4 w-4" />New Site Assessment</Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Total assessments</p><p className="text-2xl font-bold">{rows.length}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Awaiting completion</p><p className="text-2xl font-bold">{rows.filter((row) => ['draft', 'scheduled'].includes(row.status)).length}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Completed</p><p className="text-2xl font-bold">{rows.filter((row) => row.status === 'completed').length}</p></CardContent></Card>
      </div>

      <div className="flex flex-wrap gap-2">
        <div className="relative min-w-[220px] flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-9" placeholder="Search company, contact, phone or assessment number" value={search} onChange={(event) => setSearch(event.target.value)} />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="active">Active assessments</SelectItem>
            <SelectItem value="draft">Draft</SelectItem>
            <SelectItem value="scheduled">Scheduled</SelectItem>
            <SelectItem value="completed">Completed</SelectItem>
            <SelectItem value="archived">Archived</SelectItem>
            <SelectItem value="all">All statuses</SelectItem>
          </SelectContent>
        </Select>
        <Button variant="outline" size="icon" onClick={load} aria-label="Refresh assessments"><RefreshCw className="h-4 w-4" /></Button>
      </div>

      {loading ? <Card><CardContent className="p-8 text-center text-muted-foreground">Loading assessments…</CardContent></Card>
        : filtered.length === 0 ? <Card><CardContent className="p-8 text-center text-muted-foreground">No site assessments found. Create one when arranging an office or facility visit.</CardContent></Card>
        : <div className="space-y-3">
          {filtered.map((row) => (
            <Card key={row.id}>
              <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2"><h2 className="font-semibold">{row.company_legal_name}</h2><Badge variant={row.status === 'completed' ? 'default' : 'secondary'}>{statusLabel[row.status] || row.status}</Badge></div>
                  <p className="text-xs text-muted-foreground">{row.assessment_number} · {row.industry || 'Industry not specified'}</p>
                  <p className="flex items-center gap-1 text-xs text-muted-foreground"><UserRound className="h-3.5 w-3.5" />{row.contact_person || 'Contact not set'} · {row.contact_phone || row.contact_email || 'No contact details'}</p>
                  <p className="flex items-center gap-1 text-xs text-muted-foreground"><MapPin className="h-3.5 w-3.5" />{row.site_address}</p>
                  <p className="flex items-center gap-1 text-xs text-muted-foreground"><CalendarDays className="h-3.5 w-3.5" />{row.assessment_date} · {moneyArea(row.assessment_data?.area_sqm)}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => edit(row)}>Open / Edit</Button>
                  {row.status !== 'archived' && <Button size="sm" onClick={() => createProposal(row)}><FilePlus2 className="mr-1 h-4 w-4" />Prepare Proposal</Button>}
                  {row.status === 'archived'
                    ? <Button size="sm" variant="outline" onClick={() => setStatus(row, 'draft')}><RefreshCw className="mr-1 h-4 w-4" />Restore</Button>
                    : <Button size="sm" variant="ghost" onClick={() => setStatus(row, 'archived')}><Archive className="mr-1 h-4 w-4" />Archive</Button>}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>}

    </div>}
    {open && <div className="-m-4 md:-m-6 min-h-screen bg-muted/45 p-2 sm:p-3">
      <div className="mx-auto max-w-[1600px] overflow-hidden rounded-md border bg-card shadow-sm">
        <header className="border-b bg-card px-3 py-3 lg:px-5">
          <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            <div className="min-w-0">
              <h1 className="text-xl font-bold text-foreground">{editingId ? 'Edit Site Assessment' : 'New Site Assessment'}</h1>
              <nav className="mt-1 flex items-center gap-1.5 text-[11px] text-muted-foreground" aria-label="Breadcrumb">
                <button type="button" className="hover:text-primary" onClick={() => setOpen(false)}>Commercial Site Assessments</button><span>/</span><span className="font-medium text-primary">{editingId ? 'Edit Assessment' : 'New Assessment'}</span>
              </nav>
            </div>
            <div className="flex gap-1.5">
              <Button variant="outline" size="sm" onClick={() => setOpen(false)}>Cancel</Button>
              <Button size="sm" onClick={save} disabled={busy}><Save className="mr-1 h-3.5 w-3.5" />{busy ? 'Saving…' : 'Save Assessment'}</Button>
            </div>
          </div>
        </header>
        <section className="flex flex-col gap-3 border-b bg-muted/25 px-3 py-3 sm:flex-row sm:items-center sm:justify-between lg:px-5">
          <div className="grid grid-cols-2 gap-x-8 gap-y-2 text-xs sm:flex sm:items-center sm:gap-8">
            <div><p className="text-[10px] font-semibold uppercase text-muted-foreground">Assessment No.</p><p className="font-mono text-base font-bold text-primary">{editingId ? rows.find((row) => row.id === editingId)?.assessment_number : 'Generated on save'}</p></div>
            <div><p className="text-[10px] font-semibold uppercase text-muted-foreground">Assessment Date</p><p className="font-semibold">{form.assessment_date}</p></div>
            <div><p className="text-[10px] font-semibold uppercase text-muted-foreground">Status</p><Badge variant="secondary" className="mt-0.5 text-[10px]">{statusLabel[form.status]}</Badge></div>
            <div><p className="text-[10px] font-semibold uppercase text-muted-foreground">Created By</p><p className="font-semibold">{user?.email || 'Administrator'}</p></div>
          </div>
          <div className="flex items-center gap-2 text-[10px] text-muted-foreground"><Building2 className="h-8 w-8 text-primary" /><span>Commercial premises inspection record</span></div>
        </section>
        <div className="space-y-5 p-4 sm:p-5">
            <section className="space-y-3">
              <h3 className={sectionTitle}><UserRound className="h-4 w-4" />Company & Contact Information</h3>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <div className="sm:col-span-2 lg:col-span-1"><Label className="text-[10px]">Existing CRM client (optional)</Label><Select value={form.client_id || 'none'} onValueChange={(value) => selectClient(value === 'none' ? '' : value)}><SelectTrigger className={fieldClass}><SelectValue placeholder="Prospect / not yet a client" /></SelectTrigger><SelectContent><SelectItem value="none">Prospect / not yet a client</SelectItem>{clients.map((client) => <SelectItem key={client.id} value={client.id}>{client.full_name} · {client.client_code || client.phone}</SelectItem>)}</SelectContent></Select></div>
                <div><Label className="text-[10px]">Company / organisation name *</Label><Input className={fieldClass} value={form.company_legal_name} onChange={(event) => patch('company_legal_name', event.target.value)} /></div>
                <div><Label className="text-[10px]">Registration number</Label><Input className={fieldClass} value={form.company_registration_number} onChange={(event) => patch('company_registration_number', event.target.value)} /></div>
                <div><Label className="text-[10px]">Contact person *</Label><Input className={fieldClass} value={form.contact_person} onChange={(event) => patch('contact_person', event.target.value)} /></div>
                <div><Label className="text-[10px]">Contact phone</Label><Input className={fieldClass} value={form.contact_phone} onChange={(event) => patch('contact_phone', event.target.value)} /></div>
                <div><Label className="text-[10px]">Contact email</Label><Input className={fieldClass} type="email" value={form.contact_email} onChange={(event) => patch('contact_email', event.target.value)} /></div>
                <div><Label className="text-[10px]">Industry / business type</Label><Input className={fieldClass} placeholder="e.g. Professional services, healthcare, education" value={form.industry} onChange={(event) => patch('industry', event.target.value)} /></div>
                <div className="sm:col-span-2"><Label className="text-[10px]">Site address *</Label><Input className={fieldClass} placeholder="Building, street, area, town" value={form.site_address} onChange={(event) => patch('site_address', event.target.value)} /></div>
              </div>
            </section>

            <section className="space-y-3 border-t pt-4">
              <h3 className={sectionTitle}><MapPin className="h-4 w-4" />Premises Profile</h3>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <div><Label className="text-[10px]">Assessment date</Label><Input className={fieldClass} type="date" value={form.assessment_date} onChange={(event) => patch('assessment_date', event.target.value)} /></div>
                <div><Label className="text-[10px]">Building type</Label><Select value={form.assessment_data.building_type || 'unspecified'} onValueChange={(value) => patchData('building_type', value === 'unspecified' ? '' : value)}><SelectTrigger className={fieldClass}><SelectValue placeholder="Select building type" /></SelectTrigger><SelectContent><SelectItem value="unspecified">Not specified</SelectItem><SelectItem value="office">Office</SelectItem><SelectItem value="commercial_building">Commercial building</SelectItem><SelectItem value="retail">Retail / showroom</SelectItem><SelectItem value="industrial">Industrial / warehouse</SelectItem><SelectItem value="healthcare">Healthcare</SelectItem><SelectItem value="education">Education</SelectItem><SelectItem value="mixed_use">Mixed use</SelectItem><SelectItem value="other">Other</SelectItem></SelectContent></Select></div>
                <div><Label className="text-[10px]">Approx. floor area (m²)</Label><Input className={fieldClass} type="number" min="0" value={form.assessment_data.area_sqm} onChange={(event) => patchData('area_sqm', event.target.value)} /></div>
                <div><Label className="text-[10px]">Number of floors</Label><Input className={fieldClass} type="number" min="0" value={form.assessment_data.floors} onChange={(event) => patchData('floors', event.target.value)} /></div>
                <div><Label className="text-[10px]">Washrooms</Label><Input className={fieldClass} type="number" min="0" value={form.assessment_data.washrooms} onChange={(event) => patchData('washrooms', event.target.value)} /></div>
                <div><Label className="text-[10px]">Workstations</Label><Input className={fieldClass} type="number" min="0" value={form.assessment_data.workstations} onChange={(event) => patchData('workstations', event.target.value)} /></div>
                <div><Label className="text-[10px]">Estimated staff / daily users</Label><Input className={fieldClass} type="number" min="0" value={form.assessment_data.staff_count} onChange={(event) => patchData('staff_count', event.target.value)} /></div>
                <div><Label className="text-[10px]">Operating hours</Label><Input className={fieldClass} placeholder="e.g. Mon–Fri, 8am–6pm" value={form.assessment_data.operating_hours} onChange={(event) => patchData('operating_hours', event.target.value)} /></div>
                <div><Label className="text-[10px]">Preferred cleaning frequency</Label><Select value={form.assessment_data.preferred_cleaning_frequency || 'unspecified'} onValueChange={(value) => patchData('preferred_cleaning_frequency', value === 'unspecified' ? '' : value)}><SelectTrigger className={fieldClass}><SelectValue placeholder="Select frequency" /></SelectTrigger><SelectContent><SelectItem value="unspecified">To be agreed</SelectItem><SelectItem value="daily">Daily</SelectItem><SelectItem value="weekdays">Weekdays</SelectItem><SelectItem value="weekly">Weekly</SelectItem><SelectItem value="multiple_weekly">Multiple times per week</SelectItem><SelectItem value="custom">Custom schedule</SelectItem></SelectContent></Select></div>
              </div>
            </section>

            <section className="space-y-3 border-t pt-4">
              <h3 className={sectionTitle}><ClipboardCheck className="h-4 w-4" />Cleaning Requirements & Site Conditions</h3>
              <div className="grid gap-3 sm:grid-cols-2">
                {([
                  ['current_condition', 'Current cleanliness / condition'],
                  ['existing_arrangement', 'Existing cleaning arrangement'],
                  ['areas', 'Areas to be cleaned (offices, floors, washrooms, kitchen, glass, etc.)'],
                  ['special_requirements', 'Special requirements / sensitive areas'],
                  ['access_notes', 'Access, security, parking and induction requirements'],
                  ['waste_requirements', 'Waste handling and disposal requirements'],
                  ['consumables', 'Consumables supplied by client or contractor'],
                  ['equipment_notes', 'Equipment and materials required / available'],
                  ['assessor_notes', 'Assessor observations and recommendations'],
                ] as [keyof AssessmentData, string][]).map(([key, label]) => (
                  <div key={key}><Label className="text-[10px]">{label}</Label><Textarea className="text-xs" rows={key === 'areas' || key === 'special_requirements' ? 3 : 2} value={form.assessment_data[key]} onChange={(event) => patchData(key, event.target.value)} /></div>
                ))}
                <div><Label className="text-[10px]">Site photography permission</Label><Select value={form.assessment_data.photo_permission} onValueChange={(value) => patchData('photo_permission', value)}><SelectTrigger className={fieldClass}><SelectValue /></SelectTrigger><SelectContent><SelectItem value="not_requested">Not requested</SelectItem><SelectItem value="granted">Permission granted</SelectItem><SelectItem value="declined">Permission declined</SelectItem></SelectContent></Select><p className="mt-1 text-xs text-muted-foreground">Record permission before taking or storing site photographs. Photo uploads are not enabled in this module.</p></div>
              </div>
            </section>

            <section className="grid gap-3 border-t pt-4 sm:grid-cols-2">
              <div><Label className="text-[10px]">Assessment workflow status</Label><Select value={form.status} onValueChange={(value) => patch('status', value as FormState['status'])}><SelectTrigger className={fieldClass}><SelectValue /></SelectTrigger><SelectContent><SelectItem value="draft">Draft</SelectItem><SelectItem value="scheduled">Scheduled</SelectItem><SelectItem value="completed">Completed</SelectItem><SelectItem value="archived">Archived</SelectItem></SelectContent></Select></div>
              <div className="rounded-md border bg-muted/30 p-3 text-xs text-muted-foreground">Saving an assessment does not create a booking, convert a prospect into a client, or activate a contract. Use <strong>Prepare Proposal</strong> after saving to carry the recorded information into a business proposal.</div>
            </section>

            <div className="flex flex-wrap justify-end gap-2 border-t pt-4">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="button" disabled={busy} onClick={save}><Save className="mr-2 h-4 w-4" />{busy ? 'Saving…' : 'Save Site Assessment'}</Button>
            </div>
          </div>
        </div>
      </div>}
    </>
  );
}
