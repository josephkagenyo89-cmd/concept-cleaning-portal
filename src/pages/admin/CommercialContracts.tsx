import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Building2, CalendarDays, CheckCircle2, Download, Eye, FileText, Mail, MessageCircle, Plus, RefreshCw, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { useErpDraftAutosave } from '@/hooks/useErpDraftAutosave';
import jsPDF from 'jspdf';
import { loadAllSettings, type AllSettings } from '@/lib/settings';

type Row = Record<string, any>;
const db = (table: string) => (supabase as any).from(table);
const today = new Date().toISOString().slice(0, 10);
const kes = (value: number) => 'KES ' + Number(value || 0).toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const emptyContract = {
  client_id: '', company_legal_name: '', company_registration_number: '', billing_contact_name: '',
  billing_email: '', billing_phone: '', billing_address: '', scope_of_work: '',
  pricing_model: '', fixed_monthly_fee: '', per_visit_rate: '', per_sqm_rate: '',
  hybrid_fixed_fee: '', hybrid_visit_rate: '', hybrid_per_sqm_rate: '',
  billing_frequency: '', payment_terms_days: '', start_date: '', end_date: '',
  renewal_notice_days: '',
};



const AGREEMENT_PARTICULAR_FIELDS = [{"key":"agreement_date","label":"Agreement Date"},{"key":"agreement_month","label":"Agreement Month"},{"key":"agreement_year","label":"Agreement Year"},{"key":"service_provider_reg_no","label":"Service Provider Reg No"},{"key":"service_provider_pobox","label":"Service Provider Pobox"},{"key":"service_provider_town","label":"Service Provider Town"},{"key":"client_name","label":"Client Name"},{"key":"client_entity_type","label":"Client Entity Type"},{"key":"client_reg_no","label":"Client Reg No"},{"key":"client_pobox","label":"Client Pobox"},{"key":"client_town","label":"Client Town"},{"key":"premises_address","label":"Premises Address"},{"key":"start_date","label":"Start Date"},{"key":"initial_term_months","label":"Initial Term Months"},{"key":"notice_days","label":"Notice Days"},{"key":"invoicing_frequency","label":"Invoicing Frequency"},{"key":"payment_days","label":"Payment Days"},{"key":"late_interest_rate","label":"Late Interest Rate"},{"key":"price_review_months","label":"Price Review Months"},{"key":"replacement_days","label":"Replacement Days"},{"key":"staffing_summary","label":"Staffing Summary"},{"key":"equipment_summary","label":"Equipment Summary"},{"key":"exclusions","label":"Exclusions"},{"key":"liability_cover_amount","label":"Liability Cover Amount"},{"key":"force_majeure_days","label":"Force Majeure Days"},{"key":"breach_cure_days","label":"Breach Cure Days"},{"key":"negotiation_days","label":"Negotiation Days"},{"key":"mediation_body","label":"Mediation Body"},{"key":"dispute_forum","label":"Dispute Forum"},{"key":"provider_signatory_name","label":"Provider Signatory Name"},{"key":"provider_signatory_title","label":"Provider Signatory Title"},{"key":"client_signatory_name","label":"Client Signatory Name"},{"key":"client_signatory_title","label":"Client Signatory Title"},{"key":"service_hours","label":"Service Hours"},{"key":"area_1","label":"Area 1"},{"key":"freq_1","label":"Freq 1"},{"key":"tasks_1","label":"Tasks 1"},{"key":"area_2","label":"Area 2"},{"key":"freq_2","label":"Freq 2"},{"key":"tasks_2","label":"Tasks 2"},{"key":"area_3","label":"Area 3"},{"key":"freq_3","label":"Freq 3"},{"key":"tasks_3","label":"Tasks 3"},{"key":"area_4","label":"Area 4"},{"key":"freq_4","label":"Freq 4"},{"key":"tasks_4","label":"Tasks 4"},{"key":"area_5","label":"Area 5"},{"key":"freq_5","label":"Freq 5"},{"key":"tasks_5","label":"Tasks 5"},{"key":"complaint_fix_hours","label":"Complaint Fix Hours"},{"key":"inspection_frequency","label":"Inspection Frequency"},{"key":"absence_replace_hours","label":"Absence Replace Hours"},{"key":"report_frequency","label":"Report Frequency"},{"key":"capa_days","label":"Capa Days"},{"key":"core_rate","label":"Core Rate"},{"key":"core_amount","label":"Core Amount"},{"key":"supervisor_rate","label":"Supervisor Rate"},{"key":"supervisor_amount","label":"Supervisor Amount"},{"key":"consumables_rate","label":"Consumables Rate"},{"key":"consumables_amount","label":"Consumables Amount"},{"key":"subtotal","label":"Subtotal"},{"key":"vat_amount","label":"Vat Amount"},{"key":"monthly_total","label":"Monthly Total"},{"key":"extra_cleaner_normal","label":"Extra Cleaner Normal"},{"key":"extra_cleaner_afterhours","label":"Extra Cleaner Afterhours"},{"key":"supervisor_callout","label":"Supervisor Callout"},{"key":"consumables_markup","label":"Consumables Markup"}] as const;

function drawContractPdf(record: Row, settings: AllSettings, sites: Row[] = [], schedules: Row[] = []) {
  const doc = new jsPDF();
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 17;
  const width = pageW - margin * 2;
  const navy: [number, number, number] = [31, 42, 68];
  const violet: [number, number, number] = [91, 83, 181];
  const ink: [number, number, number] = [48, 55, 70];
  const muted: [number, number, number] = [112, 119, 133];
  const border: [number, number, number] = [225, 228, 235];
  const pale: [number, number, number] = [246, 247, 251];
  const approved = record.approval_status === 'approved' || record.status === 'active';
  let y = 18;

  const write = (value: string, x: number, top: number, size = 8.5, color: [number, number, number] = ink, bold = false, maxWidth = width) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    doc.setTextColor(...color);
    const lines = doc.splitTextToSize(String(value || '—'), maxWidth);
    doc.text(lines, x, top);
    return lines.length * size * 0.48;
  };
  const newPage = () => {
    doc.addPage();
    y = 29;
    doc.setFillColor(...navy); doc.rect(0, 0, pageW, 22, 'F');
    doc.setFillColor(...violet); doc.rect(0, 22, pageW, 1.5, 'F');
    const pageLogo = settings.general.logo_url;
    if (pageLogo && pageLogo.startsWith('data:image')) {
      try { doc.addImage(pageLogo, pageLogo.startsWith('data:image/png') ? 'PNG' : 'JPEG', margin, 2, 15, 15); } catch { /* optional logo */ }
    }
    const headerLeft = pageLogo && pageLogo.startsWith('data:image') ? margin + 20 : margin;
    write((settings.general.company_name || 'Concept Cleaning Services').toUpperCase(), headerLeft, 9, 8, [255, 255, 255], true, pageW - headerLeft - margin);
    write('COMMERCIAL CLEANING SERVICES AGREEMENT', headerLeft, 16, 6.5, [229, 232, 240], true, pageW - headerLeft - margin);
    doc.setDrawColor(...border); doc.line(margin, 25, pageW - margin, 25);
  };
  const ensure = (height: number) => { if (y + height > pageH - 24) newPage(); };
  const paragraph = (value: string, size = 8.2) => {
    const lines = doc.splitTextToSize(String(value || ''), width - 2);
    const lineHeight = size * 0.48;
    let offset = 0;
    while (offset < lines.length) {
      const available = Math.max(1, Math.floor((pageH - 25 - y) / lineHeight));
      if (available < 2) { newPage(); continue; }
      const chunk = lines.slice(offset, offset + available);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(size); doc.setTextColor(...ink);
      doc.text(chunk, margin + 1, y);
      y += chunk.length * lineHeight + 3.5;
      offset += chunk.length;
      if (offset < lines.length) newPage();
    }
  };
  const heading = (value: string) => {
    ensure(17);
    doc.setFillColor(...pale); doc.roundedRect(margin, y, width, 9, 2, 2, 'F');
    doc.setFillColor(...violet); doc.roundedRect(margin, y, 2, 9, 1, 1, 'F');
    write(value.toUpperCase(), margin + 6, y + 6.2, 8, navy, true);
    y += 14;
  };
  const table = (title: string, headers: string[], rows: string[][]) => {
    paragraph(title, 8.2);
    const colW = width / headers.length;
    const drawHeader = () => {
      ensure(12);
      doc.setFillColor(...pale); doc.setDrawColor(...border);
      doc.rect(margin, y, width, 10, 'FD');
      headers.forEach((h, i) => write(h, margin + i * colW + 2, y + 6.5, 6, navy, true, colW - 4));
      y += 10;
    };
    drawHeader();
    rows.forEach((row, index) => {
      const wrapped = row.map((v, i) => doc.splitTextToSize(String(v || '—'), colW - 4));
      const h = Math.max(9, ...wrapped.map(lines => lines.length * 3.5 + 4));
      if (y + h > pageH - 24) { newPage(); drawHeader(); }
      doc.setFillColor(...(index % 2 === 0 ? [255, 255, 255] as [number, number, number] : pale));
      doc.setDrawColor(...border); doc.rect(margin, y, width, h, 'FD');
      wrapped.forEach((lines, i) => {
        doc.setFont('helvetica', 'normal'); doc.setFontSize(6.8); doc.setTextColor(...ink);
        doc.text(lines, margin + i * colW + 2, y + 5);
      });
      y += h;
    });
    y += 5;
  };

  const clientName = record.company_legal_name || record.client_name || '{{client_name}}';
  const date = new Date(record.created_at || Date.now());
  const tokenValues: Record<string, string> = {
    agreement_date: String(date.getDate()),
    agreement_month: date.toLocaleString('en-KE', { month: 'long' }),
    agreement_year: String(date.getFullYear()),
    client_name: clientName,
    client_reg_no: record.company_registration_number || '{{client_reg_no}}',
    client_pobox: record.client_pobox || '{{client_pobox}}',
    client_town: record.client_town || '{{client_town}}',
    premises_address: sites.map(s => s.address).filter(Boolean).join('; ') || '{{premises_address}}',
    start_date: record.start_date || '{{start_date}}',
    notice_days: record.renewal_notice_days != null ? String(record.renewal_notice_days) : '{{notice_days}}',
    invoicing_frequency: record.billing_frequency || '{{invoicing_frequency}}',
    payment_days: record.payment_terms_days != null ? String(record.payment_terms_days) : '{{payment_days}}',
    service_hours: schedules.map(s => s.preferred_time).filter(Boolean).join('; ') || '{{service_hours}}',
    staffing_summary: record.staffing_summary || '{{staffing_summary}}',
    equipment_summary: record.equipment_summary || '{{equipment_summary}}',
    exclusions: record.exclusions || '{{exclusions}}',
    core_rate: record.per_sqm_rate != null ? String(record.per_sqm_rate) : '{{core_rate}}',
    core_amount: record.fixed_monthly_fee != null ? String(record.fixed_monthly_fee) : '{{core_amount}}',
    subtotal: record.subtotal != null ? String(record.subtotal) : '{{subtotal}}',
    vat_amount: record.vat_amount != null ? String(record.vat_amount) : '{{vat_amount}}',
    monthly_total: record.monthly_total != null ? String(record.monthly_total) : '{{monthly_total}}',
    ...(record.agreement_particulars || {}),
  };
  const fill = (value: string) => value.replace(/\{\{([a-zA-Z0-9_]+)\}\}/g, (match, key) => tokenValues[key] ?? match);
  const provider = settings.general.company_name || 'CONCEPT CLEANING SERVICES';
  const contact = [settings.general.phone, settings.general.email, settings.general.website].filter(Boolean).join('   •   ');

  doc.setFillColor(...navy); doc.rect(0, 0, pageW, 49, 'F');
  doc.setFillColor(...violet); doc.rect(0, 49, pageW, 2, 'F');
  const logo = settings.general.logo_url;
  if (logo && logo.startsWith('data:image')) {
    try { doc.addImage(logo, logo.startsWith('data:image/png') ? 'PNG' : 'JPEG', margin, 10, 20, 20); } catch { /* optional logo */ }
  }
  const left = logo && logo.startsWith('data:image') ? margin + 26 : margin;
  write(provider.toUpperCase(), left, 17, 13, [255, 255, 255], true, pageW - left - margin);
  write('COMMERCIAL CLEANING SERVICES AGREEMENT', left, 26, 8, [229, 232, 240], true, pageW - left - margin);
  if (contact) write(contact, left, 36, 6.5, [229, 232, 240], false, pageW - left - margin);
  y = 62;
  write('COMMERCIAL CLEANING SERVICES AGREEMENT', margin, y, 13, navy, true);
  y += 8;
  write('CONTRACT REF: ' + String(record.contract_number || 'Pending') + '   |   ' + (approved ? 'APPROVED' : 'DRAFT — NOT APPROVED FOR EXECUTION'), margin, y, 7, approved ? [35, 116, 78] : [151, 98, 20], true);
  y += 9;
  paragraph(fill('This Cleaning Services Agreement (the "Agreement") is made on this {{agreement_date}} day of {{agreement_month}}, {{agreement_year}}'), 8.5);
  paragraph('BETWEEN:', 8.5);
  paragraph(fill(provider + ', a business registered in Kenya under {{service_provider_reg_no}}, of P.O. Box {{service_provider_pobox}}, {{service_provider_town}}, Kenya (the "Service Provider");'), 8.5);
  paragraph('AND', 8.5);
  paragraph(fill('{{client_name}}, a {{client_entity_type}} registered in Kenya under {{client_reg_no}}, of P.O. Box {{client_pobox}}, {{client_town}}, Kenya (the "Client").'), 8.5);
  paragraph('The Service Provider and the Client are each a "Party" and together the "Parties".');
  heading('RECITALS');
  paragraph('A. The Client requires commercial cleaning and related services at the premises described in Schedule A.');
  paragraph('B. The Service Provider carries on the business of providing professional cleaning services and has the personnel, equipment and compliance arrangements to perform the Services.');
  paragraph('C. The Parties wish to record the terms on which the Service Provider shall provide the Services to the Client.');
  paragraph('NOW THEREFORE, in consideration of the mutual covenants below, the Parties agree as follows:');

  const clauses: Array<[string, string[]]> = [
    ['1. DEFINITIONS AND INTERPRETATION', [
      '1.1 "Services" means the cleaning services described in Schedule A (Scope of Work), performed in accordance with Schedule B (Service Level Agreement).',
      '1.2 "Premises" means the Client\'s premises specified in Schedule A.',
      '1.3 "Service Charges" means the fees set out in Schedule C (Pricing).',
      '1.4 "Service Level Agreement" or "SLA" means the service standards, response times and remedies in Schedule B.',
      '1.5 "Extra Works" means any work requested by the Client that is outside the Scope of Work, including event cleaning, post-construction cleaning, emergency call-outs and additional consumables.',
      '1.6 "Staff" means any person employed or engaged by the Service Provider to perform the Services.',
      '1.7 Headings are for convenience only. The singular includes the plural. A reference to a statute includes that statute as amended or replaced.',
    ]],
    ['2. TERM AND RENEWAL', [
      '2.1 This Agreement commences on {{start_date}} and continues for an initial term of {{initial_term_months}} (the "Initial Term"), unless terminated earlier in accordance with this Agreement.',
      '2.2 After the Initial Term, this Agreement may be renewed for further periods as agreed in writing by the Parties, subject to satisfactory performance review.',
      '2.3 Either Party may terminate this Agreement at the end of the Initial Term or any renewal term by giving the other Party not less than {{notice_days}} written notice.',
      '2.4 Any renewal shall be on the terms of this Agreement unless the Parties agree otherwise in writing.',
    ]],
    ['3. SCOPE OF WORK AND SERVICE LEVELS', [
      '3.1 The Service Provider shall perform the Services at the Premises in accordance with Schedule A and Schedule B.',
      '3.2 The Service Provider shall provide sufficient trained Staff, supervision, equipment, cleaning materials and personal protective equipment (PPE) to perform the Services to the standards in Schedule B.',
      '3.3 The Client shall provide the Service Provider and its Staff with reasonable access to the Premises, water, power, secure storage for equipment and materials, and a designated contact person for day-to-day coordination.',
      '3.4 The Service Provider shall maintain a daily cleaning checklist and inspection record, and shall make these available to the Client on request.',
      '3.5 Service Level Agreement: The SLA in Schedule B forms part of this Agreement. Where the Service Provider fails to meet an SLA target, the Client may notify the Service Provider in writing, and the Service Provider shall provide a written corrective action plan within the period stated in Schedule B. Persistent failure after written notice may constitute a material breach under Clause 12.',
    ]],
    ['4. SERVICE CHARGES, INVOICING AND PAYMENT', [
      '4.1 The Client shall pay the Service Charges set out in Schedule C, exclusive of VAT. VAT shall be added at the prevailing rate (currently 16%) where applicable.',
      '4.2 Invoices shall be submitted {{invoicing_frequency}} and shall be payable within {{payment_days}} days of receipt of a valid invoice, by bank transfer to the account nominated by the Service Provider.',
      '4.3 The Service Charges are based on the Scope of Work, staffing levels and frequencies in Schedule A. Any material change to the Premises, scope, frequency or staffing requested by the Client shall be agreed in writing and may result in an adjustment to the Service Charges.',
      '4.4 Late payment: Where an undisputed invoice remains unpaid after the due date, the Service Provider may charge interest at {{late_interest_rate}} per month on the outstanding amount, calculated from the due date until payment.',
      '4.5 Price review: The Service Charges may be reviewed after {{price_review_months}} by written agreement of the Parties, taking into account documented changes in statutory minimum wage, statutory employment costs, insurance premiums and other material input costs. No review shall take effect unless agreed in writing.',
      '4.6 Withholding tax: Where the Client is required by law to deduct withholding tax, it shall do so and provide the Service Provider with the relevant withholding tax certificate.',
    ]],
    ['5. EXTRA WORKS', [
      '5.1 Extra Works shall be requested by the Client in writing or by email and shall be charged at the rates in Schedule C or at a rate agreed in writing before the work is performed.',
      '5.2 The Service Provider is not obliged to perform Extra Works unless it has confirmed availability and the applicable charge in writing.',
      '5.3 Extra Works shall be invoiced separately and paid in accordance with Clause 4.',
    ]],
    ['6. PERSONNEL AND EMPLOYMENT', [
      '6.1 The Staff are employees or engaged personnel of the Service Provider, and not of the Client. The Service Provider is solely responsible for their wages, statutory deductions, discipline, supervision and termination.',
      '6.2 The Service Provider shall ensure that all Staff: (a) are paid at least the statutory minimum wage applicable to their category; (b) have written employment contracts where required by law; (c) are registered and paid up under NSSF and SHIF (or the applicable statutory health scheme); (d) are covered under WIBA insurance as required by law; (e) undergo a criminal background check (DCI police clearance) where required by the Client or by the nature of the Premises; (f) receive induction training on site rules, health and safety, and confidentiality.',
      '6.3 Replacement right: The Client may request, in writing, the replacement of any Staff member who, in the Client\'s reasonable opinion, has engaged in serious misconduct, is repeatedly negligent, or is unsuitable for the Premises. The Service Provider shall use reasonable efforts to replace that person within {{replacement_days}} working days, at no additional charge to the Client, provided the request is based on reasonable grounds.',
      '6.4 The Service Provider shall maintain a supervisor responsible for quality control and client liaison at the Premises at the frequency stated in Schedule B.',
    ]],
    ['7. STATUTORY COMPLIANCE AND INSURANCE', [
      '7.1 The Service Provider shall, throughout the term: (a) maintain a valid business permit and any sector-specific licence required for the Services; (b) maintain a valid WIBA insurance policy covering all Staff; (c) maintain third-party liability insurance with cover of not less than KES {{liability_cover_amount}} per occurrence, and shall use reasonable efforts to include an indemnity to principals clause in favour of the Client; (d) remain compliant with KRA tax obligations and provide a valid tax compliance certificate on request; (e) maintain NSSF and SHIF compliance and provide contribution evidence on request; (f) comply with the Occupational Safety and Health Act, 2007 and provide Staff with appropriate PPE and safety training; (g) where waste removal or disposal forms part of the Services, hold the relevant NEMA licence or engage a NEMA-licensed waste handler.',
      '7.2 The Service Provider shall provide the Client with copies of the insurance certificates and statutory compliance documents listed in Schedule D before commencement of the Services, and shall notify the Client promptly of any material change, lapse or cancellation.',
      '7.3 The Service Provider shall indemnify the Client against any claim, loss, fine or liability arising from the Service Provider\'s failure to comply with its statutory employment, tax, insurance or environmental obligations.',
    ]],
    ['8. HEALTH, SAFETY AND ENVIRONMENT', [
      '8.1 The Service Provider shall: (a) provide and require Staff to use appropriate PPE; (b) use cleaning chemicals in accordance with the manufacturer\'s instructions and safe handling procedures; (c) report any accident, injury or dangerous occurrence at the Premises to the Client\'s designated contact person immediately and, where required, to DOSHS; (d) ensure that its Staff do not interfere with the Client\'s electrical, fire-safety or security systems.',
      '8.2 The Client shall inform the Service Provider of any known site hazards, restricted areas, security procedures and emergency arrangements relevant to the Services.',
    ]],
    ['9. DATA PROTECTION AND CONFIDENTIALITY', [
      '9.1 The Service Provider acknowledges that, in performing the Services, its Staff may come into contact with personal data or confidential information of the Client. The Service Provider shall: (a) process any personal data only on the Client\'s documented instructions and only for the purpose of performing the Services; (b) ensure that Staff are bound by confidentiality obligations; (c) implement reasonable technical and organisational security measures to protect personal data; (d) not disclose confidential information to any third party without the Client\'s prior written consent; (e) notify the Client without undue delay upon becoming aware of any personal data breach; (f) return or securely destroy personal data and confidential information at the end of the Agreement, as directed by the Client.',
      '9.2 This Clause 9 survives termination of the Agreement.',
    ]],
    ['10. INDEMNITY AND LIABILITY', [
      '10.1 The Service Provider shall indemnify the Client against direct loss, damage or injury to persons or property caused by the negligent acts or omissions of the Service Provider or its Staff in the performance of the Services.',
      '10.2 The Client shall indemnify the Service Provider against direct loss, damage or injury caused by the negligent acts or omissions of the Client or its employees or agents.',
      '10.3 Neither Party shall be liable to the other for indirect or consequential loss, including loss of profit, loss of business or loss of goodwill.',
      '10.4 The Service Provider\'s aggregate liability under this Agreement shall not exceed the total Service Charges paid or payable in the 12 months preceding the event giving rise to the claim, except in cases of fraud, wilful misconduct, death or personal injury caused by negligence.',
      '10.5 The Service Provider shall not be liable for pre-existing damage or defects in the Premises, or for loss or damage caused by the Client\'s failure to provide safe access, water, power or accurate information about the Premises.',
    ]],
    ['11. FORCE MAJEURE', [
      '11.1 Neither Party shall be liable for failure or delay in performing its obligations (other than payment obligations) to the extent caused by an event beyond its reasonable control, including natural disaster, epidemic, civil unrest, government action, or failure of utilities not caused by that Party.',
      '11.2 The affected Party shall notify the other Party promptly and use reasonable efforts to mitigate the effects. If the event continues for more than {{force_majeure_days}} days, either Party may terminate this Agreement by written notice.',
    ]],
    ['12. TERMINATION', [
      '12.1 Either Party may terminate this Agreement immediately by written notice if the other Party: (a) commits a material breach and fails to remedy it within {{breach_cure_days}} days of written notice specifying the breach; (b) becomes insolvent, enters administration or is unable to pay its debts as they fall due; (c) engages in fraud or wilful misconduct in connection with this Agreement.',
      '12.2 The Client may terminate this Agreement by written notice if the Service Provider fails to meet the SLA persistently after written notice and a reasonable opportunity to remedy.',
      '12.3 On termination, the Service Provider shall: (a) cease performing the Services; (b) hand over keys, access cards, equipment belonging to the Client and cleaning records; (c) return or destroy confidential information and personal data as directed by the Client; (d) be paid for Services properly performed and Extra Works authorised up to the termination date, subject to any set-off for remediable defects.',
    ]],
    ['13. DISPUTE RESOLUTION', [
      '13.1 The Parties shall first attempt to resolve any dispute by good-faith negotiation between their respective authorised representatives within {{negotiation_days}} days of written notice of the dispute.',
      '13.2 If the dispute is not resolved by negotiation, the Parties shall refer it to mediation at {{mediation_body}}.',
      '13.3 If mediation fails, the dispute shall be resolved by {{dispute_forum}}.',
      '13.4 This Agreement is governed by the laws of Kenya.',
    ]],
    ['14. GENERAL', [
      '14.1 Entire agreement: This Agreement, including its Schedules, constitutes the entire agreement between the Parties and supersedes prior proposals, tenders and understandings relating to the Services.',
      '14.2 Variation: No variation is effective unless agreed in writing and signed by both Parties.',
      '14.3 Assignment: Neither Party may assign this Agreement without the other Party\'s prior written consent, except to an affiliate or successor in title.',
      '14.4 Notices: Notices shall be in writing and sent to the addresses or email addresses on the signature page, and shall be deemed received on delivery or, if emailed, on the next working day.',
      '14.5 Severability: If any provision is found invalid or unenforceable, the remaining provisions continue in full force.',
      '14.6 Waiver: A failure to exercise a right is not a waiver of that right.',
      '14.7 Counterparts: This Agreement may be signed in counterparts, each of which is an original.',
    ]],
  ];
  clauses.forEach(([title, paragraphs]) => {
    heading(title);
    paragraphs.forEach(text => paragraph(fill(text)));
  });

  heading('SIGNED BY THE PARTIES');
  paragraph('For and on behalf of CONCEPT CLEANING SERVICES');
  paragraph('Signature: ______________________________');
  paragraph(fill('Name: {{provider_signatory_name}}'));
  paragraph(fill('Title: {{provider_signatory_title}}'));
  paragraph('Date: __________________________________');
  paragraph('For and on behalf of ' + clientName);
  paragraph('Signature: ______________________________');
  paragraph(fill('Name: {{client_signatory_name}}'));
  paragraph(fill('Title: {{client_signatory_title}}'));
  paragraph('Date: __________________________________');

  heading('SCHEDULE A – SCOPE OF WORK');
  paragraph(fill('Premises: {{premises_address}}'));
  paragraph(fill('Service days and hours: {{service_hours}}'));
  paragraph(fill('Staffing: {{staffing_summary}}'));
  paragraph(fill('Equipment and materials: {{equipment_summary}}'));
  paragraph(fill('Exclusions: {{exclusions}}'));
  table('Areas and tasks:', ['Area', 'Frequency', 'Tasks'], [
    ['{{area_1}}', '{{freq_1}}', '{{tasks_1}}'],
    ['{{area_2}}', '{{freq_2}}', '{{tasks_2}}'],
    ['{{area_3}}', '{{freq_3}}', '{{tasks_3}}'],
    ['{{area_4}}', '{{freq_4}}', '{{tasks_4}}'],
    ['{{area_5}}', '{{freq_5}}', '{{tasks_5}}'],
  ]);

  heading('SCHEDULE B – SERVICE LEVEL AGREEMENT');
  table('1. Performance standards', ['Service area', 'Standard', 'Measurement'], [
    ['General cleaning', 'Premises left clean and tidy at end of shift', 'Supervisor daily inspection'],
    ['Washrooms', 'Clean, dry, stocked, odour-free', 'Checklist twice daily'],
    ['Complaint response', 'Acknowledged same working day; corrective action within {{complaint_fix_hours}} hours', 'Complaint log'],
    ['Supervisor inspection', '{{inspection_frequency}} documented inspection', 'Inspection report'],
    ['Staff attendance', 'Replacement arranged within {{absence_replace_hours}} hours for absence', 'Attendance record'],
  ]);
  paragraph('2. Reporting: The Service Provider shall provide a {{report_frequency}} service report summarising work done, SLA performance, complaints and corrective actions.');
  paragraph('3. Remedies: Where an SLA target is missed, the Service Provider shall submit a written corrective action plan within {{capa_days}} working days. Repeated failure after written notice may lead to termination under Clause 12.2. Liquidated damages, if any, are as stated in Schedule C.');

  heading('SCHEDULE C – PRICING');
  table('1. Service Charges', ['Description', 'Unit', 'Rate (KES)', 'Monthly amount (KES)'], [
    ['Core cleaning', 'KES/m²/month', '{{core_rate}}', '{{core_amount}}'],
    ['Supervisor', 'Per month', '{{supervisor_rate}}', '{{supervisor_amount}}'],
    ['Consumables (if included)', 'Per month', '{{consumables_rate}}', '{{consumables_amount}}'],
    ['Subtotal', '', '', '{{subtotal}}'],
    ['VAT (16%)', '', '', '{{vat_amount}}'],
    ['Total monthly (incl. VAT)', '', '', '{{monthly_total}}'],
  ]);
  table('2. Extra Works rates', ['Item', 'Rate (KES)'], [
    ['Additional cleaner - normal hours', '{{extra_cleaner_normal}} per hour'],
    ['Additional cleaner - after hours / weekend', '{{extra_cleaner_afterhours}} per hour'],
    ['Supervisor call-out', '{{supervisor_callout}} per hour'],
    ['Event / post-construction cleaning', 'By quotation'],
    ['Additional consumables', 'At cost + {{consumables_markup}}%'],
  ]);
  paragraph('3. Payment terms: Invoices {{invoicing_frequency}}; payment within {{payment_days}} days.');
  paragraph('4. Price review: After {{price_review_months}}, by written agreement in accordance with Clause 4.5.');

  heading('SCHEDULE D – COMPLIANCE DOCUMENTS');
  paragraph('The Service Provider shall provide and maintain the following:');
  [
    '1. Certificate of incorporation / business registration',
    '2. Valid business permit',
    '3. KRA tax compliance certificate',
    '4. WIBA insurance certificate',
    '5. Third-party / public liability insurance certificate (with indemnity to principals where available)',
    '6. NSSF compliance certificate and recent contribution evidence',
    '7. SHIF compliance certificate and recent contribution evidence',
    '8. DCI police clearance for Staff (where required)',
    '9. NEMA licence / waste handler licence (where waste removal is included)',
    '10. Health and safety policy and Staff training records',
  ].forEach(paragraph);
  paragraph('The Service Provider shall notify the Client promptly if any of the above lapses, is cancelled or materially changes.');

  heading('COMPLETION CHECK');
  paragraph('Any {{...}} fields still visible in this agreement are particulars that must be completed and agreed before signature. Do not treat an uncompleted placeholder as an agreed commercial term. The contract remains subject to the ERP approval workflow and is not executed merely by generating or downloading this PDF.');

  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setDrawColor(...border); doc.line(margin, pageH - 16, pageW - margin, pageH - 16);
    write(provider + '  •  CONFIDENTIAL COMMERCIAL AGREEMENT', margin, pageH - 11, 6, muted, true, width - 35);
    write('PAGE ' + i + ' OF ' + pages, pageW - margin - 25, pageH - 6.5, 5.5, muted, false, 25);
  }
  return doc;
}
export default function CommercialContracts() {
  const { user } = useAuth();
  const [contracts, setContracts] = useState<Row[]>([]);
  const [clients, setClients] = useState<Row[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [sites, setSites] = useState<Row[]>([]);
  const [schedules, setSchedules] = useState<Row[]>([]);
  const [visits, setVisits] = useState<Row[]>([]);
  const [clientInvoices, setClientInvoices] = useState<Row[]>([]);
  const [payments, setPayments] = useState<Row[]>([]);
  const [bookings, setBookings] = useState<Row[]>([]);
  const [pestJobs, setPestJobs] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [settings, setSettings] = useState<AllSettings | null>(null);
  const [busy, setBusy] = useState(false);
  const [contractOpen, setContractOpen] = useState(false);
  const [siteOpen, setSiteOpen] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [visitOpen, setVisitOpen] = useState(false);
  const [invoiceOpen, setInvoiceOpen] = useState(false);
  const [particularsOpen, setParticularsOpen] = useState(false);
  const [particularsForm, setParticularsForm] = useState<Record<string, string>>({});
  const contractDraft = useErpDraftAutosave(user?.id, 'commercial-contract-create', emptyContract);
  const contractForm = contractDraft.value;
  const setContractForm = contractDraft.setValue;
  const [siteForm, setSiteForm] = useState({ site_name: '', address: '', contact_name: '', contact_phone: '', area_sqm: '', notes: '' });
  const [scheduleForm, setScheduleForm] = useState({ site_id: '', service_description: '', frequency: '', interval_count: '1', visits_per_cycle: '1', weekday: '', preferred_time: '', start_date: '', end_date: '', notes: '' });
  const [visitForm, setVisitForm] = useState({ site_id: '', schedule_id: '', booking_id: '', pest_job_id: '', scheduled_date: today, fixed_staff_cost: '', supplies_cost: '', transport_cost: '', equipment_cost: '', other_cost: '', notes: '' });
  const [invoiceForm, setInvoiceForm] = useState({ invoice_id: '', site_id: '' });

  const selected = contracts.find((item) => item.id === selectedId) || null;

  const loadContracts = useCallback(async () => {
    setLoading(true);
    const [contractResult, clientResult] = await Promise.all([
      db('service_contracts').select('*').order('created_at', { ascending: false }),
      db('clients').select('id,full_name,phone,email,location,client_code').order('full_name'),
    ]);
    if (contractResult.error) toast.error(contractResult.error.message);
    if (clientResult.error) toast.error(clientResult.error.message);
    const nextContracts = contractResult.data || [];
    setContracts(nextContracts);
    setClients(clientResult.data || []);
    setSelectedId((current) => current && nextContracts.some((item: Row) => item.id === current) ? current : nextContracts[0]?.id || '');
    setLoading(false);
  }, []);

  const loadDetails = useCallback(async (contract: Row) => {
    const [siteResult, scheduleResult, visitResult, invoiceResult, bookingResult, pestResult] = await Promise.all([
      db('service_contract_sites').select('*').eq('contract_id', contract.id).order('site_name'),
      db('service_contract_schedules').select('*').eq('contract_id', contract.id).order('created_at', { ascending: false }),
      db('service_contract_visits').select('*').eq('contract_id', contract.id).order('scheduled_date', { ascending: false }),
      db('invoices').select('*').eq('client_id', contract.client_id).order('date', { ascending: false }).limit(500),
      db('bookings').select('id,booking_code,service_date,service_id,client_name,location,status,contract_id').eq('client_id', contract.client_id).order('service_date', { ascending: false }).limit(300),
      db('pest_jobs').select('id,job_number,service_date,pest_type,client_name,client_location,status,contract_id').eq('client_id', contract.client_id).order('service_date', { ascending: false }).limit(300),
    ]);
    for (const result of [siteResult, scheduleResult, visitResult, invoiceResult, bookingResult, pestResult]) {
      if (result.error) toast.error(result.error.message);
    }
    setSites(siteResult.data || []);
    setSchedules(scheduleResult.data || []);
    setVisits(visitResult.data || []);
    setClientInvoices(invoiceResult.data || []);
    setBookings(bookingResult.data || []);
    setPestJobs(pestResult.data || []);
    const invoiceIds = (invoiceResult.data || []).filter((item: Row) => item.contract_id === contract.id).map((item: Row) => item.id);
    if (invoiceIds.length) {
      const paymentResult = await db('invoice_payments').select('invoice_id,amount,approval_status').in('invoice_id', invoiceIds);
      if (paymentResult.error) toast.error(paymentResult.error.message);
      setPayments(paymentResult.data || []);
    } else setPayments([]);
  }, []);

  useEffect(() => { loadContracts(); loadAllSettings(true).then(setSettings).catch(() => setSettings(null)); }, [loadContracts]);
  useEffect(() => { if (selected) loadDetails(selected); }, [selectedId, contracts, loadDetails]);

  const contractInvoices = useMemo(() => clientInvoices.filter((item) => item.contract_id === selectedId && !['cancelled', 'void'].includes(item.payment_status)), [clientInvoices, selectedId]);
  const invoiced = contractInvoices.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const collected = payments.filter((item) => item.approval_status === 'approved').reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const directCosts = visits.reduce((sum, item) => sum + Number(item.total_direct_cost || 0), 0);
  const outstanding = Math.max(0, invoiced - collected);
  const margin = invoiced - directCosts;

  const createContract = async () => {
    if (!user?.id) return toast.error('Your session is not available. Sign in again.');
    if (!contractForm.client_id || !contractForm.company_legal_name.trim() || !contractForm.scope_of_work.trim() || !contractForm.start_date) {
      return toast.error('Select a company client and enter the legal name, service scope and start date.');
    }
    if (!contractForm.pricing_model || !contractForm.billing_frequency) {
      return toast.error('Choose the agreed pricing method and billing frequency.');
    }
    const numeric = (value: string) => value.trim() === '' ? 0 : Number(value);
    const priceComponents = contractForm.pricing_model === 'fixed_monthly' ? [numeric(contractForm.fixed_monthly_fee)]
      : contractForm.pricing_model === 'per_visit' ? [numeric(contractForm.per_visit_rate)]
      : contractForm.pricing_model === 'per_sqm' ? [numeric(contractForm.per_sqm_rate)]
      : [numeric(contractForm.hybrid_fixed_fee), numeric(contractForm.hybrid_visit_rate), numeric(contractForm.hybrid_per_sqm_rate)];
    if (priceComponents.some((value) => !Number.isFinite(value) || value < 0) || priceComponents.every((value) => value === 0)) {
      return toast.error('Enter at least one positive, valid price component for the selected pricing method.');
    }
    setBusy(true);
    const { error } = await db('service_contracts').insert({
      ...contractForm,
      company_registration_number: contractForm.company_registration_number || null,
      billing_contact_name: contractForm.billing_contact_name || null,
      billing_email: contractForm.billing_email || null,
      billing_phone: contractForm.billing_phone || null,
      billing_address: contractForm.billing_address || null,
      end_date: contractForm.end_date || null,
      payment_terms_days: contractForm.payment_terms_days === '' ? null : Number(contractForm.payment_terms_days),
      renewal_notice_days: contractForm.renewal_notice_days === '' ? null : Number(contractForm.renewal_notice_days),
      fixed_monthly_fee: numeric(contractForm.fixed_monthly_fee),
      per_visit_rate: numeric(contractForm.per_visit_rate),
      per_sqm_rate: numeric(contractForm.per_sqm_rate),
      hybrid_fixed_fee: numeric(contractForm.hybrid_fixed_fee),
      hybrid_visit_rate: numeric(contractForm.hybrid_visit_rate),
      hybrid_per_sqm_rate: numeric(contractForm.hybrid_per_sqm_rate),
      status: 'draft', approval_status: 'pending_approval', created_by: user.id,
    });
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success('Contract submitted for independent approval');
    setContractOpen(false); contractDraft.clearDraft(); await loadContracts();
  };

  const addSite = async () => {
    if (!selected || !siteForm.site_name.trim() || !siteForm.address.trim()) return toast.error('Enter the site name and address.');
    const { error } = await db('service_contract_sites').insert({
      ...siteForm, contract_id: selected.id, area_sqm: siteForm.area_sqm === '' ? null : Number(siteForm.area_sqm),
    });
    if (error) return toast.error(error.message);
    toast.success('Service location added'); setSiteOpen(false);
    setSiteForm({ site_name: '', address: '', contact_name: '', contact_phone: '', area_sqm: '', notes: '' });
    await loadDetails(selected);
  };

  const addSchedule = async () => {
    if (!selected || !user?.id || !scheduleForm.service_description.trim() || !scheduleForm.frequency || !scheduleForm.start_date) return toast.error('Enter the service description, schedule frequency and start date.');
    const { error } = await db('service_contract_schedules').insert({
      ...scheduleForm, contract_id: selected.id, site_id: scheduleForm.site_id || null,
      interval_count: Number(scheduleForm.interval_count || 1), visits_per_cycle: Number(scheduleForm.visits_per_cycle || 1),
      weekday: scheduleForm.weekday === '' ? null : Number(scheduleForm.weekday),
      end_date: scheduleForm.end_date || null, created_by: user.id,
    });
    if (error) return toast.error(error.message);
    toast.success('Recurring service schedule saved'); setScheduleOpen(false);
    setScheduleForm({ site_id: '', service_description: '', frequency: '', interval_count: '1', visits_per_cycle: '1', weekday: '', preferred_time: '', start_date: '', end_date: '', notes: '' });
    await loadDetails(selected);
  };

  const addVisit = async () => {
    if (!selected || !user?.id || !visitForm.scheduled_date) return toast.error('Choose the planned service date.');
    if (visitForm.booking_id && visitForm.pest_job_id) return toast.error('Link either a cleaning booking or a pest-control job, not both.');
    const money = (value: string) => value.trim() === '' ? 0 : Number(value);
    const { error } = await db('service_contract_visits').insert({
      ...visitForm, contract_id: selected.id, site_id: visitForm.site_id || null,
      schedule_id: visitForm.schedule_id || null, booking_id: visitForm.booking_id || null,
      pest_job_id: visitForm.pest_job_id || null, fixed_staff_cost: money(visitForm.fixed_staff_cost),
      supplies_cost: money(visitForm.supplies_cost), transport_cost: money(visitForm.transport_cost),
      equipment_cost: money(visitForm.equipment_cost), other_cost: money(visitForm.other_cost),
      created_by: user.id,
    }).select('id').single();
    if (error) return toast.error(error.message);
    if (visitForm.booking_id) {
      const { error: linkError } = await db('bookings').update({ contract_id: selected.id, contract_site_id: visitForm.site_id || null }).eq('id', visitForm.booking_id);
      if (linkError) toast.error('Visit saved, but booking link failed: ' + linkError.message);
    }
    if (visitForm.pest_job_id) {
      const { error: linkError } = await db('pest_jobs').update({ contract_id: selected.id, contract_site_id: visitForm.site_id || null }).eq('id', visitForm.pest_job_id);
      if (linkError) toast.error('Visit saved, but pest-control job link failed: ' + linkError.message);
    }
    toast.success('Contract visit recorded');
    setVisitOpen(false);
    setVisitForm({ site_id: '', schedule_id: '', booking_id: '', pest_job_id: '', scheduled_date: today, fixed_staff_cost: '', supplies_cost: '', transport_cost: '', equipment_cost: '', other_cost: '', notes: '' });
    await loadDetails(selected);
  };

  const updateVisitStatus = async (visit: Row, status: string) => {
    const { error } = await db('service_contract_visits').update({
      status,
      completed_at: status === 'completed' ? new Date().toISOString() : null,
      updated_at: new Date().toISOString(),
    }).eq('id', visit.id);
    if (error) return toast.error(error.message);
    if (selected) await loadDetails(selected);
  };

  const linkInvoice = async () => {
    if (!selected || !invoiceForm.invoice_id) return toast.error('Choose an invoice to link.');
    const { error } = await db('invoices').update({
      contract_id: selected.id, contract_site_id: invoiceForm.site_id || null,
    }).eq('id', invoiceForm.invoice_id).eq('client_id', selected.client_id);
    if (error) return toast.error(error.message);
    toast.success('Invoice linked to contract; existing payment and ledger records are unchanged.');
    setInvoiceOpen(false); setInvoiceForm({ invoice_id: '', site_id: '' }); await loadDetails(selected);
  };

  const decideContract = async (decision: 'approved' | 'rejected') => {
    if (!selected) return;
    const note = decision === 'rejected' ? window.prompt('Reason for rejecting this contract?') : null;
    if (decision === 'rejected' && !note?.trim()) return toast.error('A rejection reason is required.');
    setBusy(true);
    const { error } = await (supabase as any).rpc('commercial_contract_decide', {
      p_contract_id: selected.id, p_decision: decision, p_note: note,
    });
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success(decision === 'approved' ? 'Contract approved and activated' : 'Contract returned for correction');
    await loadContracts();
  };



  const openParticulars = (record: Row) => {
    setParticularsForm({ ...(record.agreement_particulars || {}) });
    setParticularsOpen(true);
  };

  const saveParticulars = async () => {
    if (!selected) return;
    setBusy(true);
    const cleaned = Object.fromEntries(AGREEMENT_PARTICULAR_FIELDS.map(({ key }) => [key, String(particularsForm[key] ?? '').trim()]));
    const { error } = await db('service_contracts').update({ agreement_particulars: cleaned, updated_at: new Date().toISOString() }).eq('id', selected.id);
    setBusy(false);
    if (error) return toast.error('Could not save agreement particulars: ' + error.message);
    setContracts((current) => current.map((item) => item.id === selected.id ? { ...item, agreement_particulars: cleaned } : item));
    setParticularsOpen(false);
    toast.success('Agreement particulars saved. The PDF will use these saved values.');
  };

  const buildContractPdf = (record: Row) => {
    if (!settings) { toast.error('Company document settings are still loading. Try again in a moment.'); return null; }
    return drawContractPdf(record, settings, sites.filter((site) => site.contract_id === record.id), schedules.filter((schedule) => schedule.contract_id === record.id));
  };

  const downloadContractPdf = (record: Row) => {
    const pdf = buildContractPdf(record);
    if (!pdf) return;
    pdf.save(String(record.contract_number || 'commercial-contract') + '.pdf');
  };

  const viewContractPdf = (record: Row) => {
    const pdf = buildContractPdf(record);
    if (!pdf) return;
    const blobUrl = URL.createObjectURL(pdf.output('blob'));
    const opened = window.open(blobUrl, '_blank');
    if (!opened) {
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = String(record.contract_number || 'commercial-contract') + '.pdf';
      link.click();
      toast.info('Your browser blocked the PDF preview, so the file was downloaded instead.');
    }
    window.setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
  };

  const shareContractWhatsApp = (record: Row) => {
    if (!record.billing_phone) return toast.error('Add the client billing phone before sharing.');
    downloadContractPdf(record);
    const phone = String(record.billing_phone).replace(/\s+/g, '').replace(/^0/, '254').replace(/^\+/, '');
    const message = encodeURIComponent(
      'Hello ' + (record.billing_contact_name || record.company_legal_name) +
      ', please find the commercial service contract ' + record.contract_number +
      ' from Concept Cleaning Services. The contract PDF has been downloaded; please attach it to this WhatsApp message before sending. This document remains subject to the existing approval and signing process.'
    );
    window.open('https://wa.me/' + phone + '?text=' + message, '_blank');
  };

  const shareContractEmail = (record: Row) => {
    if (!record.billing_email) return toast.error('Add the client billing email before sharing.');
    if (!settings) return toast.error('Company document settings are still loading.');
    downloadContractPdf(record);
    const subject = encodeURIComponent('Commercial Service Contract ' + record.contract_number + ' - Concept Cleaning Services');
    const body = encodeURIComponent(
      'Dear ' + (record.billing_contact_name || record.company_legal_name) +
      ',\n\nPlease find our commercial service contract attached. The PDF has been downloaded; kindly attach it to this email before sending.\n\nPlease note that this document remains subject to the existing approval and formal signing process.\n\nKind regards,\n' +
      (settings.general.company_name || 'Concept Cleaning Services') + '\n' + (settings.general.phone || '')
    );
    window.location.href = 'mailto:' + record.billing_email + '?subject=' + subject + '&body=' + body;
  };

  const statusBadge = (status: string) => <Badge variant={status === 'active' || status === 'approved' || status === 'completed' ? 'default' : status === 'rejected' || status === 'terminated' ? 'destructive' : 'secondary'}>{String(status || 'unknown').replaceAll('_', ' ')}</Badge>;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div><p className="text-xs text-muted-foreground">Commercial operations</p><h1 className="text-2xl font-bold tracking-tight">Commercial Contracts</h1><p className="mt-1 max-w-3xl text-sm text-muted-foreground">Manage company agreements, service locations, recurring cleaning schedules, visits, billing links and direct contract costs.</p></div>
        <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={loadContracts}><RefreshCw className="mr-2 h-4 w-4" />Refresh</Button><Button onClick={() => setContractOpen(true)}><Plus className="mr-2 h-4 w-4" />New contract</Button></div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Card><CardContent className="flex items-center gap-3 p-4"><Building2 className="h-5 w-5 text-primary" /><div><p className="text-xs text-muted-foreground">Company contracts</p><p className="text-xl font-semibold">{contracts.length}</p></div></CardContent></Card>
        <Card><CardContent className="flex items-center gap-3 p-4"><FileText className="h-5 w-5 text-primary" /><div><p className="text-xs text-muted-foreground">Invoiced on selected contract</p><p className="text-lg font-semibold">{kes(invoiced)}</p></div></CardContent></Card>
        <Card><CardContent className="flex items-center gap-3 p-4"><Wallet className="h-5 w-5 text-primary" /><div><p className="text-xs text-muted-foreground">Approved collections</p><p className="text-lg font-semibold">{kes(collected)}</p></div></CardContent></Card>
        <Card><CardContent className="flex items-center gap-3 p-4"><CalendarDays className="h-5 w-5 text-primary" /><div><p className="text-xs text-muted-foreground">Direct visit costs</p><p className="text-lg font-semibold">{kes(directCosts)}</p></div></CardContent></Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(260px,0.8fr)_minmax(0,2fr)]">
        <Card><CardHeader><CardTitle className="text-base">Contracts</CardTitle></CardHeader><CardContent className="space-y-2">
          {loading ? <p className="text-sm text-muted-foreground">Loading contracts…</p> : contracts.length === 0 ? <p className="text-sm text-muted-foreground">No commercial contracts yet. Create the first company agreement.</p> : contracts.map((item) => {
            const company = clients.find((entry) => entry.id === item.client_id);
            return <button key={item.id} type="button" onClick={() => setSelectedId(item.id)} className={`w-full rounded-lg border p-3 text-left transition-colors ${selectedId === item.id ? 'border-primary bg-primary/5' : 'hover:bg-muted/50'}`}>
              <div className="flex items-start justify-between gap-2"><span className="font-semibold">{item.company_legal_name}</span>{statusBadge(item.approval_status)}</div>
              <p className="mt-1 text-xs text-muted-foreground">{item.contract_number} · {company?.full_name || 'Linked company client'}</p>
              <p className="mt-1 text-xs text-muted-foreground">{item.start_date}{item.end_date ? ' — ' + item.end_date : ' — ongoing'}</p>
            </button>;
          })}
        </CardContent></Card>

        <div className="min-w-0 space-y-4">
          {!selected ? <Card><CardContent className="p-8 text-center text-sm text-muted-foreground">Select a contract to view its operations and financial performance.</CardContent></Card> : <>
            <Card><CardHeader><div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"><div><CardTitle>{selected.company_legal_name}</CardTitle><p className="mt-1 text-xs text-muted-foreground">{selected.contract_number} · {selected.pricing_model.replaceAll('_', ' ')} · {selected.billing_frequency}</p></div><div className="flex flex-wrap items-center gap-2">{statusBadge(selected.status)}{statusBadge(selected.approval_status)}{selected.approval_status === 'pending_approval' && <><Button size="sm" disabled={busy} onClick={() => decideContract('approved')}><CheckCircle2 className="mr-1 h-4 w-4" />Approve</Button><Button size="sm" variant="destructive" disabled={busy} onClick={() => decideContract('rejected')}>Reject</Button></>}</div></div></CardHeader><CardContent className="flex flex-wrap gap-2 pt-0"><Button size="sm" variant="outline" onClick={() => openParticulars(selected)}><FileText className="mr-1 h-4 w-4" />Edit agreement particulars</Button><Button size="sm" variant="outline" onClick={() => viewContractPdf(selected)}><Eye className="mr-1 h-4 w-4" />View PDF</Button><Button size="sm" variant="outline" onClick={() => downloadContractPdf(selected)}><Download className="mr-1 h-4 w-4" />Download PDF</Button><Button size="sm" variant="outline" onClick={() => shareContractWhatsApp(selected)}><MessageCircle className="mr-1 h-4 w-4" />WhatsApp</Button><Button size="sm" variant="outline" onClick={() => shareContractEmail(selected)}><Mail className="mr-1 h-4 w-4" />Email</Button></CardContent>
              <CardContent className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <div><p className="text-xs text-muted-foreground">Invoiced</p><p className="text-lg font-semibold">{kes(invoiced)}</p></div>
                <div><p className="text-xs text-muted-foreground">Collected (approved payments)</p><p className="text-lg font-semibold">{kes(collected)}</p></div>
                <div><p className="text-xs text-muted-foreground">Outstanding</p><p className="text-lg font-semibold">{kes(outstanding)}</p></div>
                <div><p className="text-xs text-muted-foreground">Gross contribution*</p><p className="text-lg font-semibold">{kes(margin)}</p></div>
                <p className="text-xs text-muted-foreground sm:col-span-2 xl:col-span-4">*Invoiced value less recorded direct visit costs. Collections are shown separately; this is not a cash-basis profit calculation.</p>
              </CardContent></Card>

            <Card><CardHeader><div className="flex flex-wrap items-center justify-between gap-2"><CardTitle className="text-base">Service locations</CardTitle><Button size="sm" onClick={() => setSiteOpen(true)}><Plus className="mr-1 h-4 w-4" />Add location</Button></div></CardHeader><CardContent className="overflow-x-auto">
              <Table><TableHeader><TableRow><TableHead>Location</TableHead><TableHead>Address</TableHead><TableHead>Contact</TableHead><TableHead className="text-right">Area (m²)</TableHead></TableRow></TableHeader><TableBody>{sites.map((site) => <TableRow key={site.id}><TableCell className="font-medium">{site.site_name}</TableCell><TableCell>{site.address}</TableCell><TableCell>{site.contact_name || '—'}<span className="block text-xs text-muted-foreground">{site.contact_phone || ''}</span></TableCell><TableCell className="text-right">{site.area_sqm ?? '—'}</TableCell></TableRow>)}{sites.length === 0 && <TableRow><TableCell colSpan={4} className="text-center text-muted-foreground">No service locations added.</TableCell></TableRow>}</TableBody></Table>
            </CardContent></Card>

            <Card><CardHeader><div className="flex flex-wrap items-center justify-between gap-2"><CardTitle className="text-base">Recurring service schedules</CardTitle><Button size="sm" onClick={() => setScheduleOpen(true)}><Plus className="mr-1 h-4 w-4" />Add schedule</Button></div></CardHeader><CardContent className="overflow-x-auto">
              <Table><TableHeader><TableRow><TableHead>Service</TableHead><TableHead>Location</TableHead><TableHead>Frequency</TableHead><TableHead>Visits / cycle</TableHead><TableHead>Period</TableHead><TableHead>Status</TableHead></TableRow></TableHeader><TableBody>{schedules.map((item) => <TableRow key={item.id}><TableCell>{item.service_description}</TableCell><TableCell>{sites.find((site) => site.id === item.site_id)?.site_name || 'All sites'}</TableCell><TableCell className="capitalize">{item.frequency}</TableCell><TableCell>{item.visits_per_cycle}</TableCell><TableCell>{item.start_date}{item.end_date ? ' — ' + item.end_date : ''}</TableCell><TableCell>{statusBadge(item.status)}</TableCell></TableRow>)}{schedules.length === 0 && <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground">No recurring schedules configured.</TableCell></TableRow>}</TableBody></Table>
            </CardContent></Card>

            <Card><CardHeader><div className="flex flex-wrap items-center justify-between gap-2"><CardTitle className="text-base">Service visits & fixed costing</CardTitle><Button size="sm" onClick={() => setVisitOpen(true)}><Plus className="mr-1 h-4 w-4" />Record visit</Button></div></CardHeader><CardContent className="overflow-x-auto">
              <Table><TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Location</TableHead><TableHead>Linked job</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Staff</TableHead><TableHead className="text-right">Other direct costs</TableHead><TableHead className="text-right">Total cost</TableHead></TableRow></TableHeader><TableBody>{visits.map((item) => <TableRow key={item.id}><TableCell>{item.scheduled_date}</TableCell><TableCell>{sites.find((site) => site.id === item.site_id)?.site_name || '—'}</TableCell><TableCell>{item.booking_id ? 'Cleaning booking' : item.pest_job_id ? 'Pest-control job' : 'Standalone visit'}</TableCell><TableCell><Select value={item.status} onValueChange={(value) => updateVisitStatus(item, value)}><SelectTrigger className="h-8 w-32"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="scheduled">Scheduled</SelectItem><SelectItem value="completed">Completed</SelectItem><SelectItem value="missed">Missed</SelectItem><SelectItem value="cancelled">Cancelled</SelectItem></SelectContent></Select></TableCell><TableCell className="text-right">{kes(item.fixed_staff_cost)}</TableCell><TableCell className="text-right">{kes(Number(item.supplies_cost || 0) + Number(item.transport_cost || 0) + Number(item.equipment_cost || 0) + Number(item.other_cost || 0))}</TableCell><TableCell className="text-right font-semibold">{kes(item.total_direct_cost)}</TableCell></TableRow>)}{visits.length === 0 && <TableRow><TableCell colSpan={7} className="text-center text-muted-foreground">No visits recorded yet.</TableCell></TableRow>}</TableBody></Table>
            </CardContent></Card>

            <Card><CardHeader><div className="flex flex-wrap items-center justify-between gap-2"><CardTitle className="text-base">Contract invoices</CardTitle><Button size="sm" variant="outline" onClick={() => setInvoiceOpen(true)}><Plus className="mr-1 h-4 w-4" />Link existing invoice</Button></div></CardHeader><CardContent className="overflow-x-auto">
              <Table><TableHeader><TableRow><TableHead>Invoice</TableHead><TableHead>Date</TableHead><TableHead>Due date</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Amount</TableHead></TableRow></TableHeader><TableBody>{contractInvoices.map((item) => <TableRow key={item.id}><TableCell className="font-medium">{item.invoice_number}</TableCell><TableCell>{item.date}</TableCell><TableCell>{item.due_date || '—'}</TableCell><TableCell>{statusBadge(item.payment_status)}</TableCell><TableCell className="text-right">{kes(item.amount)}</TableCell></TableRow>)}{contractInvoices.length === 0 && <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground">No invoices linked. Link invoices created for this company client.</TableCell></TableRow>}</TableBody></Table>
            </CardContent></Card>
          </>}
        </div>
      </div>

      <Dialog open={contractOpen} onOpenChange={setContractOpen}><DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto"><DialogHeader><DialogTitle>Create commercial service contract</DialogTitle></DialogHeader><div className="rounded-md border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">{contractDraft.hasRecovery ? 'Recovered unfinished contract draft. ' : 'Unfinished contract details are saved automatically on this device. '}{contractDraft.saveState === 'saving' ? 'Saving…' : contractDraft.saveState === 'saved' ? 'Saved.' : ''}{contractDraft.hasRecovery && <Button type="button" variant="link" size="sm" className="h-auto p-0 ml-2" onClick={contractDraft.discardRecovery}>Discard draft</Button>}</div><div className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2"><Label>Existing company client</Label><Select value={contractForm.client_id} onValueChange={(value) => { const item = clients.find((entry) => entry.id === value); setContractForm((form) => ({ ...form, client_id: value, company_legal_name: item?.full_name || form.company_legal_name, billing_email: item?.email || form.billing_email, billing_phone: item?.phone || form.billing_phone })); }}><SelectTrigger><SelectValue placeholder="Select company client from CRM" /></SelectTrigger><SelectContent>{clients.map((item) => <SelectItem key={item.id} value={item.id}>{item.full_name} · {item.phone}</SelectItem>)}</SelectContent></Select></div>
        <div><Label>Company legal name</Label><Input value={contractForm.company_legal_name} onChange={(e) => setContractForm((f) => ({ ...f, company_legal_name: e.target.value }))} /></div>
        <div><Label>Company registration number</Label><Input value={contractForm.company_registration_number} onChange={(e) => setContractForm((f) => ({ ...f, company_registration_number: e.target.value }))} /></div>
        <div><Label>Billing contact</Label><Input value={contractForm.billing_contact_name} onChange={(e) => setContractForm((f) => ({ ...f, billing_contact_name: e.target.value }))} /></div>
        <div><Label>Billing email</Label><Input type="email" value={contractForm.billing_email} onChange={(e) => setContractForm((f) => ({ ...f, billing_email: e.target.value }))} /></div>
        <div><Label>Billing phone</Label><Input value={contractForm.billing_phone} onChange={(e) => setContractForm((f) => ({ ...f, billing_phone: e.target.value }))} /></div>
        <div><Label>Billing address</Label><Input value={contractForm.billing_address} onChange={(e) => setContractForm((f) => ({ ...f, billing_address: e.target.value }))} /></div>
        <div className="sm:col-span-2"><Label>Contract scope / services</Label><Textarea value={contractForm.scope_of_work} onChange={(e) => setContractForm((f) => ({ ...f, scope_of_work: e.target.value }))} /></div>
        <div><Label>Pricing method</Label><Select value={contractForm.pricing_model} onValueChange={(value) => setContractForm((f) => ({ ...f, pricing_model: value }))}><SelectTrigger><SelectValue placeholder="Choose pricing method" /></SelectTrigger><SelectContent><SelectItem value="fixed_monthly">Fixed monthly retainer</SelectItem><SelectItem value="per_visit">Per cleaning visit</SelectItem><SelectItem value="per_sqm">Per square metre</SelectItem><SelectItem value="hybrid">Hybrid pricing</SelectItem></SelectContent></Select></div>
        <div><Label>Billing frequency</Label><Select value={contractForm.billing_frequency} onValueChange={(value) => setContractForm((f) => ({ ...f, billing_frequency: value }))}><SelectTrigger><SelectValue placeholder="Choose billing frequency" /></SelectTrigger><SelectContent><SelectItem value="per_visit">Per visit</SelectItem><SelectItem value="weekly">Weekly</SelectItem><SelectItem value="monthly">Monthly</SelectItem><SelectItem value="quarterly">Quarterly</SelectItem><SelectItem value="annually">Annually</SelectItem></SelectContent></Select></div>
        {contractForm.pricing_model === 'fixed_monthly' && <div><Label>Monthly retainer (KES)</Label><Input type="number" min="0" value={contractForm.fixed_monthly_fee} onChange={(e) => setContractForm((f) => ({ ...f, fixed_monthly_fee: e.target.value }))} /></div>}
        {contractForm.pricing_model === 'per_visit' && <div><Label>Rate per visit (KES)</Label><Input type="number" min="0" value={contractForm.per_visit_rate} onChange={(e) => setContractForm((f) => ({ ...f, per_visit_rate: e.target.value }))} /></div>}
        {contractForm.pricing_model === 'per_sqm' && <div><Label>Rate per m² (KES)</Label><Input type="number" min="0" value={contractForm.per_sqm_rate} onChange={(e) => setContractForm((f) => ({ ...f, per_sqm_rate: e.target.value }))} /></div>}
        {contractForm.pricing_model === 'hybrid' && <><div><Label>Fixed component (KES)</Label><Input type="number" min="0" value={contractForm.hybrid_fixed_fee} onChange={(e) => setContractForm((f) => ({ ...f, hybrid_fixed_fee: e.target.value }))} /></div><div><Label>Per-visit component (KES)</Label><Input type="number" min="0" value={contractForm.hybrid_visit_rate} onChange={(e) => setContractForm((f) => ({ ...f, hybrid_visit_rate: e.target.value }))} /></div><div><Label>Per-m² component (KES)</Label><Input type="number" min="0" value={contractForm.hybrid_per_sqm_rate} onChange={(e) => setContractForm((f) => ({ ...f, hybrid_per_sqm_rate: e.target.value }))} /></div></>}
        <div><Label>Payment terms (days, optional)</Label><Input type="number" min="0" value={contractForm.payment_terms_days} onChange={(e) => setContractForm((f) => ({ ...f, payment_terms_days: e.target.value }))} placeholder="Leave blank if not agreed" /></div>
        <div><Label>Renewal notice (days, optional)</Label><Input type="number" min="0" value={contractForm.renewal_notice_days} onChange={(e) => setContractForm((f) => ({ ...f, renewal_notice_days: e.target.value }))} /></div>
        <div><Label>Start date</Label><Input type="date" value={contractForm.start_date} onChange={(e) => setContractForm((f) => ({ ...f, start_date: e.target.value }))} /></div>
        <div><Label>End date (optional)</Label><Input type="date" value={contractForm.end_date} onChange={(e) => setContractForm((f) => ({ ...f, end_date: e.target.value }))} /></div>
      </div><p className="text-xs text-muted-foreground">New contracts require independent approval before activation. VAT is not charged. Prices and terms are entered only when agreed with the company.</p><DialogFooter><Button variant="outline" onClick={() => setContractOpen(false)}>Cancel</Button><Button disabled={busy} onClick={createContract}>Submit for approval</Button></DialogFooter></DialogContent></Dialog>


      <Dialog open={particularsOpen} onOpenChange={setParticularsOpen}><DialogContent className="max-h-[92vh] max-w-4xl overflow-y-auto"><DialogHeader><DialogTitle>Edit agreement particulars</DialogTitle></DialogHeader><p className="text-sm text-muted-foreground">Complete the client, provider, commercial, service-level, pricing and signature details here. These values are saved against this contract and inserted into the agreement PDF. Leave a field blank only if it is genuinely not applicable; unresolved template fields remain visible in the PDF.</p><div className="grid gap-3 sm:grid-cols-2">{AGREEMENT_PARTICULAR_FIELDS.map(({ key, label }) => <div key={key} className={['premises_address','staffing_summary','equipment_summary','exclusions','service_hours','tasks_1','tasks_2','tasks_3','tasks_4','tasks_5'].includes(key) ? 'sm:col-span-2' : ''}><Label>{label}</Label>{['premises_address','staffing_summary','equipment_summary','exclusions','service_hours','tasks_1','tasks_2','tasks_3','tasks_4','tasks_5'].includes(key) ? <Textarea rows={2} value={particularsForm[key] || ''} onChange={(e) => setParticularsForm((current) => ({ ...current, [key]: e.target.value }))} /> : <Input value={particularsForm[key] || ''} onChange={(e) => setParticularsForm((current) => ({ ...current, [key]: e.target.value }))} />}</div>)}</div><DialogFooter><Button variant="outline" onClick={() => setParticularsOpen(false)}>Cancel</Button><Button disabled={busy} onClick={saveParticulars}>Save particulars</Button></DialogFooter></DialogContent></Dialog>

      <Dialog open={siteOpen} onOpenChange={setSiteOpen}><DialogContent><DialogHeader><DialogTitle>Add service location</DialogTitle></DialogHeader><div className="space-y-3"><div><Label>Site / building name</Label><Input value={siteForm.site_name} onChange={(e) => setSiteForm((f) => ({ ...f, site_name: e.target.value }))} /></div><div><Label>Physical address</Label><Input value={siteForm.address} onChange={(e) => setSiteForm((f) => ({ ...f, address: e.target.value }))} /></div><div className="grid grid-cols-2 gap-2"><div><Label>Site contact</Label><Input value={siteForm.contact_name} onChange={(e) => setSiteForm((f) => ({ ...f, contact_name: e.target.value }))} /></div><div><Label>Contact phone</Label><Input value={siteForm.contact_phone} onChange={(e) => setSiteForm((f) => ({ ...f, contact_phone: e.target.value }))} /></div></div><div><Label>Area (m², optional)</Label><Input type="number" min="0" value={siteForm.area_sqm} onChange={(e) => setSiteForm((f) => ({ ...f, area_sqm: e.target.value }))} /></div><div><Label>Notes</Label><Textarea value={siteForm.notes} onChange={(e) => setSiteForm((f) => ({ ...f, notes: e.target.value }))} /></div></div><DialogFooter><Button variant="outline" onClick={() => setSiteOpen(false)}>Cancel</Button><Button onClick={addSite}>Save location</Button></DialogFooter></DialogContent></Dialog>

      <Dialog open={scheduleOpen} onOpenChange={setScheduleOpen}><DialogContent className="max-h-[90vh] overflow-y-auto"><DialogHeader><DialogTitle>Create recurring service schedule</DialogTitle></DialogHeader><div className="space-y-3"><div><Label>Service description</Label><Input value={scheduleForm.service_description} onChange={(e) => setScheduleForm((f) => ({ ...f, service_description: e.target.value }))} placeholder="e.g. Daily office cleaning" /></div><div><Label>Service location</Label><Select value={scheduleForm.site_id || 'all'} onValueChange={(v) => setScheduleForm((f) => ({ ...f, site_id: v === 'all' ? '' : v }))}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All contract sites</SelectItem>{sites.map((site) => <SelectItem key={site.id} value={site.id}>{site.site_name}</SelectItem>)}</SelectContent></Select></div><div className="grid grid-cols-2 gap-2"><div><Label>Frequency</Label><Select value={scheduleForm.frequency} onValueChange={(v) => setScheduleForm((f) => ({ ...f, frequency: v }))}><SelectTrigger><SelectValue placeholder="Choose visit frequency" /></SelectTrigger><SelectContent>{['daily','weekly','biweekly','monthly','quarterly','custom'].map((v) => <SelectItem key={v} value={v}>{v}</SelectItem>)}</SelectContent></Select></div><div><Label>Interval</Label><Input type="number" min="1" value={scheduleForm.interval_count} onChange={(e) => setScheduleForm((f) => ({ ...f, interval_count: e.target.value }))} /></div><div><Label>Visits per cycle</Label><Input type="number" min="1" value={scheduleForm.visits_per_cycle} onChange={(e) => setScheduleForm((f) => ({ ...f, visits_per_cycle: e.target.value }))} /></div><div><Label>Weekday (0 Sun–6 Sat)</Label><Input type="number" min="0" max="6" value={scheduleForm.weekday} onChange={(e) => setScheduleForm((f) => ({ ...f, weekday: e.target.value }))} /></div><div><Label>Preferred time</Label><Input value={scheduleForm.preferred_time} onChange={(e) => setScheduleForm((f) => ({ ...f, preferred_time: e.target.value }))} placeholder="Optional" /></div><div><Label>Start date</Label><Input type="date" value={scheduleForm.start_date} onChange={(e) => setScheduleForm((f) => ({ ...f, start_date: e.target.value }))} /></div><div><Label>End date</Label><Input type="date" value={scheduleForm.end_date} onChange={(e) => setScheduleForm((f) => ({ ...f, end_date: e.target.value }))} /></div></div><div><Label>Notes</Label><Textarea value={scheduleForm.notes} onChange={(e) => setScheduleForm((f) => ({ ...f, notes: e.target.value }))} /></div></div><p className="text-xs text-muted-foreground">This stores the recurring schedule definition. Individual visits are recorded separately so actual completion and costs remain auditable.</p><DialogFooter><Button variant="outline" onClick={() => setScheduleOpen(false)}>Cancel</Button><Button onClick={addSchedule}>Save schedule</Button></DialogFooter></DialogContent></Dialog>

      <Dialog open={visitOpen} onOpenChange={setVisitOpen}><DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto"><DialogHeader><DialogTitle>Record contract service visit</DialogTitle></DialogHeader><div className="grid gap-3 sm:grid-cols-2"><div><Label>Scheduled date</Label><Input type="date" value={visitForm.scheduled_date} onChange={(e) => setVisitForm((f) => ({ ...f, scheduled_date: e.target.value }))} /></div><div><Label>Location</Label><Select value={visitForm.site_id || 'none'} onValueChange={(v) => setVisitForm((f) => ({ ...f, site_id: v === 'none' ? '' : v }))}><SelectTrigger><SelectValue placeholder="Choose site" /></SelectTrigger><SelectContent><SelectItem value="none">Not specified</SelectItem>{sites.map((site) => <SelectItem key={site.id} value={site.id}>{site.site_name}</SelectItem>)}</SelectContent></Select></div><div className="sm:col-span-2"><Label>Recurring schedule (optional)</Label><Select value={visitForm.schedule_id || 'none'} onValueChange={(v) => setVisitForm((f) => ({ ...f, schedule_id: v === 'none' ? '' : v }))}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="none">Ad-hoc visit</SelectItem>{schedules.map((item) => <SelectItem key={item.id} value={item.id}>{item.service_description}</SelectItem>)}</SelectContent></Select></div><div><Label>Link cleaning booking (optional)</Label><Select value={visitForm.booking_id || 'none'} onValueChange={(v) => setVisitForm((f) => ({ ...f, booking_id: v === 'none' ? '' : v, pest_job_id: '' }))}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="none">No booking</SelectItem>{bookings.filter((item) => !item.contract_id || item.contract_id === selectedId).map((item) => <SelectItem key={item.id} value={item.id}>{item.booking_code || item.id.slice(0,8)} · {item.service_date} · {item.location}</SelectItem>)}</SelectContent></Select></div><div><Label>Link pest-control job (optional)</Label><Select value={visitForm.pest_job_id || 'none'} onValueChange={(v) => setVisitForm((f) => ({ ...f, pest_job_id: v === 'none' ? '' : v, booking_id: '' }))}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="none">No pest job</SelectItem>{pestJobs.filter((item) => !item.contract_id || item.contract_id === selectedId).map((item) => <SelectItem key={item.id} value={item.id}>{item.job_number || item.id.slice(0,8)} · {item.service_date} · {item.pest_type || 'Pest control'}</SelectItem>)}</SelectContent></Select></div><div><Label>Fixed staff cost (KES)</Label><Input type="number" min="0" value={visitForm.fixed_staff_cost} onChange={(e) => setVisitForm((f) => ({ ...f, fixed_staff_cost: e.target.value }))} /></div><div><Label>Supplies cost (KES)</Label><Input type="number" min="0" value={visitForm.supplies_cost} onChange={(e) => setVisitForm((f) => ({ ...f, supplies_cost: e.target.value }))} /></div><div><Label>Transport cost (KES)</Label><Input type="number" min="0" value={visitForm.transport_cost} onChange={(e) => setVisitForm((f) => ({ ...f, transport_cost: e.target.value }))} /></div><div><Label>Equipment cost (KES)</Label><Input type="number" min="0" value={visitForm.equipment_cost} onChange={(e) => setVisitForm((f) => ({ ...f, equipment_cost: e.target.value }))} /></div><div><Label>Other direct cost (KES)</Label><Input type="number" min="0" value={visitForm.other_cost} onChange={(e) => setVisitForm((f) => ({ ...f, other_cost: e.target.value }))} /></div><div className="sm:col-span-2"><Label>Visit notes</Label><Textarea value={visitForm.notes} onChange={(e) => setVisitForm((f) => ({ ...f, notes: e.target.value }))} /></div></div><p className="text-xs text-muted-foreground">Staff cost is entered as a fixed amount per visit. These cost allocations support contract profitability analysis and do not create or duplicate payroll or ledger entries.</p><DialogFooter><Button variant="outline" onClick={() => setVisitOpen(false)}>Cancel</Button><Button onClick={addVisit}>Save visit</Button></DialogFooter></DialogContent></Dialog>

      <Dialog open={invoiceOpen} onOpenChange={setInvoiceOpen}><DialogContent><DialogHeader><DialogTitle>Link an existing company invoice</DialogTitle></DialogHeader><div className="space-y-3"><div><Label>Invoice</Label><Select value={invoiceForm.invoice_id} onValueChange={(v) => setInvoiceForm((f) => ({ ...f, invoice_id: v }))}><SelectTrigger><SelectValue placeholder="Choose an unlinked invoice" /></SelectTrigger><SelectContent>{clientInvoices.filter((item) => !item.contract_id || item.contract_id === selectedId).map((item) => <SelectItem key={item.id} value={item.id}>{item.invoice_number} · {item.date} · {kes(item.amount)}</SelectItem>)}</SelectContent></Select></div><div><Label>Service location (optional)</Label><Select value={invoiceForm.site_id || 'none'} onValueChange={(v) => setInvoiceForm((f) => ({ ...f, site_id: v === 'none' ? '' : v }))}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="none">Not specified</SelectItem>{sites.map((site) => <SelectItem key={site.id} value={site.id}>{site.site_name}</SelectItem>)}</SelectContent></Select></div></div><DialogFooter><Button variant="outline" onClick={() => setInvoiceOpen(false)}>Cancel</Button><Button onClick={linkInvoice}>Link invoice</Button></DialogFooter></DialogContent></Dialog>
    </div>
  );
}
