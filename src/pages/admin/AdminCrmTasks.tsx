import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarClock, CheckCircle2, Clock3, RefreshCw, Search } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";

type Task = {
  id: string; title: string; description: string | null; task_type: string;
  status: string; priority: string; due_at: string | null; assigned_to: string | null;
  lead_id: string | null; client_id: string | null; completed_at: string | null;
  created_at: string;
};

const statusStyles: Record<string, string> = {
  pending: "bg-amber-100 text-amber-800",
  in_progress: "bg-blue-100 text-blue-800",
  completed: "bg-emerald-100 text-emerald-800",
  cancelled: "bg-muted text-muted-foreground",
};

const AdminCrmTasks = () => {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [leads, setLeads] = useState<Record<string, string>>({});
  const [clients, setClients] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("open");
  const [priorityFilter, setPriorityFilter] = useState("all");

  const load = useCallback(async () => {
    setLoading(true);
    const [taskResult, leadResult, clientResult] = await Promise.all([
      supabase.from("crm_tasks").select("*").order("due_at", { ascending: true, nullsFirst: false }),
      supabase.from("leads").select("id, full_name"),
      supabase.from("clients").select("id, full_name"),
    ]);
    const error = taskResult.error || leadResult.error || clientResult.error;
    if (error) toast.error("Unable to load CRM follow-ups", { description: error.message });
    setTasks((taskResult.data ?? []) as Task[]);
    setLeads(Object.fromEntries((leadResult.data ?? []).map((item) => [item.id, item.full_name])));
    setClients(Object.fromEntries((clientResult.data ?? []).map((item) => [item.id, item.full_name])));
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  const now = Date.now();
  const stats = useMemo(() => ({
    open: tasks.filter((task) => task.status === "pending" || task.status === "in_progress").length,
    overdue: tasks.filter((task) => (task.status === "pending" || task.status === "in_progress") && task.due_at && new Date(task.due_at).getTime() < now).length,
    today: tasks.filter((task) => task.status !== "completed" && task.status !== "cancelled" && task.due_at && new Date(task.due_at).toDateString() === new Date(now).toDateString()).length,
    completed: tasks.filter((task) => task.status === "completed").length,
  }), [tasks, now]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((task) => {
      const contact = task.lead_id ? leads[task.lead_id] : task.client_id ? clients[task.client_id] : "";
      const matchesSearch = !q || [task.title, task.description ?? "", contact ?? "", task.task_type].some((value) => value.toLowerCase().includes(q));
      const matchesStatus = statusFilter === "all" || (statusFilter === "open" ? task.status === "pending" || task.status === "in_progress" : task.status === statusFilter);
      return matchesSearch && matchesStatus && (priorityFilter === "all" || task.priority === priorityFilter);
    });
  }, [tasks, leads, clients, search, statusFilter, priorityFilter]);

  const updateStatus = async (task: Task, status: string) => {
    const completedAt = status === "completed" ? new Date().toISOString() : null;
    const { error } = await supabase.from("crm_tasks").update({ status, completed_at: completedAt }).eq("id", task.id);
    if (error) {
      toast.error("Unable to update follow-up", { description: error.message });
      return;
    }
    setTasks((current) => current.map((item) => item.id === task.id ? { ...item, status, completed_at: completedAt } : item));
    toast.success("Follow-up updated.");
  };

  const isOverdue = (task: Task) => !!task.due_at && new Date(task.due_at).getTime() < Date.now() && task.status !== "completed" && task.status !== "cancelled";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">CRM Follow-ups</h1>
          <p className="text-sm text-muted-foreground">A shared action list for lead and client follow-ups.</p>
        </div>
        <Button variant="outline" onClick={() => void load()} disabled={loading}><RefreshCw className="mr-2 h-4 w-4" />Refresh</Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Open tasks", value: stats.open, icon: Clock3 },
          { label: "Overdue", value: stats.overdue, icon: CalendarClock },
          { label: "Due today", value: stats.today, icon: CalendarClock },
          { label: "Completed", value: stats.completed, icon: CheckCircle2 },
        ].map((item) => <Card key={item.label}><CardContent className="flex items-center gap-3 p-4"><div className="rounded-lg bg-muted p-2"><item.icon className="h-5 w-5" /></div><div><p className="text-2xl font-semibold tabular-nums">{item.value}</p><p className="text-xs text-muted-foreground">{item.label}</p></div></CardContent></Card>)}
      </div>

      <Card>
        <CardContent className="space-y-4 p-4">
          <div className="flex flex-col gap-2 md:flex-row">
            <div className="relative flex-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input className="pl-9" placeholder="Search task, contact or activity…" value={search} onChange={(event) => setSearch(event.target.value)} /></div>
            <Select value={statusFilter} onValueChange={setStatusFilter}><SelectTrigger className="md:w-44"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="open">Open tasks</SelectItem><SelectItem value="all">All statuses</SelectItem><SelectItem value="pending">Pending</SelectItem><SelectItem value="in_progress">In progress</SelectItem><SelectItem value="completed">Completed</SelectItem><SelectItem value="cancelled">Cancelled</SelectItem></SelectContent></Select>
            <Select value={priorityFilter} onValueChange={setPriorityFilter}><SelectTrigger className="md:w-40"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All priorities</SelectItem>{["urgent", "high", "normal", "low"].map((value) => <SelectItem key={value} value={value} className="capitalize">{value}</SelectItem>)}</SelectContent></Select>
          </div>

          {loading ? <p className="py-10 text-center text-sm text-muted-foreground">Loading follow-ups…</p> : filtered.length === 0 ? <p className="py-10 text-center text-sm text-muted-foreground">{tasks.length ? "No follow-ups match these filters." : "No CRM follow-ups have been created yet. Add them from a lead record."}</p> : (
            <div className="space-y-2">
              {filtered.map((task) => {
                const contactName = task.lead_id ? leads[task.lead_id] : task.client_id ? clients[task.client_id] : "Unlinked contact";
                return <div key={task.id} className="flex flex-col gap-3 rounded-lg border p-3 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2"><p className="font-medium">{task.title}</p><Badge variant="outline" className="capitalize">{task.priority}</Badge><Badge className={statusStyles[task.status] ?? ""}>{task.status.replaceAll("_", " ")}</Badge>{isOverdue(task) && <Badge variant="destructive">Overdue</Badge>}</div>
                    <p className="mt-1 text-sm text-muted-foreground">{contactName} · {task.task_type.replaceAll("_", " ")}</p>
                    {task.description && <p className="mt-1 text-sm">{task.description}</p>}
                    <p className="mt-1 text-xs text-muted-foreground">{task.due_at ? `Due ${new Date(task.due_at).toLocaleString()}` : "No due date"}{task.assigned_to ? ` · Assigned user: ${task.assigned_to}` : " · Unassigned"}</p>
                    {task.lead_id && <Link className="mt-1 inline-block text-xs text-primary hover:underline" to={`/admin/leads/${task.lead_id}`}>Open lead record</Link>}
                  </div>
                  <div className="flex items-center gap-2 lg:w-48 lg:shrink-0">
                    <Select value={task.status} onValueChange={(value) => void updateStatus(task, value)}><SelectTrigger className="h-9"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="pending">Pending</SelectItem><SelectItem value="in_progress">In progress</SelectItem><SelectItem value="completed">Completed</SelectItem><SelectItem value="cancelled">Cancelled</SelectItem></SelectContent></Select>
                  </div>
                </div>;
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default AdminCrmTasks;
