import { describe, expect, it } from "vitest";
import { lomeMoment, openState } from "./opening";

const day: [string, string][] = [
  ["08:00", "12:00"],
  ["14:00", "18:00"],
];
// 2026-11-30 is a Monday; Lomé is UTC.
const at = (time: string) => new Date(`2026-11-30T${time}:00Z`);

describe("open now", () => {
  it("says until when it is open", () => {
    expect(openState({ mon: day }, at("09:15"))).toEqual({
      open: true,
      closesAt: "12:00",
    });
    expect(openState({ mon: day }, at("17:59"))).toEqual({
      open: true,
      closesAt: "18:00",
    });
    expect(openState({ mon: [["20:00", "24:00"]] }, at("23:59"))).toEqual({
      open: true,
      closesAt: "24:00",
    });
  });

  it("says when it opens again today, or that it is closed for the day", () => {
    expect(openState({ mon: day }, at("12:00"))).toEqual({
      open: false,
      opensAt: "14:00",
    });
    expect(openState({ mon: day }, at("07:00"))).toEqual({
      open: false,
      opensAt: "08:00",
    });
    expect(openState({ mon: day }, at("18:00"))).toEqual({
      open: false,
      opensAt: null,
    });
    expect(openState({ mon: [] }, at("10:00"))).toEqual({
      open: false,
      opensAt: null,
    });
  });

  it("says nothing when today's hours are not given", () => {
    expect(openState(null, at("10:00"))).toBeNull();
    expect(openState({ tue: day }, at("10:00"))).toBeNull();
  });

  it("reads the day and time in Lomé", () => {
    expect(lomeMoment(new Date("2026-12-07T00:30:00+01:00"))).toEqual({
      day: "sun",
      time: "23:30",
    });
  });
});
