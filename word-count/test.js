const test = require("node:test"), assert = require("node:assert");
const { loadPaper, mainText, countWords, withCommas } = require("./word-count.js");
const run = (files) => countWords(mainText(loadPaper("/p/m.tex", (p) => files[p] ?? null, (p) => p in files)));
const doc = (s) => run({ "/p/m.tex": "\\documentclass{article}\\title{Not me}\n\\begin{document}\n" + s + "\n\\end{document} no no" });
const cases = [
	["plain", "One two  three\nfour.", 4],
	["formatting", "\\textbf{One} \\emph{two three} un\\textit{like}", 4],
	["headings and footnotes", "\\section{Big Title}\\label{s}\nText\\footnote{A note here.} end", 7],
	["citations and references", "As shown~\\cite{a,b}, see \\citep[p.~3]{c}. Table~\\ref{t} shows", 5],
	["comments", "One % two three\ntwo 50\\% \\\\% no\nthree", 4],
	["comment joins lines", "wo%\nrd", 1],
	["floats", "A \\begin{table*}[t]\\caption{x y}\\begin{tabular}{l}a b\\end{tabular}\\end{table*} B \\begin{figure}c d\\end{figure}", 2],
	["captionof", "A \\captionof{table}{x y z} B", 2],
	["stops at references", "One two \\bibliographystyle{x} three \\bibliography{refs} four", 3],
	["stops at appendix", "One \\appendix \\section{More} two", 1],
	["printbibliography", "One \\printbibliography[title=x] two", 1],
	["abstract and lists", "\\begin{abstract}a b\\end{abstract}\\begin{itemize}[leftmargin=*]\\item c\\item d\\end{itemize}", 4],
	["math", "We set $x = 1$ and \\(y\\) so \\[ a b c \\] done \\begin{equation}q r\\end{equation}", 7],
	["links", "See \\url{http://a.b/c d} and \\href{http://x}{this page}", 5],
	["todo and colour", "a \\todo{fix me now} \\textcolor{red}{b c}", 3],
	["accents", "na\\\"{i}ve Universit\\'e \\& 10\\,000", 3],
	["brackets after arguments are text", "{\\color{red}[one two]} \\cite{a} [three] \\begin{minipage}[t]{3cm}four\\end{minipage}", 4],
	["dashes", "a---b -- c", 2],
	["iffalse", "a \\iffalse b c \\fi d", 2],
];
for (const [name, input, want] of cases) test(name, () => assert.equal(doc(input), want));

test("own commands are expanded", () => {
	assert.equal(run({ "/p/m.tex": "\\newcommand{\\tool}{Our Tool\\xspace}\\newcommand\\n{42}\\newcommand{\\hl}[1]{\\textbf{#1}}" +
		"\\begin{document}\\tool is \\n{} times \\hl{very good}\\end{document}" }), 7);
});
test("commands with arguments follow the paper's own definition", () => {
	const paper = (d, b) => run({ "/p/m.tex": d + "\\begin{document}" + b + "\\end{document}" });
	assert.equal(paper("\\newcommand{\\todo}[1]{{\\leavevmode\\color{red}#1}}", "a \\todo{b \\todo{c} d} e"), 5);
	assert.equal(paper("\\newcommand{\\todo}[1]{}", "a \\todo{b c} d"), 2);
	assert.equal(paper("\\newcommand{\\by}[2][some one]{#2 by #1}", "\\by{x} \\by[me]{y}"), 7);
	assert.equal(paper("\\newcommand{\\f}[1]{\\begin{figure}#1\\end{figure}}", "a \\f{b c} d"), 2);
	assert.equal(paper("\\newcommand{\\loop}{x \\loop}", "\\loop") < 20, true);
});
test("included files", () => {
	assert.equal(run({
		"/p/m.tex": "\\IfFileExists{no.tex}{x y}{\\IfFileExists{s/nums.tex}{\\input{s/nums.tex}}{z}}\\begin{document}a \\input{s/one}\\include{two}\\import{s/}{three}\\end{document}",
		"/p/s/nums.tex": "\\newcommand{\\n}{7}", "/p/s/one.tex": "b \\n{} c \\input{m}", "/p/two.tex": " d e", "/p/s/three.tex": " f",
	}), 7);
});
test("thousands separator", () => {
	assert.deepEqual([0, 999, 6020, 12000, 1234567].map(withCommas), ["0", "999", "6,020", "12,000", "1,234,567"]);
});
