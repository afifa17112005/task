import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { POST as bookPOST } from "../app/api/appointments/book/route";
import { POST as cancelPOST } from "../app/api/appointments/cancel/route";
import { supabaseAdmin } from "../lib/supabaseAdmin";

// Mock supabase client
vi.mock("../lib/supabaseAdmin", () => {
  return {
    supabaseAdmin: {
      from: vi.fn(),
    },
  };
});

describe("Integration Tests - API Routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("Booking Flow: A valid patient books an available slot", async () => {
    // Setup Mocks
    const _reqBody = {
      patient_id: "patient-1",
      doctor_id: "doctor-1",
      slot_id: "slot-1",
    };

    const mockReq = new NextRequest("http://localhost:3000/api/appointments/book", {
      method: "POST",
      body: JSON.stringify(_reqBody),
    });

    const mockSelect = vi.fn();
    const mockEq = vi.fn();
    const mockInsert = vi.fn();
    const mockUpdate = vi.fn();

    // supabase.from()
    (supabaseAdmin.from as any).mockImplementation((table: string) => {
      if (table === "slots") {
        return {
          select: () => ({ data: [{ id: "slot-1", is_booked: false }], error: null }),
          update: mockUpdate.mockReturnValue({ eq: vi.fn().mockResolvedValue({ error: null }) })
        };
      }
      if (table === "appointments") {
        return {
          select: mockSelect.mockReturnValue({
            eq: vi.fn().mockReturnValue({
              eq: vi.fn().mockResolvedValue({ data: [], error: null }) // No active bookings
            }),
          }),
          insert: mockInsert.mockReturnValue({
            select: vi.fn().mockReturnValue({
              single: vi.fn().mockResolvedValue({ data: { id: "new-appt" }, error: null })
            })
          }),
        };
      }
    });

    const response = await bookPOST(mockReq);
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.message).toBe("Appointment booked successfully");
    expect(mockInsert).toHaveBeenCalledWith([
      {
        patient_id: "patient-1",
        doctor_id: "doctor-1",
        slot_id: "slot-1",
        status: "active",
      },
    ]);
  });

  it("Cancellation Flow: A valid cancellation request", async () => {
    // Setup Mocks
    const _reqBody = {
      appointmentId: "appt-1",
      action: "cancel",
      role: "patient",
    };

    const mockReq = new NextRequest("http://localhost:3000/api/appointments/cancel", {
      method: "POST",
      body: JSON.stringify(_reqBody),
    });

    const futureTime = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(); // 2 hours from now

    // supabase.from()
    const mockUpdateAppt = vi.fn().mockReturnValue({ eq: vi.fn().mockResolvedValue({ error: null }) });
    const mockUpdateSlot = vi.fn().mockReturnValue({ eq: vi.fn().mockResolvedValue({ error: null }) });

    (supabaseAdmin.from as any).mockImplementation((table: string) => {
      if (table === "appointments") {
        return {
          select: () => ({
            eq: () => ({
               single: vi.fn().mockResolvedValue({
                 data: { id: "appt-1", status: "active", slot_id: "slot-1", slots: { start_time: futureTime } },
                 error: null
               })
            })
          }),
          update: mockUpdateAppt,
        };
      }
      if (table === "slots") {
        return {
          update: mockUpdateSlot,
        };
      }
    });

    const response = await cancelPOST(mockReq);
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.message).toBe("Appointment cancelled successfully");
    expect(mockUpdateAppt).toHaveBeenCalledWith({ status: "cancelled" });
    expect(mockUpdateSlot).toHaveBeenCalledWith({ is_booked: false });
  });

  it("Booking Flow: A patient tries to book an already booked slot", async () => {
    const _reqBody = {
      patient_id: "patient-1",
      doctor_id: "doctor-1",
      slot_id: "slot-booked",
    };

    const mockReq = new NextRequest("http://localhost:3000/api/appointments/book", {
      method: "POST",
      body: JSON.stringify(_reqBody),
    });

    (supabaseAdmin.from as any).mockImplementation((table: string) => {
      if (table === "slots") {
        return {
          select: () => ({ data: [{ id: "slot-booked", is_booked: true }], error: null }),
        };
      }
    });

    const response = await bookPOST(mockReq);
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data.error).toBe("Slot already booked");
  });

  it("Booking Flow: A patient tries to book another appointment with the same doctor when they already have an active one", async () => {
    const _reqBody = {
      patient_id: "patient-1",
      doctor_id: "doctor-1",
      slot_id: "slot-1",
    };

    const mockReq = new NextRequest("http://localhost:3000/api/appointments/book", {
      method: "POST",
      body: JSON.stringify(_reqBody),
    });

    (supabaseAdmin.from as any).mockImplementation((table: string) => {
      if (table === "slots") {
        return {
          select: () => ({ data: [{ id: "slot-1", is_booked: false }], error: null }),
        };
      }
      if (table === "appointments") {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              eq: vi.fn().mockResolvedValue({ data: [{ status: "active" }], error: null })
            })
          })
        };
      }
    });

    const response = await bookPOST(mockReq);
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data.error).toBe("Already have an active appointment with this doctor");
  });

  it("Cancellation Flow: A patient tries to cancel an appointment less than 1 hour before it starts", async () => {
    const _reqBody = {
      appointmentId: "appt-1",
      action: "cancel",
      role: "patient",
    };

    const mockReq = new NextRequest("http://localhost:3000/api/appointments/cancel", {
      method: "POST",
      body: JSON.stringify(_reqBody),
    });

    const closeTime = new Date(Date.now() + 30 * 60 * 1000).toISOString(); // 30 minutes from now

    (supabaseAdmin.from as any).mockImplementation((table: string) => {
      if (table === "appointments") {
        return {
          select: () => ({
            eq: () => ({
               single: vi.fn().mockResolvedValue({
                 data: { id: "appt-1", status: "active", slot_id: "slot-1", slots: { start_time: closeTime } },
                 error: null
               })
            })
          })
        };
      }
    });

    const response = await cancelPOST(mockReq);
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data.error).toBe("Patients cannot cancel appointments starting in less than 1 hour");
  });

  it("Cancellation Flow: A patient tries to cancel an already cancelled or done appointment", async () => {
    const _reqBody = {
      appointmentId: "appt-1",
      action: "cancel",
      role: "patient",
    };

    const mockReq = new NextRequest("http://localhost:3000/api/appointments/cancel", {
      method: "POST",
      body: JSON.stringify(_reqBody),
    });

    const futureTime = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(); // 2 hours from now

    (supabaseAdmin.from as any).mockImplementation((table: string) => {
      if (table === "appointments") {
        return {
          select: () => ({
            eq: () => ({
               single: vi.fn().mockResolvedValue({
                 data: { id: "appt-1", status: "cancelled", slot_id: "slot-1", slots: { start_time: futureTime } },
                 error: null
               })
            })
          })
        };
      }
    });

    const response = await cancelPOST(mockReq);
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data.error).toBe("Cannot change appointment because it is already cancelled");
  });

  it("Booking Flow: Missing required fields", async () => {
    const mockReq = new NextRequest("http://localhost:3000/api/appointments/book", {
      method: "POST",
      body: JSON.stringify({ patient_id: "patient-1" }), // Missing doctor_id and slot_id
    });
    const response = await bookPOST(mockReq);
    expect(response.status).toBe(400);
  });

  it("Booking Flow: Error fetching slots", async () => {
    const mockReq = new NextRequest("http://localhost:3000/api/appointments/book", {
      method: "POST",
      body: JSON.stringify({ patient_id: "p1", doctor_id: "d1", slot_id: "s1" }),
    });
    (supabaseAdmin.from as any).mockImplementation(() => ({
      select: () => ({ error: new Error("DB error") })
    }));
    const response = await bookPOST(mockReq);
    expect(response.status).toBe(500);
  });

  it("Booking Flow: Slot not found", async () => {
    const mockReq = new NextRequest("http://localhost:3000/api/appointments/book", {
      method: "POST",
      body: JSON.stringify({ patient_id: "p1", doctor_id: "d1", slot_id: "s1" }),
    });
    (supabaseAdmin.from as any).mockImplementation(() => ({
      select: () => ({ data: [], error: null })
    }));
    const response = await bookPOST(mockReq);
    expect(response.status).toBe(404);
  });

  it("Booking Flow: Insert error", async () => {
    const mockReq = new NextRequest("http://localhost:3000/api/appointments/book", {
      method: "POST",
      body: JSON.stringify({ patient_id: "p1", doctor_id: "d1", slot_id: "s1" }),
    });
    (supabaseAdmin.from as any).mockImplementation((table: string) => {
      if (table === "slots") return { select: () => ({ data: [{ id: "s1", is_booked: false }], error: null }) };
      if (table === "appointments") return {
        select: vi.fn().mockReturnValue({ eq: vi.fn().mockReturnValue({ eq: vi.fn().mockResolvedValue({ data: [], error: null }) }) }),
        insert: vi.fn().mockReturnValue({ select: vi.fn().mockReturnValue({ single: vi.fn().mockResolvedValue({ error: new Error("Insert failed") }) }) })
      };
    });
    const response = await bookPOST(mockReq);
    expect(response.status).toBe(500);
  });

  it("Booking Flow: Internal server error", async () => {
    const mockReq = new NextRequest("http://localhost:3000/api/appointments/book", {
      method: "POST",
      body: "invalid json",
    });
    const response = await bookPOST(mockReq);
    expect(response.status).toBe(500);
  });

  it("Cancellation Flow: Missing required fields", async () => {
    const mockReq = new NextRequest("http://localhost:3000/api/appointments/cancel", {
      method: "POST",
      body: JSON.stringify({ appointmentId: "appt-1" }),
    });
    const response = await cancelPOST(mockReq);
    expect(response.status).toBe(400);
  });

  it("Cancellation Flow: Appointment not found", async () => {
    const mockReq = new NextRequest("http://localhost:3000/api/appointments/cancel", {
      method: "POST",
      body: JSON.stringify({ appointmentId: "appt-1", action: "cancel", role: "patient" }),
    });
    (supabaseAdmin.from as any).mockImplementation(() => ({
      select: () => ({ eq: () => ({ single: vi.fn().mockResolvedValue({ error: new Error("Not found") }) }) })
    }));
    const response = await cancelPOST(mockReq);
    expect(response.status).toBe(404);
  });

  it("Cancellation Flow: Failed to update appointment status", async () => {
    const mockReq = new NextRequest("http://localhost:3000/api/appointments/cancel", {
      method: "POST",
      body: JSON.stringify({ appointmentId: "appt-1", action: "cancel", role: "patient" }),
    });
    const futureTime = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
    (supabaseAdmin.from as any).mockImplementation((table: string) => {
      if (table === "appointments") return {
        select: () => ({ eq: () => ({ single: vi.fn().mockResolvedValue({ data: { id: "appt-1", status: "active", slots: { start_time: futureTime } }, error: null }) }) }),
        update: vi.fn().mockReturnValue({ eq: vi.fn().mockResolvedValue({ error: new Error("Update failed") }) })
      };
    });
    const response = await cancelPOST(mockReq);
    expect(response.status).toBe(500);
  });

  it("Cancellation Flow: Internal server error", async () => {
    const mockReq = new NextRequest("http://localhost:3000/api/appointments/cancel", {
      method: "POST",
      body: "invalid json",
    });
    const response = await cancelPOST(mockReq);
    expect(response.status).toBe(500);
  });

  it("Cancellation Flow: Doctor marks appointment as done", async () => {
    const mockReq = new NextRequest("http://localhost:3000/api/appointments/cancel", {
      method: "POST",
      body: JSON.stringify({ appointmentId: "appt-1", action: "done", role: "doctor" }),
    });
    const pastTime = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
    (supabaseAdmin.from as any).mockImplementation((table: string) => {
      if (table === "appointments") return {
        select: () => ({ eq: () => ({ single: vi.fn().mockResolvedValue({ data: { id: "appt-1", status: "active", slots: { start_time: pastTime } }, error: null }) }) }),
        update: vi.fn().mockReturnValue({ eq: vi.fn().mockResolvedValue({ error: null }) })
      };
    });
    const response = await cancelPOST(mockReq);
    expect(response.status).toBe(200);
  });
});
