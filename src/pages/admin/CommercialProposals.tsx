import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import jsPDF from 'jspdf';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { loadAllSettings, type AllSettings } from '@/lib/settings';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Building2, CheckCircle2, Download, FilePlus2, Mail, MessageCircle, Plus, RefreshCw, Save, Trash2, XCircle } from 'lucide-react';
import { toast } from 'sonner';

type Row = Record<string, any>;
type LineItem = { description: string; quantity: string; unit_price: string };
type ProposalForm = {
  proposal_type: 'standard' | 'custom';
  client_id: string;
  company_legal_name: string;
  company_registration_number: string;
  contact_person: string;
  contact_email: string;
  contact_phone: string;
  industry: string;
  site_address: string;
  assessment: {
    assessment_id?: string;
    assessment_date: string;
    area_sqm: string;
    floors: string;
    washrooms: string;
    workstations: string;
    operating_hours: string;
    current_condition: string;
    special_areas: string;
    access_notes: string;
  };
  proposal_data: {
    executive_summary: string;
    requirements_summary: string;
    scope: string;
    methodology: string;
    schedule: string;
    staffing: string;
    equipment: string;
    safety: string;
    quality: string;
    reporting: string;
    contract_duration: string;
    billing_frequency: string;
    payment_terms_days: string;
    start_date: string;
    pricing_model: string;
    line_items: LineItem[];
    exclusions: string;
    terms: string;
    closing_note: string;
  };
  validity_days: string;
  discount_amount: string;
};

const today = new Date().toISOString().slice(0, 10);
const emptyForm: ProposalForm = {
  proposal_type: 'custom', client_id: '', company_legal_name: '', company_registration_number: '',
  contact_person: '', contact_email: '', contact_phone: '', industry: '', site_address: '',
  assessment: {
    assessment_date: today, area_sqm: '', floors: '', washrooms: '', workstations: '',
    operating_hours: '', current_condition: '', special_areas: '', access_notes: '',
  },
  proposal_data: {
    executive_summary: 'Concept Cleaning Services proposes a structured commercial cleaning programme designed around the client’s premises, operating hours and hygiene requirements. Our approach combines trained personnel, documented cleaning routines, supervision and measurable quality checks.',
    requirements_summary: '', scope: '', methodology: '', schedule: '', staffing: '', equipment: '',
    safety: 'Our team will follow site safety instructions, use appropriate PPE, label and handle cleaning chemicals responsibly, and maintain safe work areas. Site-specific risk controls will be agreed during mobilisation.',
    quality: 'Cleaning tasks will be verified using documented checklists. The supervisor will conduct routine inspections, record any corrective actions and follow up until issues are closed.',
    reporting: 'The client will receive a designated service contact, escalation channel and periodic service performance updates. Reporting frequency and format will be agreed before commencement.',
    contract_duration: '12 months', billing_frequency: 'monthly', payment_terms_days: '14',
    start_date: '', pricing_model: 'fixed_monthly',
    line_items: [{ description: 'Routine commercial cleaning service', quantity: '1', unit_price: '' }],
    exclusions: '', terms: 'This proposal is valid for the stated validity period. The final service agreement will define the approved scope, service levels, access arrangements, payment obligations, variations, termination and renewal conditions. Any work outside the agreed scope will require written approval and separate pricing.',
    closing_note: 'We would welcome the opportunity to support your workplace with a reliable, accountable cleaning programme.',
  },
  validity_days: '30', discount_amount: '0',
};
const db = (table: string) => (supabase as any).from(table);
const money = (value: number) => 'KES ' + Number(value || 0).toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const num = (value: string) => value.trim() === '' ? 0 : Number(value);
const totalOf = (items: LineItem[]) => items.reduce((sum, item) => sum + num(item.quantity) * num(item.unit_price), 0);

function drawProposalPdf(record: Row, settings: AllSettings) {
  const doc = new jsPDF();
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 17;
  const contentW = pageW - margin * 2;
  const data = record.proposal_data || {};
  const assessment = record.assessment || {};
  const brand = [42, 48, 62] as [number, number, number];
  const accent = [102, 91, 180] as [number, number, number];
  const muted = [102, 108, 120] as [number, number, number];
  let y = 18;

  const addPage = () => { doc.addPage(); y = 19; };
  const ensure = (height: number) => { if (y + height > pageH - 22) addPage(); };
  const text = (value: string, size = 9, color: [number, number, number] = brand, bold = false) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    doc.setTextColor(...color);
    const lines = doc.splitTextToSize(String(value || '—'), contentW);
    ensure(lines.length * (size * 0.48) + 3);
    doc.text(lines, margin, y);
    y += lines.length * (size * 0.48) + 3;
  };
  const section = (heading: string, body: string) => {
    ensure(17);
    doc.setFillColor(245, 245, 250);
    doc.roundedRect(margin, y - 4, contentW, 9, 1.5, 1.5, 'F');
    doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(...accent);
    doc.text(heading.toUpperCase(), margin + 3, y + 2);
    y += 11;
    if (body) text(body, 9, brand);
    y += 2;
  };
  const header = () => {
    doc.setFillColor(...brand); doc.rect(0, 0, pageW, 42, 'F');
    doc.setFillColor(...accent); doc.rect(0, 42, pageW, 2, 'F');
    const logo = settings.general.logo_url;
    if (logo && logo.startsWith('data:image')) {
      try { doc.addImage(logo, logo.startsWith('data:image/png') ? 'PNG' : 'JPEG', margin, 9, 19, 19); } catch { /* optional logo */ }
    }
    const left = logo && logo.startsWith('data:image') ? margin + 25 : margin;
    doc.setFont('helvetica', 'bold'); doc.setFontSize(15); doc.setTextColor(255, 255, 255);
    doc.text((settings.general.company_name || 'Concept Cleaning Services').toUpperCase(), left, 17);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8);
    doc.text('COMMERCIAL CLEANING & FACILITY HYGIENE', left, 24);
    doc.setFontSize(7); doc.setTextColor(225, 226, 235);
    const contact = [settings.general.phone, settings.general.email, settings.general.website].filter(Boolean).join('  |  ');
    if (contact) doc.text(contact, left, 32, { maxWidth: pageW - left - margin });
    doc.setFont('helvetica', 'bold'); doc.setFontSize(18); doc.setTextColor(...brand);
    doc.text('BUSINESS PROPOSAL', margin, 57);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(...muted);
    doc.text(record.proposal_number + '  ·  VERSION ' + record.version, margin, 64);
    doc.text('DATE: ' + new Date(record.created_at || Date.now()).toLocaleDateString('en-KE'), pageW - margin, 64, { align: 'right' });
    y = 75;
  };
  const footer = () => {
    const pages = doc.getNumberOfPages();
    for (let i = 1; i <= pages; i++) {
      doc.setPage(i);
      doc.setDrawColor(224, 226, 232); doc.line(margin, pageH - 15, pageW - margin, pageH - 15);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(7); doc.setTextColor(...muted);
      doc.text('CONFIDENTIAL BUSINESS PROPOSAL  ·  ' + (settings.general.company_name || 'Concept Cleaning Services'), margin, pageH - 10);
      doc.text('Page ' + i + ' of ' + pages, pageW - margin, pageH - 10, { align: 'right' });
    }
  };

  header();
  text('PREPARED FOR', 7, accent, true);
  text(record.company_legal_name, 13, brand, true);
  const recipient = [record.contact_person, record.contact_email, record.contact_phone, record.site_address].filter(Boolean).join('  ·  ');
  if (recipient) text(recipient, 8, muted);
  y += 3;
  section('1. Executive summary', data.executive_summary);
  section('2. Site assessment & understanding', [
    record.industry ? 'Industry: ' + record.industry : '',
    assessment.assessment_date ? 'Assessment date: ' + assessment.assessment_date : '',
    assessment.area_sqm ? 'Approximate area: ' + assessment.area_sqm + ' m²' : '',
    assessment.floors ? 'Floors: ' + assessment.floors : '',
    assessment.washrooms ? 'Washrooms: ' + assessment.washrooms : '',
    assessment.workstations ? 'Workstations: ' + assessment.workstations : '',
    assessment.operating_hours ? 'Operating hours: ' + assessment.operating_hours : '',
    assessment.current_condition ? 'Current condition: ' + assessment.current_condition : '',
    assessment.special_areas ? 'Special areas: ' + assessment.special_areas : '',
    assessment.access_notes ? 'Access notes: ' + assessment.access_notes : '',
    data.requirements_summary,
  ].filter(Boolean).join('\n'));
  section('3. Scope of services', data.scope);
  section('4. Proposed cleaning methodology', data.methodology);
  section('5. Service schedule & frequency', data.schedule);
  section('6. Staffing & supervision plan', data.staffing);
  section('7. Equipment, materials & consumables', data.equipment);
  section('8. Health, safety & environmental controls', data.safety);
  section('9. Quality assurance', data.quality);
  section('10. Reporting & communication', data.reporting);

  ensure(24);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.setTextColor(...accent);
  doc.text('11. FINANCIAL PROPOSAL', margin, y); y += 8;
  const rows = (data.line_items || []).map((item: LineItem) => [
    item.description || 'Service',
    String(item.quantity || 1),
    money(num(item.unit_price)),
    money(num(item.quantity) * num(item.unit_price)),
  ]);
  const cols = [margin, margin + 92, margin + 112, margin + 145];
  doc.setFillColor(...brand); doc.rect(margin, y - 4, contentW, 9, 'F');
  doc.setFont('helvetica', 'bold'); doc.setFontSize(7); doc.setTextColor(255, 255, 255);
  ['DESCRIPTION', 'QTY', 'UNIT RATE', 'TOTAL'].forEach((label, i) => doc.text(label, cols[i] + (i === 0 ? 2 : 0), y + 2));
  y += 10;
  rows.forEach((row: string[]) => {
    ensure(9);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(...brand);
    const desc = doc.splitTextToSize(row[0], 88);
    doc.text(desc, cols[0] + 2, y);
    doc.text(row[1], cols[1], y);
    doc.text(row[2], cols[2], y);
    doc.text(row[3], cols[3], y);
    y += Math.max(7, desc.length * 4);
  });
  y += 3;
  const subtotal = Number(record.subtotal || 0);
  const discount = Number(record.discount_amount || 0);
  const total = Number(record.total_amount || 0);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(...brand);
  doc.text('Subtotal', pageW - margin - 55, y); doc.text(money(subtotal), pageW - margin, y, { align: 'right' }); y += 6;
  if (discount > 0) { doc.text('Discount', pageW - margin - 55, y); doc.text('- ' + money(discount), pageW - margin, y, { align: 'right' }); y += 6; }
  doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.setTextColor(...accent);
  doc.text('TOTAL (VAT NOT CHARGED)', pageW - margin - 82, y); doc.text(money(total), pageW - margin, y, { align: 'right' }); y += 11;

  section('12. Contract & payment framework', [
    'Proposed duration: ' + (data.contract_duration || 'To be agreed'),
    'Billing frequency: ' + (data.billing_frequency || 'To be agreed'),
    'Payment terms: ' + (data.payment_terms_days || '—') + ' days',
    'Proposed commencement: ' + (data.start_date || 'To be agreed'),
    'Pricing basis: ' + String(data.pricing_model || 'fixed_monthly').replaceAll('_', ' '),
  ].join('\n'));
  section('13. Exclusions & assumptions', data.exclusions);
  section('14. Terms & conditions', data.terms);
  section('15. Next steps & acceptance', (data.closing_note || '') + '\n\nFor acceptance, please sign below or confirm acceptance in writing. A separate service contract will be prepared for approval before service commencement.');
  ensure(34);
  doc.setDrawColor(210, 213, 222); doc.rect(margin, y, contentW / 2 - 4, 25);
  doc.rect(margin + contentW / 2 + 4, y, contentW / 2 - 4, 25);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(7); doc.setTextColor(...muted);
  doc.text('CLIENT AUTHORISED SIGNATORY', margin + 3, y + 5);
  doc.text('FOR CONCEPT CLEANING SERVICES', margin + contentW / 2 + 7, y + 5);
  doc.setFont('helvetica', 'normal'); doc.text('Name: __________________________', margin + 3, y + 13);
  doc.text('Name: __________________________', margin + contentW / 2 + 7, y + 13);
  doc.text('Date: ___________________________', margin + 3, y + 20);
  doc.text('Date: ___________________________', margin + contentW / 2 + 7, y + 20);
  footer();
  return doc;
}

export default function CommercialProposals() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const assessmentId = searchParams.get('assessment');
  const [rows, setRows] = useState<Row[]>([]);
  const [clients, setClients] = useState<Row[]>([]);
  const [settings, setSettings] = useState<AllSettings | null>(null);
  const [selectedId, setSelectedId] = useState('');
  const [form, setForm] = useState<ProposalForm>(emptyForm);
  const [editingId, setEditingId] = useState('');
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [rejectionReason, setRejectionReason] = useState('');

  const selected = rows.find((row) => row.id === selectedId) || null;
  const subtotal = useMemo(() => totalOf(form.proposal_data.line_items), [form.proposal_data.line_items]);
  const discount = Math.max(0, num(form.discount_amount));
  const total = Math.max(0, subtotal - discount);

  const load = useCallback(async () => {
    setLoading(true);
    const [proposalResult, clientResult] = await Promise.all([
      db('commercial_proposals').select('*').order('created_at', { ascending: false }).limit(300),
      db('clients').select('id,full_name,phone,email,location,client_code').order('full_name').limit(1000),
    ]);
    if (proposalResult.error) toast.error('Could not load proposals: ' + proposalResult.error.message);
    if (clientResult.error) toast.error('Could not load CRM clients: ' + clientResult.error.message);
    const next = proposalResult.data || [];
    setRows(next); setClients(clientResult.data || []);
    setSelectedId((current) => current && next.some((item: Row) => item.id === current) ? current : next[0]?.id || '');
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
    loadAllSettings(true).then(setSettings).catch(() => setSettings(null));
  }, [load]);

  useEffect(() => {
    if (!assessmentId) return;
    let active = true;
    db('commercial_site_assessments').select('*').eq('id', assessmentId).maybeSingle().then(({ data, error }: Row) => {
      if (!active) return;
      if (error || !data) return toast.error('The selected site assessment could not be loaded.');
      const details = data.assessment_data || {};
      const requirementLines = [
        details.building_type ? 'Building type: ' + details.building_type.replaceAll('_', ' ') : '',
        details.staff_count ? 'Estimated staff / daily users: ' + details.staff_count : '',
        details.preferred_cleaning_frequency ? 'Preferred cleaning frequency: ' + details.preferred_cleaning_frequency.replaceAll('_', ' ') : '',
        details.existing_arrangement ? 'Existing cleaning arrangement: ' + details.existing_arrangement : '',
        details.areas ? 'Areas to be cleaned: ' + details.areas : '',
        details.waste_requirements ? 'Waste handling: ' + details.waste_requirements : '',
        details.consumables ? 'Consumables: ' + details.consumables : '',
        details.equipment_notes ? 'Equipment / materials: ' + details.equipment_notes : '',
        details.assessor_notes ? 'Assessor observations: ' + details.assessor_notes : '',
      ].filter(Boolean).join('\\n');
      setEditingId('');
      setForm({
        ...emptyForm,
        client_id: data.client_id || '',
        company_legal_name: data.company_legal_name || '',
        company_registration_number: data.company_registration_number || '',
        contact_person: data.contact_person || '',
        contact_email: data.contact_email || '',
        contact_phone: data.contact_phone || '',
        industry: data.industry || '',
        site_address: data.site_address || '',
        assessment: {
          ...emptyForm.assessment,
          assessment_id: data.id,
          assessment_date: data.assessment_date || today,
          area_sqm: details.area_sqm || '', floors: details.floors || '',
          washrooms: details.washrooms || '', workstations: details.workstations || '',
          operating_hours: details.operating_hours || '',
          current_condition: details.current_condition || '',
          special_areas: details.special_requirements || '',
          access_notes: [details.access_notes, details.photo_permission ? 'Photo permission: ' + details.photo_permission : ''].filter(Boolean).join('\\n'),
        },
        proposal_data: {
          ...emptyForm.proposal_data,
          requirements_summary: requirementLines,
          scope: details.areas ? 'Cleaning scope to include: ' + details.areas : emptyForm.proposal_data.scope,
          schedule: details.preferred_cleaning_frequency ? 'Preferred frequency: ' + details.preferred_cleaning_frequency.replaceAll('_', ' ') : emptyForm.proposal_data.schedule,
        },
      });
      setOpen(true);
      toast.success('Site assessment loaded into the proposal draft. Review the details and complete the proposal.');
    });
    return () => { active = false; };
  }, [assessmentId]);

  const patchData = (key: string, value: any) => setForm((current) => ({ ...current, proposal_data: { ...current.proposal_data, [key]: value } }));
  const patchAssessment = (key: string, value: string) => setForm((current) => ({ ...current, assessment: { ...current.assessment, [key]: value } }));

  const startNew = () => {
    setEditingId(''); setForm({ ...emptyForm, assessment: { ...emptyForm.assessment }, proposal_data: { ...emptyForm.proposal_data, line_items: [...emptyForm.proposal_data.line_items] } });
    setOpen(true);
  };

  const edit = (record: Row) => {
    if (record.status !== 'draft') return toast.error('Sent proposals are locked. Create a new version to make revisions.');
    setEditingId(record.id);
    setForm({
      proposal_type: record.proposal_type || 'custom', client_id: record.client_id || '',
      company_legal_name: record.company_legal_name || '', company_registration_number: record.company_registration_number || '',
      contact_person: record.contact_person || '', contact_email: record.contact_email || '', contact_phone: record.contact_phone || '',
      industry: record.industry || '', site_address: record.site_address || '',
      assessment: { ...emptyForm.assessment, ...(record.assessment || {}) },
      proposal_data: { ...emptyForm.proposal_data, ...(record.proposal_data || {}), line_items: record.proposal_data?.line_items || emptyForm.proposal_data.line_items },
      validity_days: String(record.validity_days || 30), discount_amount: String(record.discount_amount || 0),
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
    if (!form.company_legal_name.trim()) return toast.error('Enter the company legal name.');
    if (!form.proposal_data.scope.trim()) return toast.error('Define the proposed scope of services.');
    if (!form.proposal_data.line_items.length || form.proposal_data.line_items.some((item) => !item.description.trim() || !Number.isFinite(num(item.quantity)) || num(item.quantity) <= 0 || num(item.unit_price) < 0 || !Number.isFinite(num(item.unit_price)))) {
      return toast.error('Complete each pricing line with a description, positive quantity and valid unit rate.');
    }
    if (!Number.isFinite(discount) || discount > subtotal) return toast.error('The discount cannot exceed the proposal subtotal.');
    setBusy(true);
    const validUntil = new Date(Date.now() + Math.max(1, Number(form.validity_days || 30)) * 86400000).toISOString().slice(0, 10);
    const payload = {
      proposal_type: form.proposal_type, client_id: form.client_id || null,
      company_legal_name: form.company_legal_name.trim(),
      company_registration_number: form.company_registration_number || null,
      contact_person: form.contact_person || null, contact_email: form.contact_email || null,
      contact_phone: form.contact_phone || null, industry: form.industry || null,
      site_address: form.site_address || null, assessment: form.assessment,
      proposal_data: form.proposal_data, currency: 'KES', subtotal, discount_amount: discount,
      total_amount: total, validity_days: Number(form.validity_days || 30), valid_until: validUntil,
    };
    const result = editingId
      ? await db('commercial_proposals').update(payload).eq('id', editingId).select('*').single()
      : await db('commercial_proposals').insert({ ...payload, created_by: user.id }).select('*').single();
    setBusy(false);
    if (result.error) return toast.error('Proposal could not be saved: ' + result.error.message);
    toast.success('Business proposal saved as a draft.');
    setOpen(false); setSelectedId(result.data.id); await load();
  };

  const createVersion = async (record: Row) => {
    if (!user?.id) return;
    const { data: siblings, error: siblingsError } = await db('commercial_proposals').select('version').eq('proposal_number', record.proposal_number).order('version', { ascending: false }).limit(1);
    if (siblingsError) return toast.error(siblingsError.message);
    const version = Number(siblings?.[0]?.version || record.version || 1) + 1;
    const { data, error } = await db('commercial_proposals').insert({
      proposal_number: record.proposal_number, version, proposal_type: record.proposal_type,
      parent_proposal_id: record.id, client_id: record.client_id,
      company_legal_name: record.company_legal_name, company_registration_number: record.company_registration_number,
      contact_person: record.contact_person, contact_email: record.contact_email, contact_phone: record.contact_phone,
      industry: record.industry, site_address: record.site_address, assessment: record.assessment,
      proposal_data: record.proposal_data, currency: 'KES', subtotal: record.subtotal,
      discount_amount: record.discount_amount, total_amount: record.total_amount,
      validity_days: record.validity_days, valid_until: record.valid_until, created_by: user.id,
    }).select('*').single();
    if (error) return toast.error(error.message);
    toast.success('New proposal version created. The previous version is preserved.');
    await load(); setSelectedId(data.id); edit(data);
  };

  const setStatus = async (record: Row, status: string) => {
    if (status === 'rejected' && !rejectionReason.trim()) return toast.error('Enter a rejection reason before rejecting this proposal.');
    const update: Row = { status };
    if (status === 'sent') update.sent_at = new Date().toISOString();
    if (status === 'accepted') update.accepted_at = new Date().toISOString();
    if (status === 'rejected') { update.rejected_at = new Date().toISOString(); update.rejection_reason = rejectionReason || null; }
    const { error } = await db('commercial_proposals').update(update).eq('id', record.id);
    if (error) return toast.error(error.message);
    toast.success('Proposal status updated to ' + status + '.');
    setRejectionReason(''); await load();
  };

  const download = (record: Row) => {
    if (!settings) return toast.error('Company document settings are still loading. Try again in a moment.');
    drawProposalPdf(record, settings).save(record.proposal_number + '-V' + record.version + '.pdf');
  };

  const shareWhatsApp = async (record: Row) => {
    if (!settings) return toast.error('Company document settings are still loading.');
    download(record);
    const phone = String(record.contact_phone || '').replace(/\s+/g, '').replace(/^0/, '254').replace(/^\+/, '');
    if (!phone) return toast.error('Add the client contact phone before sharing.');
    const message = encodeURIComponent('Hello ' + (record.contact_person || record.company_legal_name) + ', please find the business proposal ' + record.proposal_number + ' (version ' + record.version + ') from Concept Cleaning Services. The proposal PDF has been downloaded; please attach it to this WhatsApp message before sending. We look forward to discussing your requirements.');
    const { error } = await db('commercial_proposals').update({ status: 'sent', sent_at: new Date().toISOString() }).eq('id', record.id);
    if (error) return toast.error('PDF downloaded, but proposal status could not be updated: ' + error.message);
    window.open('https://wa.me/' + phone + '?text=' + message, '_blank');
    await load();
  };

  const shareEmail = async (record: Row) => {
    if (!record.contact_email) return toast.error('Add the client contact email first.');
    if (!settings) return toast.error('Company document settings are still loading.');
    download(record);
    const subject = encodeURIComponent('Commercial Cleaning Proposal ' + record.proposal_number + ' - Concept Cleaning Services');
    const body = encodeURIComponent('Dear ' + (record.contact_person || record.company_legal_name) + ',\n\nPlease find our commercial cleaning proposal attached. The PDF has been downloaded; kindly attach it to this email before sending.\n\nWe would be pleased to discuss the proposal and answer any questions.\n\nKind regards,\n' + (settings.general.company_name || 'Concept Cleaning Services') + '\n' + settings.general.phone);
    const { error } = await db('commercial_proposals').update({ status: 'sent', sent_at: new Date().toISOString() }).eq('id', record.id);
    if (error) return toast.error('PDF downloaded, but proposal status could not be updated: ' + error.message);
    window.location.href = 'mailto:' + record.contact_email + '?subject=' + subject + '&body=' + body;
    await load();
  };

  const convertToContract = async (record: Row) => {
    if (!user?.id) return;
    if (record.status !== 'accepted') return toast.error('Only an accepted proposal can be converted.');
    if (!record.client_id) return toast.error('Link this prospect to a CRM client before creating a contract. No client record will be created automatically.');
    const data = record.proposal_data || {};
    const pricingModel = data.pricing_model || 'fixed_monthly';
    const lines = data.line_items || [];
    const rateTotal = Number(record.total_amount || 0);
    const pricing: Row = {
      fixed_monthly_fee: 0, per_visit_rate: 0, per_sqm_rate: 0,
      hybrid_fixed_fee: 0, hybrid_visit_rate: 0, hybrid_per_sqm_rate: 0,
    };
    if (pricingModel === 'fixed_monthly') pricing.fixed_monthly_fee = rateTotal;
    else if (pricingModel === 'per_visit') pricing.per_visit_rate = rateTotal;
    else if (pricingModel === 'per_sqm') pricing.per_sqm_rate = rateTotal;
    else pricing.hybrid_fixed_fee = rateTotal;
    const { data: contract, error } = await db('service_contracts').insert({
      client_id: record.client_id, company_legal_name: record.company_legal_name,
      company_registration_number: record.company_registration_number,
      billing_contact_name: record.contact_person, billing_email: record.contact_email,
      billing_phone: record.contact_phone, billing_address: record.site_address,
      scope_of_work: data.scope || data.requirements_summary || 'Commercial cleaning services as detailed in accepted proposal ' + record.proposal_number,
      pricing_model: pricingModel, ...pricing,
      billing_frequency: data.billing_frequency || 'monthly',
      payment_terms_days: Number(data.payment_terms_days || 14),
      start_date: data.start_date || today, end_date: null, renewal_notice_days: 30,
      created_by: user.id,
    }).select('id,contract_number').single();
    if (error) return toast.error('Contract could not be created: ' + error.message);
    const { error: linkError } = await db('commercial_proposals').update({ status: 'converted', contract_id: contract.id }).eq('id', record.id);
    if (linkError) return toast.error('Contract ' + contract.contract_number + ' was created, but proposal linkage failed: ' + linkError.message);
    toast.success('Contract ' + contract.contract_number + ' created as a draft and sent through the existing approval process.');
    await load();
  };

  const badge = (status: string) => <Badge variant={status === 'accepted' || status === 'converted' ? 'default' : status === 'rejected' || status === 'expired' ? 'destructive' : 'secondary'}>{String(status || 'draft').replaceAll('_', ' ')}</Badge>;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs text-muted-foreground">Commercial & specialist sales</p>
          <h1 className="text-2xl font-bold tracking-tight">Business Proposals</h1>
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">Create tailored corporate cleaning proposals from site assessments, price the service and track each prospect through acceptance.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={load}><RefreshCw className="mr-2 h-4 w-4" />Refresh</Button>
          <Button onClick={startNew}><FilePlus2 className="mr-2 h-4 w-4" />New proposal</Button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">All proposals</p><p className="text-2xl font-semibold">{rows.length}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Awaiting response</p><p className="text-2xl font-semibold">{rows.filter((item) => item.status === 'sent').length}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Accepted</p><p className="text-2xl font-semibold">{rows.filter((item) => item.status === 'accepted' || item.status === 'converted').length}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Accepted proposal value</p><p className="text-lg font-semibold">{money(rows.filter((item) => ['accepted', 'converted'].includes(item.status)).reduce((sum, item) => sum + Number(item.total_amount || 0), 0))}</p></CardContent></Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(270px,0.85fr)_minmax(0,2fr)]">
        <Card><CardHeader><CardTitle className="text-base">Proposal register</CardTitle></CardHeader><CardContent className="space-y-2">
          {loading ? <p className="text-sm text-muted-foreground">Loading proposals…</p> : rows.length === 0 ? <p className="text-sm text-muted-foreground">No proposals yet. Create your first corporate proposal.</p> : rows.map((record) => (
            <button key={record.id} type="button" onClick={() => setSelectedId(record.id)} className={'w-full rounded-lg border p-3 text-left transition-colors ' + (selectedId === record.id ? 'border-primary bg-primary/5' : 'hover:bg-muted/50')}>
              <div className="flex items-start justify-between gap-2"><span className="font-semibold">{record.company_legal_name}</span>{badge(record.status)}</div>
              <p className="mt-1 text-xs text-muted-foreground">{record.proposal_number} · v{record.version}</p>
              <p className="mt-1 text-sm font-medium">{money(record.total_amount)}</p>
              <p className="text-xs text-muted-foreground">{record.created_at ? new Date(record.created_at).toLocaleDateString('en-KE') : ''}</p>
            </button>
          ))}
        </CardContent></Card>

        <div className="min-w-0 space-y-4">
          {!selected ? <Card><CardContent className="p-8 text-center text-sm text-muted-foreground">Select a proposal to view its details and actions.</CardContent></Card> : <>
            <Card>
              <CardHeader><div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"><div><CardTitle>{selected.company_legal_name}</CardTitle><p className="mt-1 text-xs text-muted-foreground">{selected.proposal_number} · Version {selected.version} · Valid until {selected.valid_until || 'not set'}</p></div>{badge(selected.status)}</div></CardHeader>
              <CardContent className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <div><p className="text-xs text-muted-foreground">Proposal total</p><p className="text-xl font-semibold">{money(selected.total_amount)}</p></div>
                <div><p className="text-xs text-muted-foreground">Site</p><p className="text-sm font-medium">{selected.site_address || 'Not recorded'}</p></div>
                <div><p className="text-xs text-muted-foreground">Contact</p><p className="text-sm font-medium">{selected.contact_person || selected.contact_phone || 'Not recorded'}</p></div>
                <div><p className="text-xs text-muted-foreground">Type</p><p className="text-sm font-medium capitalize">{selected.proposal_type}</p></div>
              </CardContent>
              <CardContent className="flex flex-wrap gap-2 pt-0">
                <Button size="sm" variant="outline" onClick={() => download(selected)}><Download className="mr-1 h-4 w-4" />Download PDF</Button>
                <Button size="sm" variant="outline" onClick={() => shareWhatsApp(selected)}><MessageCircle className="mr-1 h-4 w-4" />WhatsApp</Button>
                <Button size="sm" variant="outline" onClick={() => shareEmail(selected)}><Mail className="mr-1 h-4 w-4" />Email</Button>
                {selected.status === 'draft' && <Button size="sm" variant="outline" onClick={() => edit(selected)}>Edit draft</Button>}
                {selected.status !== 'draft' && selected.status !== 'converted' && <Button size="sm" variant="outline" onClick={() => createVersion(selected)}><FilePlus2 className="mr-1 h-4 w-4" />New version</Button>}
                {selected.status === 'sent' && <><Button size="sm" onClick={() => setStatus(selected, 'accepted')}><CheckCircle2 className="mr-1 h-4 w-4" />Mark accepted</Button><Button size="sm" variant="destructive" onClick={() => setStatus(selected, 'rejected')}><XCircle className="mr-1 h-4 w-4" />Reject</Button></>}
                {selected.status === 'accepted' && <Button size="sm" onClick={() => convertToContract(selected)}><Building2 className="mr-1 h-4 w-4" />Create contract draft</Button>}
              </CardContent>
              {selected.status === 'sent' && <CardContent className="pt-0"><Label>Rejection reason (required when rejecting)</Label><Input value={rejectionReason} onChange={(event) => setRejectionReason(event.target.value)} placeholder="Enter reason before rejecting" /></CardContent>}
            </Card>
            <Card><CardHeader><CardTitle className="text-base">Proposal contents</CardTitle></CardHeader><CardContent className="space-y-3 text-sm">
              <div><p className="font-semibold">Scope of services</p><p className="whitespace-pre-wrap text-muted-foreground">{selected.proposal_data?.scope || '—'}</p></div>
              <div><p className="font-semibold">Cleaning schedule</p><p className="whitespace-pre-wrap text-muted-foreground">{selected.proposal_data?.schedule || '—'}</p></div>
              <div><p className="font-semibold">Site assessment</p><p className="text-muted-foreground">{selected.assessment?.area_sqm || '—'} m² · {selected.assessment?.floors || '—'} floors · {selected.assessment?.washrooms || '—'} washrooms</p></div>
            </CardContent></Card>
          </>}
        </div>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[92vh] max-w-5xl overflow-y-auto">
          <DialogHeader><DialogTitle>{editingId ? 'Edit business proposal draft' : 'Create commercial business proposal'}</DialogTitle></DialogHeader>
          <div className="space-y-6">
            <section className="space-y-3">
              <h3 className="font-semibold">1. Client & site details</h3>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2"><Label>Link existing CRM client (optional)</Label><Select value={form.client_id || 'none'} onValueChange={(value) => selectClient(value === 'none' ? '' : value)}><SelectTrigger><SelectValue placeholder="Select CRM client" /></SelectTrigger><SelectContent><SelectItem value="none">No linked CRM client / new prospect</SelectItem>{clients.map((client) => <SelectItem key={client.id} value={client.id}>{client.full_name} · {client.phone}</SelectItem>)}</SelectContent></Select></div>
                <div><Label>Proposal type</Label><Select value={form.proposal_type} onValueChange={(value) => setForm((current) => ({ ...current, proposal_type: value as 'standard' | 'custom' }))}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="standard">Standard proposal</SelectItem><SelectItem value="custom">Custom site-assessed proposal</SelectItem></SelectContent></Select></div>
                <div><Label>Company legal name *</Label><Input value={form.company_legal_name} onChange={(event) => setForm((current) => ({ ...current, company_legal_name: event.target.value }))} placeholder="Client company name" /></div>
                <div><Label>Registration number</Label><Input value={form.company_registration_number} onChange={(event) => setForm((current) => ({ ...current, company_registration_number: event.target.value }))} /></div>
                <div><Label>Industry</Label><Input value={form.industry} onChange={(event) => setForm((current) => ({ ...current, industry: event.target.value }))} placeholder="e.g. Corporate office, property management" /></div>
                <div><Label>Contact person</Label><Input value={form.contact_person} onChange={(event) => setForm((current) => ({ ...current, contact_person: event.target.value }))} /></div>
                <div><Label>Contact email</Label><Input type="email" value={form.contact_email} onChange={(event) => setForm((current) => ({ ...current, contact_email: event.target.value }))} /></div>
                <div><Label>Contact phone</Label><Input value={form.contact_phone} onChange={(event) => setForm((current) => ({ ...current, contact_phone: event.target.value }))} /></div>
                <div className="sm:col-span-2"><Label>Service site address</Label><Input value={form.site_address} onChange={(event) => setForm((current) => ({ ...current, site_address: event.target.value }))} /></div>
              </div>
            </section>

            <section className="space-y-3">
              <h3 className="font-semibold">2. Site assessment</h3>
              <div className="grid gap-3 sm:grid-cols-3">
                <div><Label>Assessment date</Label><Input type="date" value={form.assessment.assessment_date} onChange={(event) => patchAssessment('assessment_date', event.target.value)} /></div>
                <div><Label>Approx. floor area (m²)</Label><Input value={form.assessment.area_sqm} onChange={(event) => patchAssessment('area_sqm', event.target.value)} /></div>
                <div><Label>Number of floors</Label><Input value={form.assessment.floors} onChange={(event) => patchAssessment('floors', event.target.value)} /></div>
                <div><Label>Washrooms</Label><Input value={form.assessment.washrooms} onChange={(event) => patchAssessment('washrooms', event.target.value)} /></div>
                <div><Label>Workstations</Label><Input value={form.assessment.workstations} onChange={(event) => patchAssessment('workstations', event.target.value)} /></div>
                <div><Label>Operating hours</Label><Input value={form.assessment.operating_hours} onChange={(event) => patchAssessment('operating_hours', event.target.value)} /></div>
                <div className="sm:col-span-3"><Label>Current condition & cleaning challenges</Label><Textarea value={form.assessment.current_condition} onChange={(event) => patchAssessment('current_condition', event.target.value)} /></div>
                <div className="sm:col-span-3"><Label>Special areas / requirements</Label><Textarea value={form.assessment.special_areas} onChange={(event) => patchAssessment('special_areas', event.target.value)} /></div>
                <div className="sm:col-span-3"><Label>Access, security & site notes</Label><Textarea value={form.assessment.access_notes} onChange={(event) => patchAssessment('access_notes', event.target.value)} /></div>
              </div>
            </section>

            <section className="space-y-3">
              <h3 className="font-semibold">3. Proposal narrative</h3>
              <div className="grid gap-3 sm:grid-cols-2">
                {([
                  ['executive_summary', 'Executive summary'],
                  ['requirements_summary', 'Understanding of client requirements'],
                  ['scope', 'Detailed scope of services *'],
                  ['methodology', 'Cleaning methodology'],
                  ['schedule', 'Cleaning schedule & frequency'],
                  ['staffing', 'Staffing & supervision plan'],
                  ['equipment', 'Equipment, materials & consumables'],
                  ['safety', 'Health, safety & environmental controls'],
                  ['quality', 'Quality assurance & inspections'],
                  ['reporting', 'Reporting & communication'],
                  ['exclusions', 'Exclusions & assumptions'],
                  ['terms', 'Terms & conditions'],
                  ['closing_note', 'Closing statement / next steps'],
                ] as [keyof ProposalForm['proposal_data'], string][]).map(([key, label]) => (
                  <div key={key} className={['scope', 'executive_summary', 'requirements_summary', 'terms', 'closing_note'].includes(key) ? 'sm:col-span-2' : ''}>
                    <Label>{label}</Label><Textarea rows={key === 'scope' || key === 'executive_summary' ? 4 : 3} value={String(form.proposal_data[key] || '')} onChange={(event) => patchData(key, event.target.value)} />
                  </div>
                ))}
              </div>
            </section>

            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2"><h3 className="font-semibold">4. Financial proposal (KES)</h3><Button type="button" size="sm" variant="outline" onClick={() => patchData('line_items', [...form.proposal_data.line_items, { description: '', quantity: '1', unit_price: '' }])}><Plus className="mr-1 h-4 w-4" />Add price line</Button></div>
              <div className="space-y-2">
                {form.proposal_data.line_items.map((item, index) => (
                  <div key={index} className="grid items-end gap-2 sm:grid-cols-[minmax(0,1fr)_90px_140px_130px_36px]">
                    <div><Label>Description</Label><Input value={item.description} onChange={(event) => patchData('line_items', form.proposal_data.line_items.map((line, i) => i === index ? { ...line, description: event.target.value } : line))} /></div>
                    <div><Label>Quantity</Label><Input type="number" min="0.01" step="0.01" value={item.quantity} onChange={(event) => patchData('line_items', form.proposal_data.line_items.map((line, i) => i === index ? { ...line, quantity: event.target.value } : line))} /></div>
                    <div><Label>Unit rate (KES)</Label><Input type="number" min="0" step="0.01" value={item.unit_price} onChange={(event) => patchData('line_items', form.proposal_data.line_items.map((line, i) => i === index ? { ...line, unit_price: event.target.value } : line))} /></div>
                    <div><Label>Line total</Label><div className="rounded-md border bg-muted/40 px-3 py-2 text-sm">{money(num(item.quantity) * num(item.unit_price))}</div></div>
                    <Button type="button" variant="ghost" size="icon" disabled={form.proposal_data.line_items.length === 1} onClick={() => patchData('line_items', form.proposal_data.line_items.filter((_, i) => i !== index))}><Trash2 className="h-4 w-4" /></Button>
                  </div>
                ))}
              </div>
              <div className="grid gap-3 sm:grid-cols-4">
                <div><Label>Pricing basis</Label><Select value={form.proposal_data.pricing_model} onValueChange={(value) => patchData('pricing_model', value)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="fixed_monthly">Fixed monthly</SelectItem><SelectItem value="per_visit">Per visit</SelectItem><SelectItem value="per_sqm">Per m²</SelectItem><SelectItem value="hybrid">Hybrid</SelectItem></SelectContent></Select></div>
                <div><Label>Billing frequency</Label><Select value={form.proposal_data.billing_frequency} onValueChange={(value) => patchData('billing_frequency', value)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="per_visit">Per visit</SelectItem><SelectItem value="weekly">Weekly</SelectItem><SelectItem value="monthly">Monthly</SelectItem><SelectItem value="quarterly">Quarterly</SelectItem><SelectItem value="annually">Annually</SelectItem></SelectContent></Select></div>
                <div><Label>Discount (KES)</Label><Input type="number" min="0" step="0.01" value={form.discount_amount} onChange={(event) => setForm((current) => ({ ...current, discount_amount: event.target.value }))} /></div>
                <div><Label>Proposal validity (days)</Label><Input type="number" min="1" value={form.validity_days} onChange={(event) => setForm((current) => ({ ...current, validity_days: event.target.value }))} /></div>
              </div>
              <div className="grid gap-3 sm:grid-cols-4">
                <div><Label>Contract duration</Label><Input value={form.proposal_data.contract_duration} onChange={(event) => patchData('contract_duration', event.target.value)} /></div>
                <div><Label>Payment terms (days)</Label><Input type="number" min="0" value={form.proposal_data.payment_terms_days} onChange={(event) => patchData('payment_terms_days', event.target.value)} /></div>
                <div><Label>Proposed start date</Label><Input type="date" value={form.proposal_data.start_date} onChange={(event) => patchData('start_date', event.target.value)} /></div>
                <div className="rounded-md border bg-muted/30 p-3"><p className="text-xs text-muted-foreground">Proposal total (VAT not charged)</p><p className="text-lg font-bold">{money(total)}</p><p className="text-xs text-muted-foreground">Subtotal {money(subtotal)}</p></div>
              </div>
            </section>

            <div className="flex flex-wrap justify-end gap-2 border-t pt-4">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="button" disabled={busy} onClick={save}><Save className="mr-2 h-4 w-4" />{busy ? 'Saving…' : 'Save proposal draft'}</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
