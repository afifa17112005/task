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
});
