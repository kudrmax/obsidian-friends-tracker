// One-time migration for 0.7.0, where every kind got a company: texts and calls logged before it are marked one on one.
// Run inside Obsidian with the plugin enabled: obsidian eval code="$(cat scripts/migrate-company.js)"
// Set DRY_RUN to true to only count what would change.
(async () => {
	const DRY_RUN = false;
	const plugin = app.plugins.plugins["friends-tracker"];
	if (!plugin) return "friends-tracker is not enabled";
	const keys = plugin.config.properties;
	const migrated = new Set([keys.kinds.text, keys.kinds.call]);
	const needsCompany = (item) =>
		typeof item === "object" && item !== null && !Array.isArray(item) && migrated.has(item[keys.kind]) && (item[keys.company] === undefined || item[keys.company] === null);
	const withCompany = (item) => {
		const out = {};
		for (const [key, value] of Object.entries(item)) {
			out[key] = value;
			if (key === keys.kind) out[keys.company] = keys.companies.one_on_one;
		}
		return out;
	};
	let records = 0;
	const notes = [];
	for (const file of app.vault.getMarkdownFiles()) {
		const list = app.metadataCache.getFileCache(file)?.frontmatter?.[keys.interactions];
		if (!Array.isArray(list) || !list.some(needsCompany)) continue;
		let changed = 0;
		const write = (frontmatter) => {
			const items = frontmatter[keys.interactions];
			if (!Array.isArray(items)) return;
			changed = items.filter(needsCompany).length;
			if (!DRY_RUN) frontmatter[keys.interactions] = items.map((item) => (needsCompany(item) ? withCompany(item) : item));
		};
		if (DRY_RUN) write(structuredClone(app.metadataCache.getFileCache(file).frontmatter));
		else await app.fileManager.processFrontMatter(file, write);
		records += changed;
		notes.push(`${file.path}: ${changed}`);
	}
	return `${DRY_RUN ? "Would mark" : "Marked"} ${records} records one on one in ${notes.length} notes\n${notes.join("\n")}`;
})();
