import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Search, FileSearch, ArrowUpRight, Hash, ShieldCheck, Clock3 } from 'lucide-react';

type LookupRecord = {
  reference_number: string;
  module_key: string;
  module_label: string;
  record_id: string;
  record_title: string;
  status: string | null;
  route_path: string;
  created_at: string;
  updated_at: string;
};

export default function AdminReferenceLookup() {
  const navigate = useNavigate();
  const [reference, setReference] = useState('');
  const [record, setRecord] = useState<LookupRecord | null>(null);
  const [searched, setSearched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const lookup = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const value = reference.trim();
    if (!value) return;
    setLoading(true);
    setError('');
    setRecord(null);
    setSearched(false);
    try {
      const { data, error: rpcError } = await supabase.rpc('lookup_erp_record_by_reference', {
        _reference_number: value,
      });
      if (rpcError) throw rpcError;
      setRecord((data ?? null) as LookupRecord | null);
      setSearched(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to look up this reference. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <div className="flex items-center gap-2 text-sm text-muted-foreground mb-2">
          <Hash className="h-4 w-4" /> ERP Control Centre
        </div>
        <h1 className="text-2xl font-bold tracking-tight">Numbering & Record Lookup</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Enter a booking, quotation, client, procurement, payroll or other ERP reference to locate its record.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><FileSearch className="h-5 w-5" /> Find a record by reference</CardTitle>
          <CardDescription>Search uses the exact reference number. Only authorised administrators can access this tool.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={lookup} className="flex flex-col sm:flex-row gap-3">
            <Input
              value={reference}
              onChange={(event) => setReference(event.target.value)}
              placeholder="e.g. BKG-2026-000123"
              aria-label="ERP reference number"
              autoComplete="off"
              className="h-11"
            />
            <Button type="submit" disabled={loading || !reference.trim()} className="h-11 sm:min-w-36">
              <Search className="mr-2 h-4 w-4" /> {loading ? 'Searching…' : 'Search'}
            </Button>
          </form>
          {error && <Alert variant="destructive" className="mt-4"><AlertDescription>{error}</AlertDescription></Alert>}
          {searched && !record && !error && (
            <Alert className="mt-4"><AlertDescription>No record matched that reference number. Check the number and try again.</AlertDescription></Alert>
          )}
        </CardContent>
      </Card>

      {record && (
        <Card className="border-primary/30">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Badge variant="outline">{record.module_label}</Badge>
              <Badge variant={record.status?.toLowerCase().includes('pending') || record.status?.toLowerCase().includes('review') ? 'secondary' : 'outline'}>
                {record.status || 'No status recorded'}
              </Badge>
            </div>
            <CardTitle className="text-xl break-all">{record.reference_number}</CardTitle>
            <CardDescription>{record.record_title}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 text-sm">
              <div className="rounded-lg bg-muted/50 p-3">
                <div className="text-muted-foreground flex items-center gap-2"><ShieldCheck className="h-4 w-4" /> Module</div>
                <div className="font-medium mt-1">{record.module_label}</div>
              </div>
              <div className="rounded-lg bg-muted/50 p-3">
                <div className="text-muted-foreground flex items-center gap-2"><Clock3 className="h-4 w-4" /> Last indexed</div>
                <div className="font-medium mt-1">{new Date(record.updated_at).toLocaleString()}</div>
              </div>
            </div>
            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
              <Button variant="outline" onClick={() => { setRecord(null); setSearched(false); }}>
                Clear result
              </Button>
              <Button onClick={() => navigate(record.route_path)}>
                Open record / approval workflow <ArrowUpRight className="ml-2 h-4 w-4" />
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Approval and rejection remain in the record’s existing module workflow and follow its current permission rules.
            </p>
          </CardContent>
        </Card>
      )}

      <div className="flex items-start gap-3 rounded-lg border p-4 text-sm text-muted-foreground">
        <ShieldCheck className="h-5 w-5 shrink-0 text-primary mt-0.5" />
        <p>Agent accounts and customer accounts cannot access this lookup. Every lookup attempt is recorded for administrator audit.</p>
      </div>
    </div>
  );
}
