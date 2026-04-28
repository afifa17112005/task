import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { canPatientBookSlot, canPatientBookDoctor } from "@/lib/appointment-rules";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    const { patient_id, doctor_id, slot_id } = body;

    console.log("RECEIVED:", { patient_id, doctor_id, slot_id });

    // 1. Validate input
    if (!patient_id || !doctor_id || !slot_id) {
      return NextResponse.json(
        { error: "Missing required fields" },
        { status: 400 }
      );
    }

    // 2. Fetch slot safely
    const { data: slots, error } = await supabaseAdmin
      .from("slots")
      .select("*");

    if (error) {
      console.error(error);
      return NextResponse.json(
        { error: "Error fetching slots" },
        { status: 500 }
      );
    }

    const slot = slots?.find((s) => s.id === slot_id);

    if (!slot) {
      return NextResponse.json(
        { error: "Slot not found" },
        { status: 404 }
      );
    }

    // 3. Check if already booked
    if (!canPatientBookSlot(slot)) {
      return NextResponse.json(
        { error: "Slot already booked" },
        { status: 400 }
      );
    }

    // 4. Check existing appointment with same doctor
    const { data: existing } = await supabaseAdmin
      .from("appointments")
      .select("status")
      .eq("patient_id", patient_id)
      .eq("doctor_id", doctor_id);

    if (existing && !canPatientBookDoctor(existing)) {
      return NextResponse.json(
        { error: "Already have an active appointment with this doctor" },
        { status: 400 }
      );
    }

    // 5. Insert appointment
    const { data: insertData, error: insertError } = await supabaseAdmin
      .from("appointments")
      .insert([
        {
          patient_id,
          doctor_id,
          slot_id,
          status: "active",
        },
      ])
      .select("id, status, slots(id, start_time, end_time), doctors(id, name, specialty)")
      .single();

    if (insertError) {
      console.error(insertError);
      return NextResponse.json(
        { error: insertError.message },
        { status: 500 }
      );
    }

    // 6. Update slot
    await supabaseAdmin
      .from("slots")
      .update({ is_booked: true })
      .eq("id", slot_id);

    return NextResponse.json({
      message: "Appointment booked successfully",
      appointment: insertData
    });

  } catch (err: any) {
    console.error("ERROR:", err);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}