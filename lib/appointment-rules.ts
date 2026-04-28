export function canPatientBookSlot(slot: { is_booked: boolean }): boolean {
  return !slot.is_booked;
}

export function canPatientBookDoctor(existingAppointments: { status: string }[]): boolean {
  return !existingAppointments.some((appt) => appt.status === "active");
}

export function canCancelByStatus(appointmentStatus: string): boolean {
  return appointmentStatus !== "done" && appointmentStatus !== "cancelled";
}

export function canCancelByTime(
  startTimeIso: string,
  role: "patient" | "doctor" | string,
  currentTimeMs: number = Date.now()
): boolean {
  if (role === "doctor") {
    return true; // Doctors can cancel anytime
  }

  const startTimeMs = new Date(startTimeIso).getTime();
  const ONE_HOURMs = 60 * 60 * 1000;

  // A patient cannot cancel an appointment starting in less than 1 hour
  if (startTimeMs - currentTimeMs < ONE_HOURMs) {
    return false;
  }

  return true;
}
