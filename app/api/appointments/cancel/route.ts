import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { canCancelByStatus, canCancelByTime } from "@/lib/appointment-rules";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { appointmentId, action, role } = body; // action is "done" or "cancel"

    if (!appointmentId || !action || !role) {
      return NextResponse.json(
        { error: "Missing highly required fields (appointmentId, action, role)" },
        { status: 400 }
      );
    }

    // 1. Fetch appointment
    const { data: appointment, error: apptError } = await supabaseAdmin
      .from("appointments")
      .select("*, slots(start_time)")
      .eq("id", appointmentId)
      .single();

    if (apptError || !appointment) {
      return NextResponse.json(
        { error: "Appointment not found" },
        { status: 404 }
      );
    }

    // 2. Validate cancellation status rules
    if (!canCancelByStatus(appointment.status)) {
      return NextResponse.json(
        { error: `Cannot change appointment because it is already ${appointment.status}` },
        { status: 400 }
      );
    }

    // 3. Validate cancellation time rules (only if cancelling, not if doctor marking as done)
    if (action === "cancel") {
      const startTimeIso = (appointment.slots as any)?.start_time;
      if (startTimeIso && !canCancelByTime(startTimeIso, role)) {
        return NextResponse.json(
          { error: "Patients cannot cancel appointments starting in less than 1 hour" },
          { status: 400 }
        );
      }
    }

    // 4. Update appointment status
    const targetStatus = action === "done" ? "done" : "cancelled";
    
    const { error: updateError } = await supabaseAdmin
      .from("appointments")
      .update({ status: targetStatus })
      .eq("id", appointmentId);

    if (updateError) {
      return NextResponse.json(
        { error: "Failed to update appointment status" },
        { status: 500 }
      );
    }

    // 5. If cancelled, free up the slot
    if (action === "cancel") {
      await supabaseAdmin
        .from("slots")
        .update({ is_booked: false })
        .eq("id", appointment.slot_id);
    }

    return NextResponse.json({
      message: `Appointment ${targetStatus} successfully`
    });

  } catch (err: any) {
    console.error("ERROR:", err);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
