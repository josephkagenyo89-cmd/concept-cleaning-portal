import { useEffect, useState, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Upload, Loader2, Trash2 } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { compressImageUnderLimit, MAX_IMAGE_BYTES } from '@/lib/compress-image';

interface Photo { id: string; storage_path: string; kind: string; caption: string | null; signedUrl?: string; }

export default function PestPhotosUploader({ jobId }: { jobId: string }) {
  const { user } = useAuth();
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [kind, setKind] = useState<'before' | 'after' | 'evidence'>('before');
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = async () => {
    const { data } = await (supabase as any).from('pest_photos').select('*').eq('pest_job_id', jobId).order('created_at');
    const list = (data as Photo[]) || [];
    for (const photo of list) {
      const { data: signed } = await (supabase as any).storage.from('pest-photos').createSignedUrl(photo.storage_path, 3600);
      photo.signedUrl = signed?.signedUrl;
    }
    setPhotos(list);
  };
  useEffect(() => { void load(); }, [jobId]);

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setUploading(true);
    try {
      for (const original of Array.from(files)) {
        const file = await compressImageUnderLimit(original, MAX_IMAGE_BYTES);
        if (file.size > MAX_IMAGE_BYTES) throw new Error('Compressed image exceeds the 10 KB limit.');
        const path = `${jobId}/${crypto.randomUUID()}.webp`;
        const { error: uploadError } = await (supabase as any).storage.from('pest-photos').upload(path, file, {
          contentType: 'image/webp', upsert: false,
        });
        if (uploadError) throw uploadError;
        const { error: rowError } = await (supabase as any).from('pest_photos').insert({
          pest_job_id: jobId, storage_path: path, kind, uploaded_by: user!.id,
        });
        if (rowError) throw rowError;
      }
      toast({ title: 'Photos compressed and uploaded', description: 'Each image is 10 KB or smaller.' });
    } catch (error) {
      toast({ title: 'Photo upload failed', description: error instanceof Error ? error.message : 'Please try again.', variant: 'destructive' });
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
      void load();
    }
  };

  const remove = async (photo: Photo) => {
    await (supabase as any).storage.from('pest-photos').remove([photo.storage_path]);
    await (supabase as any).from('pest_photos').delete().eq('id', photo.id);
    void load();
  };

  return (
    <Card className="p-4 space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <select className="h-10 rounded-md border bg-background px-3 text-sm" value={kind} onChange={(event) => setKind(event.target.value as any)}>
          <option value="before">Before</option>
          <option value="after">After</option>
          <option value="evidence">Infestation evidence</option>
        </select>
        <input ref={fileRef} type="file" accept="image/*" multiple onChange={(event) => void upload(event.target.files)} className="text-sm" disabled={uploading} />
        {uploading && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
      </div>
      {photos.length === 0 ? <p className="text-sm text-muted-foreground">No photos uploaded.</p> :
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          {photos.map((photo) => (
            <div key={photo.id} className="relative rounded border overflow-hidden">
              {photo.signedUrl ? <img src={photo.signedUrl} alt={photo.kind} className="w-full h-32 object-cover" /> : <div className="w-full h-32 bg-muted" />}
              <div className="flex items-center justify-between p-2">
                <Badge variant="outline">{photo.kind}</Badge>
                <Button size="icon" variant="ghost" onClick={() => void remove(photo)}><Trash2 className="h-4 w-4" /></Button>
              </div>
            </div>
          ))}
        </div>
      }
      <p className="text-xs text-muted-foreground"><Upload className="h-3 w-3 inline mr-1" /> Images are converted to WebP and limited to 10 KB before upload.</p>
    </Card>
  );
}
