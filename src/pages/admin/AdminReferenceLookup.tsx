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
  const [records, setRecords] = useState<LookupRecord[]>([]);
  const [searched, setSearched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const lookup = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const value = reference.trim();
    if (!value) return;
    setLoading(true);
    setError('');
    setRecords([]);
    setSearched(false);
    try {
      const { data, error: rpcError } = await supabase.rpc('lookup_erp_record_by_reference', {
        _reference_number: value,
      });
      if (rpcError) throw rpcError;
      setRecords(Array.isArray(data) ? data as LookupRecord[] : data ? [data as LookupRecord] : []);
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
          Enter a booking, invoice, quotation, client, employee, procurement or other ERP reference to locate its record.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><FileSearch className="h-5 w-5" /> Find a record by reference</CardTitle>
          <CardDescription>Search uses the exact reference number. If a number is shared by more than one record type, every match is shown.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={lookup} className="flex flex-col sm:flex-row gap-3">
            <Input
              value={reference}
              onChange={(event) => setReference(event.target.value)}
              placeholder="Enter a reference number"
              aria-label="ERP reference number"
              autoComplete="off"
              className="h-11"
            />
            <Button type="submit" disabled={loading || !reference.trim()} className="h-11 sm:min-w-36">
              <Search className="mr-2 h-4 w-4" /> {loading ? 'Searching…' : 'Search'}
            </Button>
          </form>
          {error && <Alert variant="destructive" className="mt-4"><AlertDescription>{error}</AlertDescription></Alert>}
          {searched && records.length === 0 && !error && (
            <Alert className="mt-4"><AlertDescription>No record matched that reference number. Check the number and try again.</AlertDescription></Alert>
          )}
        </CardContent>
      </Card>

      {records.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-semibold">Matching records</h2>
            <Badge variant="secondary">{records.length} {records.length === 1 ? 'match' : 'matches'}</Badge>
          </div>
          {records.map((record) => (
            <Card key={record.module_key + record.record_id} className="border-primary/20">
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge variant="outline">{record.module_label}</Badge>
                  <Badge variant={record.status?.toLowerCase().includes('pending') || record.status?.toLowerCase().includes('review') ? 'secondary' : 'outline'}>
                    {record.status || 'No status recorded'}
                  </Badge>
                </div>
                <CardTitle className="text-lg break-all">{record.reference_number}</CardTitle>
                <CardDescription>{record.record_title || 'Record title unavailable'}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="text-xs text-muted-foreground flex items-center gap-2">
                  <Clock3 className="h-3.5 w-3.5" /> Indexed {new Date(record.updated_at).toLocaleString()}
                </div>
                <div className="flex justify-end">
                  <Button onClick={() => navigate(record.route_path)}>
                    Open {record.module_label} / approval workflow <ArrowUpRight className="ml-2 h-4 w-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <div className="flex items-start gap-3 rounded-lg border p-4 text-sm text-muted-foreground">
        <ShieldCheck className="h-5 w-5 shrink-0 text-primary mt-0.5" />
        <p>Agent accounts and customer accounts cannot access this lookup. Every lookup attempt is recorded for administrator audit. Approval and rejection stay in each module’s existing workflow and permission rules.</p>
      </div>
    </div>
  );
}
