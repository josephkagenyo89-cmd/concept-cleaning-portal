export const EMPLOYMENT_TEMPLATE_VERSION = 'CCS-EMPLOYMENT-V1';

export type EmploymentTemplateData = Record<string, string>;

const agreementTemplate = `CONTRACT OF EMPLOYMENT

This Contract of Employment is made on this {{agreement_date}} day of {{agreement_month}}, {{agreement_year}}

BETWEEN:

CONCEPT CLEANING SERVICES, of P.O. Box {{employer_pobox}}, {{employer_town}}, Kenya (the "Employer");

AND

{{employee_full_name}}, holder of National ID No. {{employee_id_number}}, of P.O. Box {{employee_pobox}}, {{employee_town}}, Kenya (the "Employee").

The Employer and the Employee are each a "Party" and together the "Parties".

1. PARTICULARS OF EMPLOYMENT (SECTION 10, EMPLOYMENT ACT, 2007)

1.1 Employee details
Name: {{employee_full_name}}
Age: {{employee_age}}
Sex: {{employee_sex}}
Permanent address: {{employee_permanent_address}}

1.2 Employer: Concept Cleaning Services, {{employer_address}}

1.3 Job title / description: {{job_title}} — the Employee shall perform cleaning and related duties as set out in Schedule A (Job Description).

1.4 Date of commencement of employment: {{start_date}}

1.5 Form and duration of contract: {{contract_type}} for a period of {{contract_duration}}, commencing on {{start_date}} and ending on {{end_date}} (if fixed-term).

1.6 Place of work: The Employee's principal place of work shall be {{principal_work_location}}. The Employer may assign the Employee to any of its client premises within {{work_region}} as reasonably required by the Employer's operations. The Employee shall not be required to relocate outside {{work_region}} without the Employee's written consent.

1.7 Hours of work: {{working_hours}}, with a mandatory rest day of {{rest_day}} each week. Normal working hours shall not exceed 52 hours per week.

1.8 Remuneration:
Basic monthly wage: KES {{basic_salary}}
Housing allowance (where applicable): KES {{housing_allowance}}
Other allowances (if any): KES {{other_allowances}}
Gross monthly remuneration: KES {{gross_salary}}

The Employee's wage shall not be less than the statutory minimum wage applicable to the Employee's category and work location under the Regulation of Wages (General) (Amendment) Order, 2026, currently KES 18,047.40 per month for a general labourer in major cities (Nairobi, Mombasa, Kisumu, Nakuru and Eldoret). Where a different category or location applies, the applicable statutory minimum shall apply.

1.9 Method and interval of payment: Remuneration shall be paid by {{payment_method}} on or before the {{payment_day}} day of each month, subject to statutory deductions.

1.10 Date continuous employment began: {{continuous_employment_date}} (taking into account any prior employment with the Employer that counts towards continuous service).

1.11 Benefits: The Employee shall be entitled to the statutory benefits set out in this Contract, including annual leave, sick leave, maternity/paternity leave where applicable, and the statutory pension, health and housing contributions described in Clause 3.

2. JOB DESCRIPTION AND DUTIES

2.1 The Employee shall diligently perform the cleaning duties set out in Schedule A, and such other reasonable duties as may be assigned by the Employer's supervisor from time to time.

2.2 The Employee shall:
(a) report for duty punctually at the times and locations notified by the Employer;
(b) wear the Employer's uniform and personal protective equipment (PPE) at all times while on duty;
(c) observe all site rules, health and safety instructions and security procedures at the Employer's premises and at client premises;
(d) maintain hygiene standards and handle cleaning chemicals in accordance with the manufacturer's instructions and the Employer's safety policy;
(e) report immediately to the supervisor any accident, injury, damage to client property, or maintenance defect noticed at the workplace;
(f) not operate any equipment for which the Employee has not been trained or authorised;
(g) treat clients, client staff and members of the public with courtesy and professionalism.

2.3 The Employee shall not, without the Employer's prior written consent, undertake any other employment or business that would conflict with the Employee's duties or working hours.

3. STATUTORY DEDUCTIONS AND CONTRIBUTIONS

3.1 The Employer shall deduct and remit the following statutory contributions from the Employee's gross remuneration, and shall make the employer's matching contributions where required by law:
(a) NSSF: 6% of the Employee's pensionable pay (employee contribution), matched by 6% from the Employer, on pay up to KES 108,000 per month;
(b) SHIF: 2.75% of gross pay (employee contribution), subject to a minimum of KES 300 per month;
(c) Affordable Housing Levy: 1.5% of gross pay (employee contribution), matched by 1.5% from the Employer;
(d) PAYE: income tax deducted in accordance with the prevailing tax bands and personal relief.

3.2 The Employer shall issue the Employee with a payslip showing gross pay, each deduction and the net pay for every pay period.

3.3 The Employer shall maintain records of all statutory contributions and shall provide the Employee with evidence of remittance on request.

4. WORK INJURY AND INSURANCE (WIBA)

4.1 The Employer shall obtain and maintain a Work Injury Benefits Act (WIBA) insurance policy covering the Employee for work-related injury and occupational disease, as required by Section 7 of WIBA.

4.2 The Employee shall report any work-related accident or injury to the supervisor immediately, and shall cooperate with the Employer in making any claim under the WIBA policy.

4.3 The existence of the WIBA policy does not diminish the Employer's statutory liability to the Employee under WIBA.

5. HOURS OF WORK, REST AND LEAVE

5.1 Weekly rest: The Employee shall be entitled to at least one paid rest day in every seven days.

5.2 Annual leave: After twelve consecutive months of service, the Employee shall be entitled to 21 working days of annual leave with full pay. Leave shall be taken at times agreed with the Employer, taking into account operational requirements.

5.3 Sick leave: After two consecutive months of service, the Employee shall be entitled, in each period of twelve consecutive months, to:
(a) 7 days' sick leave with full pay; and
(b) 7 days' sick leave with half pay,
subject to production of a certificate of incapacity signed by a qualified medical practitioner.

5.4 Maternity leave: A female Employee shall be entitled to three months' maternity leave with full pay, in accordance with the Employment Act.

5.5 Paternity leave: A male Employee shall be entitled to two weeks' paternity leave with full pay, in accordance with the Employment Act.

5.6 Public holidays: The Employee shall be entitled to all gazetted public holidays, or to payment in lieu where the Employee is required to work on a public holiday.

6. PROBATIONARY PERIOD

6.1 The Employee's employment shall be subject to a probationary period of {{probation_months}} months commencing on {{start_date}}.

6.2 The probationary period shall not exceed six months, but may be extended for a further period of not more than six months with the Employee's written agreement, provided the total probationary period does not exceed twelve months.

6.3 During the probationary period, either Party may terminate this Contract by giving not less than seven days' written notice, or by payment of seven days' wages in lieu of notice.

6.4 Upon satisfactory completion of the probationary period, the Employee shall be confirmed in the position in writing. If the Employee continues in employment after the probationary period without written confirmation or termination, the probationary period shall be deemed to have been satisfactorily completed.

7. TERMINATION OF EMPLOYMENT

7.1 After confirmation, or after the probationary period has ended, either Party may terminate this Contract by giving not less than 28 days' written notice where the Employee is paid monthly.

7.2 The Employer may pay the Employee one month's salary in lieu of notice instead of giving notice.

7.3 Summary dismissal: The Employer may dismiss the Employee without notice for any of the grounds set out in Section 44 of the Employment Act, including:
(a) gross misconduct or wilful neglect of duty;
(b) theft, fraud or dishonesty in connection with the Employer's property or a client's property;
(c) being intoxicated at the workplace;
(d) wilful failure to obey a lawful and reasonable instruction;
(e) absence from duty without lawful authority or reasonable excuse;
(f) conduct that endangers the safety or health of the Employee or others;
(g) conviction of a criminal offence that affects the employment relationship.

7.4 Before any termination for misconduct or poor performance, other than summary dismissal, the Employer shall follow a fair procedure, including giving the Employee written notice of the allegations and an opportunity to be heard, in accordance with Section 41 of the Employment Act.

7.5 On termination, the Employer shall pay the Employee all wages due, accrued leave pay and any other statutory terminal benefits, subject to lawful deductions.

8. DISCIPLINARY PROCEDURE

8.1 The Employer shall maintain a written disciplinary policy, a copy of which shall be provided to the Employee on commencement.

8.2 Disciplinary offences shall be categorised as minor, serious or gross misconduct. Minor offences may attract verbal or written warnings; serious offences may attract a final written warning; gross misconduct may result in summary dismissal under Clause 7.3.

8.3 The Employee shall be given an opportunity to respond to allegations before any disciplinary sanction, other than summary dismissal, is imposed.

9. CONFIDENTIALITY AND DATA PROTECTION

9.1 In the course of employment, the Employee may come into contact with confidential information and personal data of the Employer or its clients. The Employee shall:
(a) keep all such information strictly confidential and shall not disclose it to any person without the Employer's prior written consent;
(b) process personal data only as instructed by the Employer and only for the purpose of performing the Employee's duties;
(c) not copy, remove or misuse any client records, keys, access cards or data;
(d) return all property, keys, access cards, uniforms and records belonging to the Employer or its clients upon termination.

9.2 This Clause 9 survives termination of the Contract.

10. UNIFORM, EQUIPMENT AND PPE

10.1 The Employer shall provide the Employee with the uniform and PPE required for the Employee's duties. The Employee shall wear the uniform and PPE at all times while on duty and shall take reasonable care of them.

10.2 The Employee shall not use the Employer's equipment, chemicals or materials for any purpose other than the performance of the Employee's duties.

10.3 The Employee shall report any lost, damaged or defective equipment or PPE to the supervisor promptly.

11. GENERAL

11.1 Entire agreement: This Contract, including its Schedule, constitutes the entire agreement between the Parties relating to the Employee's employment and supersedes any prior oral or written understandings.

11.2 Variation: Any change to the terms of this Contract shall be made in consultation with the Employee and confirmed in writing, in accordance with Section 10(5) of the Employment Act.

11.3 Governing law: This Contract is governed by the laws of Kenya, including the Employment Act, 2007 and the Work Injury Benefits Act, 2007.

11.4 Dispute resolution: Any dispute arising from this Contract shall first be referred to the Employer's grievance procedure and, if unresolved, to the Labour Office for conciliation, or to the Employment and Labour Relations Court for determination.

11.5 Severability: If any provision of this Contract is found invalid or unenforceable, the remaining provisions shall continue in full force.

SIGNED by the Parties

For and on behalf of CONCEPT CLEANING SERVICES

Signature: ______________________________

Name: {{employer_signatory_name}}

Title: {{employer_signatory_title}}

Date: __________________________________

Employee

Signature: ______________________________

Name: {{employee_full_name}}

National ID No.: {{employee_id_number}}

Date: __________________________________

Witness (optional)

Signature: ______________________________

Name: _________________________________

Date: __________________________________

SCHEDULE A – JOB DESCRIPTION

Job title: {{job_title}}

Reporting to: {{supervisor_title}}

Core duties:

1. Sweeping, mopping, vacuuming and dusting floors, offices, corridors and common areas.
2. Cleaning and disinfecting washrooms, replenishing consumables such as soap, tissue and hand towels as required.
3. Emptying and disposing of waste from designated bins in accordance with site instructions.
4. Cleaning kitchen and pantry surfaces, sinks and appliances.
5. Cleaning internal glass, windows and partitions as scheduled.
6. Spot-cleaning walls, doors, furniture and fixtures.
7. Reporting maintenance defects, damaged fixtures and safety hazards to the supervisor.
8. Maintaining cleaning equipment and storing it securely after use.
9. Complying with all client site rules, security procedures and health and safety instructions.
10. Performing any other reasonable cleaning-related duty assigned by the supervisor.

Physical requirements: The role involves standing, walking, bending, lifting and carrying cleaning equipment. The Employee confirms that they are physically able to perform these duties, with or without reasonable accommodation.`;

export function renderEmploymentAgreement(
  contract: Record<string, any>,
  employee: Record<string, any>,
  details: EmploymentTemplateData = {},
) {
  const fullName = employee.full_name || [employee.first_name, employee.middle_name, employee.last_name].filter(Boolean).join(' ');
  const dob = employee.date_of_birth ? new Date(employee.date_of_birth + 'T00:00:00') : null;
  const age = dob && !Number.isNaN(dob.getTime())
    ? String(Math.floor((Date.now() - dob.getTime()) / 31557600000))
    : '';
  const start = contract.start_date || '';
  const date = new Date();
  const fmt = (v: string) => v ? new Date(v + 'T00:00:00').toLocaleDateString('en-KE', { day: '2-digit', month: 'long', year: 'numeric' }) : '';
  const basic = contract.salary_amount == null ? '' : String(Number(contract.salary_amount).toFixed(2));
  const housing = details.housing_allowance || '';
  const other = details.other_allowances || '0.00';
  const computedGross = basic && housing !== '' && Number.isFinite(Number(basic)) && Number.isFinite(Number(housing)) && Number.isFinite(Number(other))
    ? (Number(basic) + Number(housing) + Number(other)).toFixed(2) : '';
  const gross = computedGross;
  const probation = String(contract.probation_period || '').match(/[0-9]+/)?.[0] || '';
  const values: Record<string, string> = {
    agreement_date: String(date.getDate()),
    agreement_month: date.toLocaleDateString('en-KE', { month: 'long' }),
    agreement_year: String(date.getFullYear()),
    employer_pobox: details.employer_pobox || '',
    employer_town: details.employer_town || '',
    employee_full_name: fullName || '',
    employee_id_number: employee.national_id || '',
    employee_pobox: details.employee_pobox || '',
    employee_town: details.employee_town || employee.town || '',
    employee_age: details.employee_age || age,
    employee_sex: details.employee_sex || employee.gender || '',
    employee_permanent_address: details.employee_permanent_address || employee.physical_address || '',
    employer_address: details.employer_address || '',
    job_title: contract.job_title || '',
    start_date: fmt(start),
    contract_type: contract.employment_type || contract.contract_type || '',
    contract_duration: details.contract_duration || (contract.end_date ? 'fixed term' : 'ongoing / indefinite'),
    end_date: contract.end_date ? fmt(contract.end_date) : 'Not applicable (ongoing contract)',
    principal_work_location: details.principal_work_location || contract.work_location || '',
    work_region: details.work_region || '',
    working_hours: contract.working_hours || '',
    rest_day: details.rest_day || '',
    basic_salary: basic,
    housing_allowance: housing,
    other_allowances: other,
    gross_salary: gross,
    payment_method: details.payment_method || '',
    payment_day: details.payment_day || '',
    continuous_employment_date: fmt(details.continuous_employment_date || start),
    probation_months: details.probation_months || probation,
    employer_signatory_name: details.employer_signatory_name || '',
    employer_signatory_title: details.employer_signatory_title || '',
    supervisor_title: details.supervisor_title || '',
  };
  const required = [
    'employer_pobox','employer_town','employee_full_name','employee_id_number','employee_pobox','employee_town','employee_age','employee_sex',
    'employee_permanent_address','employer_address','job_title','start_date','contract_type','contract_duration',
    'principal_work_location','work_region','working_hours','rest_day','basic_salary','housing_allowance',
    'gross_salary','payment_method','payment_day','continuous_employment_date','probation_months',
    'employer_signatory_name','employer_signatory_title','supervisor_title',
  ];
  const missing = required.filter((key) => !String(values[key] || '').trim());
  if (contract.end_date && /ongoing|indefinite/i.test(String(details.contract_duration || ''))) missing.push('contract_duration_must_match_fixed_term');
  if (details.gross_salary && computedGross && Math.abs(Number(details.gross_salary) - Number(computedGross)) > 0.01) missing.push('gross_salary_does_not_match_basic_plus_allowances');
  if (!Number.isFinite(Number(basic)) || Number(basic) <= 0) missing.push('basic_salary_must_be_a_valid_positive_amount');
  if (housing !== '' && (!Number.isFinite(Number(housing)) || Number(housing) <= 0)) missing.push('housing_allowance_must_be_positive_or_a_compliant_housing_arrangement_must_be_recorded');
  if (!Number.isFinite(Number(other)) || Number(other) < 0) missing.push('other_allowances_must_be_a_valid_amount');
  const text = agreementTemplate.replace(/\{\{([a-z_]+)\}\}/g, (_match, key: string) => values[key] ?? '');
  return { text, missing, values };
}
