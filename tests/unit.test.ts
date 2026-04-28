import { describe, it, expect } from "vitest";
import {
  canPatientBookSlot,
  canPatientBookDoctor,
  canCancelByStatus,
  canCancelByTime
} from "../lib/appointment-rules";

describe("Appointment Rules Unit Tests", () => {
  it("A patient cannot book an already booked slot", () => {
    expect(canPatientBookSlot({ is_booked: true })).toBe(false);
    expect(canPatientBookSlot({ is_booked: false })).toBe(true);
  });

  it("A patient cannot book another appointment with the same doctor if they already have an active appointment", () => {
    // Has an active appointment -> cannot book
    expect(canPatientBookDoctor([{ status: "active" }])).toBe(false);
    
    // Has done/cancelled appointments but NO active ones -> can book
    expect(canPatientBookDoctor([{ status: "done" }, { status: "cancelled" }])).toBe(true);
    
    // Empty array (no previous appointments) -> can book
    expect(canPatientBookDoctor([])).toBe(true);
  });

  it("A patient cannot cancel an appointment that is already done or cancelled", () => {
    expect(canCancelByStatus("done")).toBe(false);
    expect(canCancelByStatus("cancelled")).toBe(false);
    expect(canCancelByStatus("active")).toBe(true);
  });

  it("A patient cannot cancel an appointment starting in less than 1 hour, exception: doctors can cancel anytime", () => {
    const currentTimeMs = new Date("2023-10-10T10:00:00Z").getTime();
    
    // Patient attempting to cancel an appointment starting exactly 30 minutes from now
    const appointmentStartTime30Mins = new Date("2023-10-10T10:30:00Z").toISOString();
    expect(canCancelByTime(appointmentStartTime30Mins, "patient", currentTimeMs)).toBe(false);

    // Patient attempting to cancel an appointment starting exactly 2 hours from now
    const appointmentStartTime2Hours = new Date("2023-10-10T12:00:00Z").toISOString();
    expect(canCancelByTime(appointmentStartTime2Hours, "patient", currentTimeMs)).toBe(true);

    // Doctor attempting to cancel an appointment starting exactly 30 minutes from now (EXCEPTION check)
    expect(canCancelByTime(appointmentStartTime30Mins, "doctor", currentTimeMs)).toBe(true);
  });
});
