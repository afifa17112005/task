import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { supabaseAdmin } from "@/lib/supabaseAdmin";

function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export default async function AdminDashboard() {
  const cookieStore = await cookies();
  const adminToken = cookieStore.get("admin_token");

  if (!adminToken) {
    redirect("/admin/login");
  }

  const { data: appointments, error } = await supabaseAdmin
    .from("appointments")
    .select("id, status, created_at, patients(name, email), doctors(name, specialty, email), slots(start_time, end_time)")
    .order("created_at", { ascending: false });

  if (error) {
    return <div className="p-8 text-red-500">Failed to load appointments.</div>;
  }

  return (
    <main className="min-h-screen bg-gray-50 p-6">
      <div className="mx-auto max-w-6xl">
        <div className="mb-6 flex items-center justify-between">
          <h1 className="text-2xl font-bold">System Admin Dashboard</h1>
          <a
            href="/"
            className="rounded-lg border px-4 py-2 text-sm text-gray-600 hover:bg-gray-100"
          >
            Go Home
          </a>
        </div>

        <section>
          <h2 className="mb-3 text-lg font-semibold">All Appointments Hub</h2>
          {(!appointments || appointments.length === 0) ? (
            <p className="text-sm text-gray-500">No appointments in the system.</p>
          ) : (
            <div className="overflow-hidden rounded-xl border bg-white">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 text-left text-gray-600">
                  <tr>
                    <th className="px-4 py-3 font-medium">Patient</th>
                    <th className="px-4 py-3 font-medium">Doctor</th>
                    <th className="px-4 py-3 font-medium">Slot Time</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {appointments.map((appt: any) => (
                    <tr key={appt.id}>
                      <td className="px-4 py-3">
                        <div className="font-medium text-gray-900">{appt.patients?.name || "Unknown"}</div>
                        <div className="text-xs text-gray-500">{appt.patients?.email}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-gray-900">{appt.doctors?.name || "Unknown"}</div>
                        <div className="text-xs text-gray-500">{appt.doctors?.specialty} • {appt.doctors?.email}</div>
                      </td>
                      <td className="px-4 py-3 text-gray-500">
                        {appt.slots?.start_time ? formatDateTime(appt.slots.start_time) : "N/A"}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                            appt.status === "active"
                              ? "bg-blue-100 text-blue-700"
                              : appt.status === "done"
                              ? "bg-green-100 text-green-700"
                              : "bg-gray-100 text-gray-600"
                          }`}
                        >
                          {appt.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
