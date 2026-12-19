const test = require("node:test"), assert = require("node:assert");
const { stripIgnored, citedKeys, countCitations } = require("./citation-count.js");
const keys = (s) => citedKeys(stripIgnored(s)).join(" ");
const cases = [
	["grouped keys", "\\cite{a, b,\n c}", "a b c"],
	["variants", "\\citep[see][p.~3]{a} \\textcite{b} \\Citet*{c} \\parencite[{[x]}]{d} \\citeA<e.g.>{e}", "a b c d e"],
	["multicite", "\\cites(pre)(post)[1]{a}[2]{b} \\textcites{c}{d}", "a b c d"],
	["single cite ignores next group", "\\cite{a}{b}", "a"],
	["volcite", "\\volcite{2}[5]{a}", "a"],
	["comments", "% \\cite{x}\n50\\% \\cite{a} \\\\% \\cite{y}\n\\cite{b}%\\cite{z}", "a b"],
	["verbatim", "\\begin{verbatim}\\cite{x}\\end{verbatim}\\verb|\\cite{y}| \\cite{a}", "a"],
	["comment env", "\\begin{comment}\\cite{x}\\end{comment}\\cite{a}", "a"],
	["non-citations", "\\nocite{x} \\citestyle{y} \\setcitestyle{z} \\citetext{see \\citealp{a}}", "a"],
	["macro definitions", "\\newcommand{\\mycite}[1]{\\cite{#1}} \\mycite{a}", "a"],
	["unfinished", "\\cite{a} \\cite{b", "a"],
];
for (const [name, input, want] of cases) test(name, () => assert.equal(keys(input), want));

test("files", () => {
	const fs = {
		"/p/main.tex": "\\cite{a,b}\\input{sec/one}\\include{two}\\import{sec/}{three}\\input{gone}\\end{document}\\cite{x}",
		"/p/sec/one.tex": "\\cite{b,c}\\input{main}",
		"/p/two.tex": "\\cite{constructor}",
		"/p/sec/three.tex": "\\cite{d}",
	};
	const count = (hide) => countCitations("/p/main.tex", (p) => p === hide ? null : fs[p], (p) => p in fs);
	assert.deepEqual(count(), { distinct: 5, total: 6, files: 4, unreadable: 0 });
	assert.deepEqual(count("/p/two.tex"), { distinct: 4, total: 5, files: 3, unreadable: 1 });
});
