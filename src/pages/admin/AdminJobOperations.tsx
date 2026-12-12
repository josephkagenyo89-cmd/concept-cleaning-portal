import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarDays, ClipboardList, RefreshCw, Search, Users, UserRoundCheck, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";

type Booking = {
  id: string; booking_code: string | null; client_name: string; client_phone: string;
  location: string; service_date: string; service_time: string | null; status: string;
  assigned_to_name: string | null; assigned_to_user_id: string | null;
  services?: { name?: string; category?: string } | null;
};
type Employee = {
  id: string; full_name: string | null; first_name: string; last_name: string;
  employee_code: string; phone: string | null; user_id: string | null;
};
type Assignment = {
  id: string; booking_id: string; employee_id: string; assignment_role: "primary" | "support";
  employees: Employee | null;
};

const displayName = (employee: Employee) =>
  employee.full_name || [employee.first_name, employee.last_name].filter(Boolean).join(" ");

export default function AdminJobOperations() {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [view, setView] = useState("all");
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);
  const [selectedEmployeeIds, setSelectedEmployeeIds] = useState<string[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    const [bookingResult, employeeResult, assignmentResult] = await Promise.all([
      (supabase as any).from("bookings")
        .select("id,booking_code,client_name,client_phone,location,service_date,service_time,status,assigned_to_name,assigned_to_user_id,services(name,category)")
        .is("archived_at", null).neq("status", "draft")
        .order("service_date", { ascending: true }).limit(500),
      (supabase as any).from("employees")
        .select("id,full_name,first_name,last_name,employee_code,phone,user_id")
        .eq("employment_status", "active").order("full_name"),
      (supabase as any).from("booking_employee_assignments")
        .select("id,booking_id,employee_id,assignment_role,employees(id,full_name,first_name,last_name,employee_code,phone,user_id)")
        .order("assigned_at", { ascending: false }),
    ]);
    const errors = [bookingResult.error, employeeResult.error, assignmentResult.error].filter(Boolean);
    if (errors.length) {
      toast.error("Some job operations data could not be loaded", {
        description: errors.map((error: any) => error.message).join(" · "),
      });
    }
    setBookings((bookingResult.data || []) as Booking[]);
    setEmployees((employeeResult.data || []) as Employee[]);
    setAssignments((assignmentResult.data || []) as Assignment[]);
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  const assignmentMap = useMemo(() => {
    const map = new Map<string, Assignment[]>();
    assignments.forEach((assignment) => {
      const rows = map.get(assignment.booking_id) || [];
      rows.push(assignment);
      map.set(assignment.booking_id, rows);
    });
    return map;
  }, [assignments]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return bookings.filter((booking) => {
      const assigned = (assignmentMap.get(booking.id) || []).length > 0 || Boolean(booking.assigned_to_name);
      const matchesView = view === "all" || (view === "assigned" ? assigned : !assigned);
      const searchable = [
        booking.booking_code, booking.client_name, booking.client_phone, booking.location,
        booking.services?.name, booking.services?.category, booking.status,
      ].filter(Boolean).join(" ").toLowerCase();
      return matchesView && (!term || searchable.includes(term));
    });
  }, [bookings, assignmentMap, search, view]);

  const openTeamDialog = (booking: Booking) => {
    setSelectedBooking(booking);
    const current = (assignmentMap.get(booking.id) || [])
      .sort((a, b) => (a.assignment_role === "primary" ? -1 : 1) - (b.assignment_role === "primary" ? -1 : 1))
      .map((row) => row.employee_id);
    // Preserve an existing single-assignee link when upgrading older booking records.
    if (!current.length && (booking.assigned_to_user_id || booking.assigned_to_name)) {
      const legacyEmployee = employees.find((employee) =>
        (booking.assigned_to_user_id && employee.user_id === booking.assigned_to_user_id) ||
        (booking.assigned_to_name && displayName(employee) === booking.assigned_to_name)
      );
      if (legacyEmployee) current.push(legacyEmployee.id);
    }
    setSelectedEmployeeIds(current);
  };

  const toggleEmployee = (id: string) => {
    setSelectedEmployeeIds((current) =>
      current.includes(id) ? current.filter((value) => value !== id) : [...current, id]
    );
  };

  const saveTeam = async () => {
    if (!selectedBooking) return;
    setSaving(true);
    const { error } = await (supabase as any).rpc("assign_booking_employees", {
      p_booking_id: selectedBooking.id,
      p_employee_ids: selectedEmployeeIds,
    });
    setSaving(false);
    if (error) {
      toast.error("Unable to save the field team", { description: error.message });
      return;
    }
    toast.success(selectedEmployeeIds.length
      ? "Field team saved for " + (selectedBooking.booking_code || "booking") + "."
      : "Field team cleared.");
    setSelectedBooking(null);
    await load();
  };

  const today = new Date().toLocaleDateString("en-CA");
  const todayCount = bookings.filter((booking) => booking.service_date === today).length;
  const assignedCount = bookings.filter((booking) =>
    (assignmentMap.get(booking.id) || []).length > 0 || Boolean(booking.assigned_to_name)
  ).length;
  const unassignedCount = bookings.length - assignedCount;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">Job Operations</h1>
          <p className="text-sm text-muted-foreground">Coordinate schedules and field teams using the live ERP bookings and HR employee records.</p>
        </div>
        <Button variant="outline" onClick={() => void load()} disabled={loading}>
          <RefreshCw className={`mr-2 h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Refresh
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Card><CardContent className="flex items-center gap-3 p-4"><ClipboardList className="h-5 w-5 text-muted-foreground" /><div><p className="text-2xl font-semibold">{bookings.length}</p><p className="text-xs text-muted-foreground">Active bookings</p></div></CardContent></Card>
        <Card><CardContent className="flex items-center gap-3 p-4"><CalendarDays className="h-5 w-5 text-muted-foreground" /><div><p className="text-2xl font-semibold">{todayCount}</p><p className="text-xs text-muted-foreground">Scheduled today</p></div></CardContent></Card>
        <Card><CardContent className="flex items-center gap-3 p-4"><Users className="h-5 w-5 text-muted-foreground" /><div><p className="text-2xl font-semibold">{unassignedCount}</p><p className="text-xs text-muted-foreground">Awaiting team assignment</p></div></CardContent></Card>
      </div>

      <Card>
        <CardHeader className="pb-3"><CardTitle className="text-base">Booking schedule & field teams</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input className="pl-9" placeholder="Search booking, customer, phone or location…" value={search} onChange={(event) => setSearch(event.target.value)} />
            </div>
            <Select value={view} onValueChange={setView}>
              <SelectTrigger className="sm:w-52"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All active bookings</SelectItem>
                <SelectItem value="assigned">Team assigned</SelectItem>
                <SelectItem value="unassigned">Awaiting assignment</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {loading ? <p className="py-10 text-center text-sm text-muted-foreground">Loading operations…</p>
            : filtered.length === 0 ? <p className="py-10 text-center text-sm text-muted-foreground">No bookings match this view.</p>
            : <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-sm">
                <thead><tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="px-3 py-3 font-medium">Booking / Customer</th><th className="px-3 py-3 font-medium">Service / Location</th><th className="px-3 py-3 font-medium">Schedule</th><th className="px-3 py-3 font-medium">Assigned team</th><th className="px-3 py-3 font-medium">Status</th><th className="px-3 py-3 font-medium">Actions</th>
                </tr></thead>
                <tbody className="divide-y">
                  {filtered.map((booking) => {
                    const team = assignmentMap.get(booking.id) || [];
                    const names = team.map((row) => row.employees ? displayName(row.employees) : "").filter(Boolean);
                    const legacyName = booking.assigned_to_name && !names.length ? booking.assigned_to_name : null;
                    return <tr key={booking.id} className="align-top">
                      <td className="px-3 py-3"><p className="font-medium">{booking.booking_code || "Booking"}</p><p>{booking.client_name}</p><p className="text-xs text-muted-foreground">{booking.client_phone}</p></td>
                      <td className="px-3 py-3"><p>{booking.services?.name || booking.services?.category || "Cleaning service"}</p><p className="text-xs text-muted-foreground">{booking.location || "Location not set"}</p></td>
                      <td className="px-3 py-3 whitespace-nowrap"><p>{booking.service_date}</p><p className="text-xs text-muted-foreground">{booking.service_time || "Time not set"}</p></td>
                      <td className="px-3 py-3">{names.length ? <div className="flex max-w-56 flex-wrap gap-1">{team.map((row) => row.employees && <Badge key={row.id} variant="secondary">{displayName(row.employees)}{row.assignment_role === "primary" ? " · Lead" : ""}</Badge>)}</div> : <span className="text-xs text-muted-foreground">{legacyName || "Not assigned"}</span>}</td>
                      <td className="px-3 py-3"><Badge variant="outline">{String(booking.status || "").replace(/_/g, " ")}</Badge></td>
                      <td className="px-3 py-3">
                        <div className="flex flex-wrap gap-2">
                          <Button size="sm" variant="outline" onClick={() => openTeamDialog(booking)}><UserRoundCheck className="mr-2 h-4 w-4" /> Team</Button>
                          <Button size="sm" variant="ghost" asChild><Link to={`/admin/bookings/${booking.id}`}><ExternalLink className="mr-1 h-4 w-4" /> Booking</Link></Button>
                        </div>
                      </td>
                    </tr>;
                  })}
                </tbody>
              </table>
            </div>}
        </CardContent>
      </Card>

      <Dialog open={Boolean(selectedBooking)} onOpenChange={(open) => { if (!open && !saving) setSelectedBooking(null); }}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader><DialogTitle>Assign field team</DialogTitle>
            {selectedBooking && <p className="text-sm text-muted-foreground">{selectedBooking.booking_code} · {selectedBooking.client_name}</p>}
          </DialogHeader>
          {employees.length === 0
            ? <p className="rounded-lg bg-muted p-4 text-sm text-muted-foreground">No active employees are available. Add or activate employees in HR → Employees.</p>
            : <div className="space-y-2">
              <p className="text-sm text-muted-foreground">Select one or more active employees. The first selected employee becomes the lead assignee.</p>
              {employees.map((employee) => <label key={employee.id} className="flex cursor-pointer items-center gap-3 rounded-lg border p-3 hover:bg-muted/50">
                <input type="checkbox" className="h-4 w-4 accent-primary" checked={selectedEmployeeIds.includes(employee.id)} onChange={() => toggleEmployee(employee.id)} />
                <span className="min-w-0 flex-1"><span className="block text-sm font-medium">{displayName(employee)}</span><span className="block text-xs text-muted-foreground">{employee.employee_code}{employee.phone ? " · " + employee.phone : ""}</span></span>
                {selectedEmployeeIds[0] === employee.id && <Badge>Lead</Badge>}
              </label>)}
            </div>}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setSelectedBooking(null)} disabled={saving}>Cancel</Button>
            <Button onClick={() => void saveTeam()} disabled={saving || employees.length === 0}>{saving ? "Saving…" : "Save team"}</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
