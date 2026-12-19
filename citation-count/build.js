// Packs citation-count.js into the macro file that TeXstudio imports.
const fs = require("fs"), path = require("path");
const source = fs.readFileSync(path.join(__dirname, "citation-count.js"), "utf8").trimEnd();
fs.writeFileSync(path.join(__dirname, "citation-count.txsMacro"), JSON.stringify({
	formatVersion: 1,
	name: "Citation count",
	description: ["Shows the number of distinct works cited in the paper on a toolbar"],
	abbrev: "",
	menu: "",
	shortcut: "",
	trigger: "?load-file | ?new-file | ?new-from-template | ?master-changed",
	tag: ["%SCRIPT", ...source.split("\n")],
}, null, 4) + "\n");
