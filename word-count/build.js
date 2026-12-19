// Packs word-count.js into the macro file that TeXstudio imports.
const fs = require("fs"), path = require("path");
const source = fs.readFileSync(path.join(__dirname, "word-count.js"), "utf8").trimEnd();
fs.writeFileSync(path.join(__dirname, "word-count.txsMacro"), JSON.stringify({
	formatVersion: 1,
	name: "Word count",
	description: ["Shows the number of words in the main text of the paper on a toolbar"],
	abbrev: "",
	menu: "",
	shortcut: "",
	trigger: "?load-file | ?new-file | ?new-from-template | ?master-changed",
	tag: ["%SCRIPT", ...source.split("\n")],
}, null, 4) + "\n");
