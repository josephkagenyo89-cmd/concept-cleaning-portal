import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { toast } from 'sonner';
import { Download, FileText, Trash2, Upload } from 'lucide-react';

type EmployeeDocument = {
  id: string; employee_id: string; document_name: string; document_type: string;
  storage_path: string; original_file_name: string; mime_type: string | null;
  file_size: number | null; notes: string | null; created_at: string;
};

const TYPES = [
  ['identity', 'Identity document'], ['certificate', 'Certificate / qualification'],
  ['cv', 'CV / Resume'], ['contract', 'Employment contract'],
  ['medical', 'Medical document'], ['disciplinary', 'Disciplinary record'],
  ['performance', 'Performance record'], ['training', 'Training record'],
  ['asset', 'Asset / PPE acknowledgement'], ['other', 'Other'],
];

export default function HrEmployeeDocuments({ employeeId }: { employeeId: string }) {
  const [rows, setRows] = useState<EmployeeDocument[]>([]);
  const [name, setName] = useState('');
  const [type, setType] = useState('other');
  const [notes, setNotes] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    const { data, error } = await supabase.from('hr_employee_documents').select('*')
      .eq('employee_id', employeeId).order('created_at', { ascending: false });
    if (error) { toast.error('Could not load employee documents: ' + error.message); return; }
    setRows((data || []) as EmployeeDocument[]);
  };
  useEffect(() => { load(); }, [employeeId]);

  const upload = async () => {
    if (!file) { toast.error('Choose a file first'); return; }
    if (file.size > 20 * 1024 * 1024) { toast.error('Files must be 20 MB or smaller'); return; }
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const path = employeeId + '/' + crypto.randomUUID() + '-' + safeName;
    setSaving(true);
    const stored = await supabase.storage.from('hr-employee-files').upload(path, file, { upsert: false });
    if (stored.error) { setSaving(false); toast.error(stored.error.message); return; }
    const inserted = await supabase.from('hr_employee_documents').insert({
      employee_id: employeeId, document_name: name.trim() || file.name,
      document_type: type, storage_path: path, original_file_name: file.name,
      mime_type: file.type || null, file_size: file.size, notes: notes.trim() || null,
    });
    if (inserted.error) {
      await supabase.storage.from('hr-employee-files').remove([path]);
      setSaving(false); toast.error(inserted.error.message); return;
    }
    setName(''); setType('other'); setNotes(''); setFile(null);
    const picker = document.getElementById('hr-employee-document-file') as HTMLInputElement | null;
    if (picker) picker.value = '';
    setSaving(false); toast.success('Employee document uploaded'); load();
  };

  const download = async (row: EmployeeDocument) => {
    const { data, error } = await supabase.storage.from('hr-employee-files').createSignedUrl(row.storage_path, 60);
    if (error || !data?.signedUrl) { toast.error(error?.message || 'Could not create secure download link'); return; }
    window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
  };

  const remove = async (row: EmployeeDocument) => {
    if (!window.confirm('Permanently delete this employee document?')) return;
    const { error: fileError } = await supabase.storage.from('hr-employee-files').remove([row.storage_path]);
    if (fileError) { toast.error(fileError.message); return; }
    const { error } = await supabase.from('hr_employee_documents').delete().eq('id', row.id);
    if (error) { toast.error(error.message); return; }
    toast.success('Document deleted'); load();
  };

  const prettySize = (n: number | null) => !n ? '—' : n < 1024 * 1024 ? Math.ceil(n / 1024) + ' KB' : (n / 1024 / 1024).toFixed(1) + ' MB';

  return <div className="space-y-4 mt-4">
    <Card>
      <CardHeader><CardTitle className="text-base">Add to Employee File</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <div className="grid sm:grid-cols-2 gap-3">
          <div className="space-y-1"><Label>Document name</Label><Input value={name} onChange={e => setName(e.target.value)} placeholder="e.g. National ID copy" /></div>
          <div className="space-y-1"><Label>Document category</Label><Select value={type} onValueChange={setType}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{TYPES.map(([v,l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent></Select></div>
        </div>
        <div className="space-y-1"><Label>File (PDF, Word, JPG, PNG or WebP; max 20 MB)</Label><Input id="hr-employee-document-file" type="file" accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp" onChange={e => setFile(e.target.files?.[0] || null)} /></div>
        <div className="space-y-1"><Label>Notes (optional)</Label><Textarea rows={2} value={notes} onChange={e => setNotes(e.target.value)} placeholder="Additional context" /></div>
        <Button onClick={upload} disabled={saving || !file}><Upload className="h-4 w-4 mr-2" />{saving ? 'Uploading…' : 'Upload document'}</Button>
      </CardContent>
    </Card>
    <Card>
      <CardHeader><CardTitle className="text-base">Employee Documents ({rows.length})</CardTitle></CardHeader>
      <CardContent className="p-0 divide-y">
        {rows.map(row => <div key={row.id} className="flex items-center gap-3 p-3">
          <FileText className="h-5 w-5 text-primary shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="font-medium text-sm break-words">{row.document_name}</p>
            <p className="text-xs text-muted-foreground">{TYPES.find(x => x[0] === row.document_type)?.[1] || row.document_type} · {prettySize(row.file_size)} · {new Date(row.created_at).toLocaleDateString('en-KE')}</p>
            {row.notes && <p className="text-xs mt-1">{row.notes}</p>}
            <p className="text-xs text-muted-foreground truncate">{row.original_file_name}</p>
          </div>
          <Button variant="outline" size="icon" onClick={() => download(row)} title="Download"><Download className="h-4 w-4" /></Button>
          <Button variant="ghost" size="icon" onClick={() => remove(row)} title="Delete"><Trash2 className="h-4 w-4 text-destructive" /></Button>
        </div>)}
        {rows.length === 0 && <p className="p-6 text-center text-sm text-muted-foreground">No documents have been added to this employee file yet.</p>}
      </CardContent>
    </Card>
  </div>;
}
