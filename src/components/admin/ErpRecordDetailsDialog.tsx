import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";

export type ErpDetailField = { label: string; value: React.ReactNode };
export type ErpDetailSection = { title: string; fields: ErpDetailField[] };

export default function ErpRecordDetailsDialog({ open, onOpenChange, title, reference, status, sections }: {
  open: boolean; onOpenChange: (open: boolean) => void; title: string; reference?: string | null;
  status?: string | null; sections: ErpDetailSection[];
}) {
  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="max-h-[88vh] max-w-3xl overflow-y-auto">
      <DialogHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <DialogTitle>{title}</DialogTitle>
          {status && <Badge variant="outline" className="capitalize">{status.replace(/_/g, " ")}</Badge>}
        </div>
        {reference && <p className="text-xs text-muted-foreground">Reference: {reference}</p>}
      </DialogHeader>
      <div className="space-y-5">
        {sections.map((section, index) => <section key={section.title} className="space-y-3">
          {index > 0 && <Separator />}
          <h3 className="text-sm font-semibold text-foreground">{section.title}</h3>
          <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
            {section.fields.map((field) => <div key={field.label} className="min-w-0">
              <p className="text-xs font-medium text-muted-foreground">{field.label}</p>
              <div className="mt-1 break-words text-sm font-medium">{field.value ?? "—"}</div>
            </div>)}
          </div>
        </section>)}
      </div>
    </DialogContent>
  </Dialog>;
}
