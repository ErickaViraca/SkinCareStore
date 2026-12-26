import { describe, expect, it } from "vitest";

import { formatIsoDate, isIsoDate, todayInBolivia } from "@/lib/dates";

describe("fechas en Bolivia", () => {
  it("hoy usa la hora de Bolivia (UTC−4), no la de UTC", () => {
    expect(todayInBolivia(new Date("2026-12-27T02:30:00Z"))).toBe("2026-12-26");
    expect(todayInBolivia(new Date("2026-12-27T04:30:00Z"))).toBe("2026-12-27");
  });

  it("reconoce fechas reales", () => {
    expect(isIsoDate("2026-02-28")).toBe(true);
    expect(isIsoDate("2028-02-29")).toBe(true);
    expect(isIsoDate("2026-02-31")).toBe(false);
    expect(isIsoDate("26/12/2026")).toBe(false);
  });

  it("muestra día/mes/año", () => {
    expect(formatIsoDate("2026-12-26")).toBe("26/12/2026");
    expect(formatIsoDate("otra cosa")).toBe("otra cosa");
  });
});
