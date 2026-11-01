import { LocalDate } from "./LocalDate";
import { LocalTime } from "./LocalTime";

/** How two people were in touch: by text, by call, or face to face, in order of depth. */
export type Kind = "text" | "call" | "meeting";
export const KINDS: readonly Kind[] = ["text", "call", "meeting"];

export type Company = "one_on_one" | "group";
export type Length = "some_time" | "whole_day";
export type Purpose = "talk" | "activity";
/** Who started it: you or the other person. */
export type Initiator = "me" | "them";
export const INITIATORS: readonly Initiator[] = ["me", "them"];

/** What every kind has: the day, the time of day when it is known (records made before times were kept have none), whether it was one on one or in company, and who started it. */
interface Moment {
	readonly date: LocalDate;
	readonly time?: LocalTime;
	readonly company: Company;
	/** Who started it, when that was marked; marking it is optional. */
	readonly initiated?: Initiator;
}

export type Interaction =
	| (Moment & { readonly kind: "text" })
	| (Moment & { readonly kind: "call"; readonly purpose: Purpose })
	| (Moment & { readonly kind: "meeting"; readonly length: Length });

export type Qualifier = Company | Length | Purpose;

/** What each kind and qualifier is called on screen. */
export type Labels = Readonly<Record<Kind | Qualifier, string>>;

export const DEFAULT_LABELS: Labels = {
	text: "Text",
	call: "Call",
	meeting: "Meeting",
	one_on_one: "One on one",
	group: "In company",
	some_time: "Some time",
	whole_day: "Whole day",
	talk: "Talk",
	activity: "Shared activity",
};

export function sameInteraction(a: Interaction, b: Interaction): boolean {
	if (!a.date.equals(b.date) || a.kind !== b.kind || !sameTime(a.time, b.time) || a.company !== b.company || a.initiated !== b.initiated) return false;
	if (a.kind === "call" && b.kind === "call") return a.purpose === b.purpose;
	if (a.kind === "meeting" && b.kind === "meeting") return a.length === b.length;
	return true;
}

/** The kind, the company, then the qualifiers that are not the usual ones, all in one line: "Meeting, in company, whole day". */
export function describe(interaction: Interaction, labels: Labels): string {
	const parts = [labels[interaction.kind], labels[interaction.company].toLowerCase()];
	if (interaction.kind === "meeting" && interaction.length === "whole_day") parts.push(labels.whole_day.toLowerCase());
	if (interaction.kind === "call" && interaction.purpose === "activity") parts.push(labels.activity.toLowerCase());
	return parts.join(", ");
}

function sameTime(a: LocalTime | undefined, b: LocalTime | undefined): boolean {
	return a && b ? a.equals(b) : a === b;
}
