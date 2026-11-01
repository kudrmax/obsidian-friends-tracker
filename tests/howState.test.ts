import { describe, expect, it } from "vitest";
import { DomainError } from "../src/domain/DomainError";
import { LocalTime } from "../src/domain/LocalTime";
import { HowState, fromInteraction, isComplete, toInteraction, withInitiator, withKind } from "../src/ui/howState";
import { d } from "./support/dates";

const date = d("2026-10-26");

describe("a new interaction's state", () => {
	it("is complete for a text as soon as the kind and the company are picked", () => {
		expect(isComplete({ date })).toBe(false);
		expect(isComplete({ date, kind: "text" })).toBe(false);
		expect(isComplete({ date, kind: "text", company: "one_on_one" })).toBe(true);
	});

	it("needs the company of every kind", () => {
		expect(isComplete({ date, kind: "call", purpose: "talk" })).toBe(false);
		expect(isComplete({ date, kind: "meeting", length: "some_time" })).toBe(false);
		expect(() => toInteraction({ date, kind: "text" })).toThrow(DomainError);
	});

	it("needs the purpose of a call", () => {
		expect(isComplete({ date, kind: "call", company: "one_on_one" })).toBe(false);
		expect(isComplete({ date, kind: "call", company: "one_on_one", purpose: "talk" })).toBe(true);
	});

	it("needs both the company and the length of a meeting", () => {
		expect(isComplete({ date, kind: "meeting", company: "group" })).toBe(false);
		expect(isComplete({ date, kind: "meeting", company: "group", length: "whole_day" })).toBe(true);
	});

	it("turns into an interaction only when complete", () => {
		const state: HowState = { date, kind: "meeting", company: "one_on_one", length: "some_time", purpose: "activity" };
		expect(toInteraction(state)).toEqual({ date, kind: "meeting", company: "one_on_one", length: "some_time" });
		expect(() => toInteraction({ date, kind: "call", company: "one_on_one" })).toThrow(DomainError);
	});

	it("carries the time of day both ways, and no time when a record has none", () => {
		const time = LocalTime.of(18, 40);
		expect(toInteraction({ date, time, kind: "text", company: "one_on_one" })).toEqual({ date, time, kind: "text", company: "one_on_one" });
		expect(toInteraction({ date, kind: "call", company: "one_on_one", purpose: "talk" })).toEqual({ date, kind: "call", company: "one_on_one", purpose: "talk" });
		expect(fromInteraction({ date, time, kind: "meeting", company: "group", length: "whole_day" })).toEqual({ date, time, kind: "meeting", company: "group", length: "whole_day" });
		expect(fromInteraction({ date, kind: "text", company: "one_on_one" }).time).toBeUndefined();
	});

	it("keeps the day, the time and the company when the kind changes, and forgets the old kind's answers", () => {
		const time = LocalTime.of(9, 15);
		expect(withKind({ date, time, kind: "call", company: "group", purpose: "activity" }, "meeting")).toEqual({ date, time, kind: "meeting", company: "group" });
		expect(withKind({ date, kind: "call" }, "text")).toEqual({ date, kind: "text" });
		expect(withKind({ date, kind: "text", company: "one_on_one" }, "call")).toEqual({ date, kind: "call", company: "one_on_one" });
	});

	it("leaves who started optional, keeps it across a change of kind and carries it both ways", () => {
		const state: HowState = { date, kind: "text", company: "one_on_one", initiated: "me" };
		expect(isComplete({ date, kind: "text", company: "one_on_one" })).toBe(true);
		expect(toInteraction(state)).toEqual({ date, kind: "text", company: "one_on_one", initiated: "me" });
		expect(fromInteraction({ date, kind: "call", company: "one_on_one", purpose: "talk", initiated: "them" })).toEqual({ date, kind: "call", company: "one_on_one", purpose: "talk", initiated: "them" });
		expect(withKind(state, "call")).toEqual({ date, kind: "call", company: "one_on_one", initiated: "me" });
	});

	it("picks who started, switches it, and unpicks it on a second tap of the same answer", () => {
		const picked = withInitiator({ date, kind: "text", company: "one_on_one" }, "them");
		expect(picked).toEqual({ date, kind: "text", company: "one_on_one", initiated: "them" });
		expect(withInitiator(picked, "me")).toEqual({ date, kind: "text", company: "one_on_one", initiated: "me" });
		expect(withInitiator(picked, "them")).toEqual({ date, kind: "text", company: "one_on_one" });
	});
});
