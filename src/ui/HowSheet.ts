import { App, Notice } from "obsidian";
import { Company, INITIATORS, Initiator, KINDS, Kind, Labels, Length, Purpose, describe } from "../domain/Interaction";
import { LocalDate } from "../domain/LocalDate";
import { DatePicker } from "./DatePicker";
import { TimePicker } from "./TimePicker";
import { LocalTime } from "../domain/LocalTime";
import { INITIATOR_ICONS, KIND_ICONS, QUALIFIER_ICONS, forkRow, iconButton, optionalForkRow, row, sheetHeader, subtleButton } from "./components";
import { longDate } from "./format";
import { HowState, isComplete, toInteraction, withInitiator, withKind } from "./howState";
import { Arrivals } from "./motion";
import { FullSheet, PageDescriptor } from "./sheet";
import { UiContext } from "./UiContext";

export interface HowPerson {
	readonly path: string;
	readonly name: string;
}

/** The forks the How screen asks, for a state: the kind, the company, then what the kind needs, then who started it. */
export function renderForks(parent: HTMLElement, state: HowState, labels: Labels, personName: string, onChange: (next: HowState) => void, arrivals?: Arrivals): void {
	forkRow<Kind>(parent, "How", KINDS.map((kind) => ({ value: kind, text: labels[kind], icon: KIND_ICONS[kind] })), state.kind, (kind) => onChange(withKind(state, kind)), arrivals);
	if (state.kind) {
		const companies: Company[] = ["one_on_one", "group"];
		forkRow<Company>(parent, "Company", companies.map((value) => ({ value, text: labels[value], icon: QUALIFIER_ICONS[value] })), state.company, (company) => onChange({ ...state, company }), arrivals);
	}
	if (state.kind === "call") {
		const purposes: Purpose[] = ["talk", "activity"];
		forkRow<Purpose>(parent, "What for", purposes.map((value) => ({ value, text: labels[value], icon: QUALIFIER_ICONS[value] })), state.purpose, (purpose) => onChange({ ...state, purpose }), arrivals);
	}
	if (state.kind === "meeting") {
		const lengths: Length[] = ["some_time", "whole_day"];
		forkRow<Length>(parent, "Length", lengths.map((value) => ({ value, text: labels[value], icon: QUALIFIER_ICONS[value] })), state.length, (length) => onChange({ ...state, length }), arrivals);
	}
	if (state.kind) {
		const initiators: Record<Initiator, string> = { me: "Me", them: personName };
		const options = INITIATORS.map((value) => ({ value, text: initiators[value], icon: INITIATOR_ICONS[value] }));
		optionalForkRow<Initiator>(parent, "Who started", options, state.initiated, (initiated) => onChange(withInitiator(state, initiated)), arrivals);
	}
}

/** Step two of logging an interaction: how, and what the how asks, then ✓. */
export class HowSheet extends FullSheet {
	protected state: HowState;
	private forks: HTMLElement | null = null;
	private save: HTMLButtonElement | null = null;
	private dateButton: HTMLButtonElement | null = null;
	private timeButton: HTMLButtonElement | null = null;
	/** A write is under way: a second tap must not start another. */
	private busy = false;
	private readonly arrivals = new Arrivals();

	constructor(
		app: App,
		protected readonly ui: UiContext,
		protected person: HowPerson,
		initial?: HowState,
		/** What was typed on Who, so going back shows the same list. */
		protected readonly query = "",
	) {
		super(app, () => ui.sheetHost());
		this.state = initial ?? { date: ui.service.today(), time: ui.service.now() };
	}

	descriptor(): PageDescriptor {
		return { kind: "how", path: this.person.path, name: this.person.name, query: this.query };
	}

	override isGone(): boolean {
		return !this.ui.repository.get(this.person.path);
	}

	/** The person's note is gone: there is nothing left to log to, so the sheet steps back to the list. */
	override refresh(): void {
		if (this.isGone()) this.close();
	}

	/** The person's note was renamed or moved: the sheet follows it, so ✓ writes to it where it is now. */
	override moved(from: string, to: string): void {
		if (this.person.path !== from) return;
		const entry = this.ui.repository.get(to);
		this.person = { path: to, name: entry?.kind === "ok" ? entry.person.name : this.person.name };
		this.changed();
		this.redraw();
	}

	protected get title(): string {
		return "New interaction";
	}

	protected get backIcon(): "x" | "chevron-left" {
		return "chevron-left";
	}

	/** Back to Who: the step behind in the tab's history when it is Who, a fresh Who when How was opened straight away. */
	dismiss(): void {
		if (this.previousPage()?.kind === "who") this.goBack();
		else this.ui.newInteraction(this.query);
	}

	protected fill(content: HTMLElement): void {
		sheetHeader(content, {
			left: { icon: this.backIcon, label: "Back", onClick: () => this.dismiss() },
			title: this.title,
			subtitle: (parent) => {
				const line = parent.createDiv("ft-sheet-subtitle");
				this.dateButton = subtleButton(line, this.dateText(), "Change the date", () => this.pickDate());
				this.timeButton = subtleButton(line, this.timeText(), "Change the time", () => this.pickTime());
			},
			right: (parent) => {
				this.rightActions(parent);
				this.save = iconButton(parent, "check", "Save", () => void this.submit(), true);
			},
		});
		const body = content.createDiv("ft-sheet-body");
		row(body, {
			circle: { initial: this.person.name.slice(0, 1).toUpperCase() },
			title: this.person.name,
			trailing: "chevron",
			onClick: () => this.ui.openPerson(this.person.path),
		});
		this.forks = body.createDiv("ft-forks");
		this.render();
	}

	/** What stands left of ✓ in the header; nothing on a new interaction. */
	protected rightActions(_parent: HTMLElement): void {}

	protected async submit(): Promise<void> {
		if (!isComplete(this.state)) return;
		await this.run(async () => {
			const interaction = toInteraction(this.state);
			const added = await this.ui.service.addInteraction(this.person.path, interaction);
			this.ui.offerUndo({
				text: `${this.person.name}: ${describe(interaction, this.ui.settings().labels)}`,
				undo: () => this.ui.service.removeInteraction(this.person.path, added.index, interaction),
			});
		});
	}

	/** Runs an action that writes the note, with ✓ held down meanwhile; on success the sheet closes, on failure it stays with a notice. */
	protected async run(action: () => Promise<unknown>): Promise<void> {
		if (this.busy) return;
		this.busy = true;
		if (this.save) this.save.disabled = true;
		try {
			await action();
			this.close();
		} catch (error) {
			new Notice(error instanceof Error ? error.message : String(error));
			if (this.save) this.save.disabled = !isComplete(this.state);
		} finally {
			this.busy = false;
		}
	}

	private render(): void {
		const forks = this.forks;
		if (!forks) return;
		forks.empty();
		this.arrivals.begin();
		renderForks(
			forks,
			this.state,
			this.ui.settings().labels,
			this.person.name,
			(next) => {
				this.state = next;
				this.render();
			},
			this.arrivals,
		);
		if (this.save) this.save.disabled = !isComplete(this.state);
		this.dateButton?.querySelector("span")?.setText(this.dateText());
		this.timeButton?.querySelector("span")?.setText(this.timeText());
	}

	/** "18:40", or "No time" for a record made before times were kept. */
	private timeText(): string {
		return this.state.time ? this.state.time.toString() : "No time";
	}

	private pickTime(): void {
		new TimePicker(this.app, this.state.time, this.ui.service.now(), (time: LocalTime) => {
			this.state = { ...this.state, time };
			this.render();
		}).open();
	}

	private dateText(): string {
		return longDate(this.state.date, this.ui.service.today());
	}

	private pickDate(): void {
		new DatePicker(this.app, this.state.date, this.ui.service.today(), (date: LocalDate) => {
			this.state = { ...this.state, date };
			this.render();
		}).open();
	}
}
