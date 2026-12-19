// Word counter for TeXstudio: shows "Words: N" on a toolbar and in the Tools menu.
// N = words in the main text, like "wc -w" on the paper without its LaTeX commands,
// references, tables, figures, captions and appendices.

// --- Parsing -----------------------------------------------------------------

// Environments that are left out completely (also with a star).
var DROP_ENVIRONMENTS = ("figure table teaserfigure marginfigure margintable wrapfigure wraptable sidewaysfigure " +
	"sidewaystable subfigure subtable longtable longtblr supertabular tabular tabularx tabulary tblr tikzpicture picture " +
	"algorithm algorithmic algorithm2e lstlisting minted verbatim Verbatim comment CCSXML thebibliography appendices " +
	"equation align gather multline eqnarray displaymath math flalign alignat").split(" ");

// Commands whose arguments are not text, with the number of {arguments} to skip.
var DROP_ARGUMENTS = {};
("label ref eqref autoref cref Cref pageref nameref vref Vref input include includegraphics bibliographystyle vspace hspace " +
	"caption captionsetup todo pagestyle thispagestyle color definecolor:3 setlength:2 addtolength:2 setcounter:2 " +
	"addtocounter:2 hypersetup graphicspath usepackage href:1 textcolor:1 colorbox:1 fcolorbox:2 rule:2 captionof:2 " +
	"addcontentsline:3 title subtitle author affiliation email orcid authornote authornotemark date keywords ccsdesc " +
	"acmConference:3 acmDOI acmISBN acmYear acmJournal setcopyright copyrightyear received renewcommand:2 newcommand:2 " +
	"providecommand:2 resizebox:2 scalebox:1 raisebox:1 parbox:1 hyphenation phantom hphantom vphantom index glsadd " +
	"fontsize:2 selectlanguage markboth:2 markright urlstyle theoremstyle newtheorem:2 enlargethispage").split(" ").forEach(function (entry) {
	var parts = entry.split(":");
	DROP_ARGUMENTS[parts[0]] = Number(parts[1] || 1);
});

// Commands that end the word before them and start a new one.
var BLOCKS = /^(part|chapter|(sub)*section|(sub)?paragraph|footnote|footnotetext|thanks|item|par|newline|linebreak|quad|qquad|newpage|clearpage|maketitle)$/;

function stripComments(text) {
	text = text.replace(/\r\n?/g, "\n");
	// Verbatim first: a % inside it is not a comment.
	text = text.replace(/\\begin\{(verbatim\*?|Verbatim|lstlisting|minted)\}[\s\S]*?\\end\{\1\}/g, " ");
	text = text.replace(/\\(?:verb\*?|lstinline)([^a-zA-Z\s*{\[])[^\n]*?\1/g, "verb");
	// An escaped \% is text, but \\% is a line break followed by a comment. A comment
	// also swallows its line break.
	text = text.replace(/(^|[^\\])((?:\\\\)*)%[^\n]*(?:\n[ \t]*(?!\s))?/gm, "$1$2");
	return text.replace(/\\iffalse\b[\s\S]*?\\fi\b/g, " ");
}

function skipSpace(s, i) {
	while (i < s.length && /\s/.test(s.charAt(i))) i++;
	return i;
}

// s[i] is "{" or "["; returns the index after its partner, or -1.
function skipGroup(s, i) {
	var close = s.charAt(i) === "{" ? "}" : "]";
	var braces = 0;
	for (var j = i + 1; j < s.length; j++) {
		var c = s.charAt(j);
		if (c === "\\") j++;
		else if (c === close && braces === 0) return j + 1;
		else if (c === "{") braces++;
		else if (c === "}" && --braces < 0) return -1;
	}
	return -1;
}

// Skips "count" {arguments} after position i and the [options] before them. With
// count 0 it skips only [options].
function skipArguments(s, i, count) {
	for (;;) {
		var j = skipSpace(s, i);
		var c = s.charAt(j);
		if (c !== "[" && !(c === "{" && count > 0)) return i;
		j = skipGroup(s, j);
		if (j < 0) return i;
		i = j;
		if (c === "{" && --count === 0) return i; // a [ after this is text
	}
}

function folderOf(path) {
	return path.substring(0, path.lastIndexOf("/") + 1);
}

function normalize(path) {
	var out = [];
	path.replace(/\\/g, "/").split("/").forEach(function (part, i) {
		if (part === ".." && out.length > 1) out.pop();
		else if (part !== "." && (part !== "" || i === 0)) out.push(part);
	});
	return out.join("/");
}

// The paper as one text, with all included files in place.
// read(path) returns the text, or null if unreadable; exists(path) is a boolean.
function loadPaper(rootPath, read, exists) {
	function locate(name, currentDir) {
		if (/[#\\]/.test(name)) return null;
		var bases = /^(\/|[a-zA-Z]:)/.test(name) ? [""] : [folderOf(rootPath), currentDir];
		for (var i = 0; i < bases.length; i++) {
			var path = normalize(bases[i] + name);
			if (exists(path + ".tex")) return path + ".tex";
			if (/\.[^\/.]+$/.test(path) && exists(path)) return path;
		}
		return null;
	}

	function load(path, parents) {
		if (parents.indexOf(path) >= 0) return "";
		var text = read(path);
		if (text === null) return "";
		return expand(stripComments(text), folderOf(path), parents.concat(path));
	}

	function expand(text, dir, parents) {
		var out = "", pos = 0, m;
		var command = /\\(IfFileExists|(?:sub)?(?:import|inputfrom|includefrom)\*?|input|include|subfile|subfileinclude)(?![a-zA-Z])\s*/g;
		while ((m = command.exec(text)) !== null) {
			var i = command.lastIndex, groups = [];
			var wanted = m[1] === "IfFileExists" ? 3 : /import|from/.test(m[1]) ? 2 : 1;
			while (groups.length < wanted && text.charAt(skipSpace(text, i)) === "{") {
				i = skipSpace(text, i);
				var end = skipGroup(text, i);
				if (end < 0) break;
				groups.push(text.substring(i + 1, end - 1));
				i = end;
			}
			if (wanted === 1 && groups.length === 0) { // \input file
				var plain = /^[^\s{}\\]+/.exec(text.substring(i));
				if (plain) { groups.push(plain[0]); i += plain[0].length; }
			}
			if (groups.length < wanted) continue;
			out += text.substring(pos, m.index);
			if (wanted === 3) {
				out += expand(locate(groups[0].trim(), dir) ? groups[1] : groups[2], dir, parents);
			} else {
				var name = groups[groups.length - 1].trim();
				if (wanted === 2) name = groups[0].trim().replace(/\/?$/, "/") + name;
				var target = locate(name, dir);
				if (target) out += load(target, parents);
			}
			pos = command.lastIndex = i;
		}
		return out + text.substring(pos);
	}

	return load(rootPath, []);
}

// Commands that the paper defines itself, such as \newcommand{\tool}{Our Tool} or
// \newcommand{\todo}[1]{{\color{red}#1}}, as { count, fallback, body }. "fallback" is
// the default of an optional first argument, or null.
function definitions(source) {
	var defs = {}, m;
	var definition = /\\((?:re)?newcommand\*?|providecommand\*?|DeclareRobustCommand\*?|def)\s*(?:\{\s*\\([a-zA-Z]+)\s*\}|\\([a-zA-Z]+))\s*(?:\[(\d)\]\s*)?(?=[\[{])/g;
	while ((m = definition.exec(source)) !== null) {
		var i = definition.lastIndex, fallback = null, end;
		if (source.charAt(i) === "[") {
			end = skipGroup(source, i);
			if (end < 0) continue;
			fallback = source.substring(i + 1, end - 1);
			i = skipSpace(source, end);
		}
		end = source.charAt(i) === "{" ? skipGroup(source, i) : -1;
		if (end < 0) continue;
		var key = "$" + (m[2] || m[3]);
		if (/^provide/.test(m[1]) && defs[key]) continue;
		defs[key] = { count: Number(m[4] || 0), fallback: fallback, body: source.substring(i + 1, end - 1) };
	}
	return defs;
}

// Fills in the arguments found at position i; returns { text, end }.
function applyDefinition(def, s, i) {
	var values = [], end = i;
	if (def.count > 0 && def.fallback !== null) {
		var o = skipSpace(s, i);
		var close = s.charAt(o) === "[" ? skipGroup(s, o) : -1;
		values.push(close > 0 ? s.substring(o + 1, close - 1) : def.fallback);
		if (close > 0) end = close;
	}
	while (values.length < def.count) {
		var start = skipSpace(s, end);
		var stop = s.charAt(start) === "{" ? skipGroup(s, start) : -1;
		if (stop < 0) break;
		values.push(s.substring(start + 1, stop - 1));
		end = stop;
	}
	var text = def.body.replace(/#(\d)/g, function (all, n) { return values[n - 1] || ""; });
	// LaTeX skips spaces after a command without arguments, unless it ends with \xspace.
	if (def.count === 0 && !/\\xspace\s*$/.test(def.body)) end = skipSpace(s, end);
	return { text: text, end: end };
}

function dropEnvironments(text) {
	var out = "", pos = 0, m;
	var begin = /\\begin\s*\{([a-zA-Z0-9]+)(\*?)\}/g;
	while ((m = begin.exec(text)) !== null) {
		if (DROP_ENVIRONMENTS.indexOf(m[1]) < 0) continue;
		var edge = new RegExp("\\\\(begin|end)\\s*\\{" + m[1] + (m[2] ? "\\*" : "") + "\\}", "g");
		edge.lastIndex = begin.lastIndex;
		var depth = 1, e;
		while (depth > 0 && (e = edge.exec(text)) !== null) depth += e[1] === "begin" ? 1 : -1;
		if (depth > 0) continue; // never closed
		out += text.substring(pos, m.index) + " ";
		pos = begin.lastIndex = edge.lastIndex;
	}
	return out + text.substring(pos);
}

// Readable text without LaTeX commands.
function plainText(s, defs, depth) {
	var out = "", i = 0;
	if (depth > 0) s = dropEnvironments(s);
	while (i < s.length) {
		var c = s.charAt(i);
		if (c === "~" || c === "&") { out += " "; i++; continue; }
		if (c === "{" || c === "}") { i++; continue; }
		if (c === "$") {
			var display = s.charAt(i + 1) === "$";
			var math = display ? /^\$\$[\s\S]*?\$\$/ : /^\$(?:\\[\s\S]|[^$\\])*\$/;
			var found = math.exec(s.substring(i));
			out += display ? " " : "x"; // an inline formula is part of the sentence: one word
			i += found ? found[0].length : 1;
			continue;
		}
		if (c !== "\\") { out += c; i++; continue; }

		var name = /^[a-zA-Z@]+/.exec(s.substring(i + 1, i + 60));
		if (!name) {
			var symbol = s.charAt(i + 1);
			i += 2;
			if (symbol === "[" || symbol === "(") {
				var close = s.indexOf(symbol === "[" ? "\\]" : "\\)", i);
				out += symbol === "[" ? " " : "x";
				if (close >= 0) i = close + 2;
			} else if (symbol === "\\") {
				out += " ";
				i = skipArguments(s, s.charAt(i) === "*" ? i + 1 : i, 0);
			} else if (/\s/.test(symbol)) out += " ";
			else if (/[%&#$_{}]/.test(symbol)) out += symbol;
			continue; // accents, thin spaces and hyphenation marks disappear
		}
		name = name[0];
		i += 1 + name.length;
		if (Object.prototype.hasOwnProperty.call(defs, "$" + name) && depth < 8) {
			var expanded = applyDefinition(defs["$" + name], s, i);
			out += plainText(expanded.text, defs, depth + 1);
			i = expanded.end;
			continue;
		}
		if (s.charAt(i) === "*") i++;
		if (name === "begin" || name === "end") {
			var envEnd = skipArguments(s, i, 1);
			var env = s.substring(i, envEnd);
			if (name === "begin") envEnd = skipArguments(s, envEnd, 0);
			if (name === "begin" && /minipage|multicols|adjustwidth|spacing/.test(env)) envEnd = skipArguments(s, envEnd, 1);
			out += " ";
			i = envEnd;
		} else if (/cite/i.test(name) && name !== "citetext") {
			i = skipArguments(s, i, 1);
		} else if (name === "url" || name === "nolinkurl" || name === "path") {
			out += "url";
			i = skipArguments(s, i, 1);
		} else if (name === "LaTeX" || name === "TeX") {
			out += name;
		} else if (Object.prototype.hasOwnProperty.call(DROP_ARGUMENTS, name)) {
			i = skipArguments(s, i, DROP_ARGUMENTS[name]);
		} else if (BLOCKS.test(name)) {
			out += " ";
			var start = name === "item" ? i : skipArguments(s, i, 0);
			start = skipSpace(s, start);
			var stop = s.charAt(start) === "{" ? skipGroup(s, start) : -1;
			if (stop > 0) {
				out += plainText(s.substring(start + 1, stop - 1), defs, depth) + " ";
				i = stop;
			}
		} else {
			// Any other command: keep its {arguments} as text, drop [options] before them.
			var next = skipArguments(s, i, 0);
			if (s.charAt(next) === "{") i = next;
			else if (/^\s/.test(s.charAt(i))) out += " ";
		}
	}
	return out;
}

// Words separated by white space, as "wc -w" does, but without loose punctuation.
function countWords(text) {
	return text.split(/\s+/).filter(function (word) { return /[0-9A-Za-z\u00c0-\uffff]/.test(word); }).length;
}

// 6020 -> "6,020". Done by hand: TeXstudio's regular expressions get "\\B" wrong.
function withCommas(number) {
	var digits = String(number), out = "";
	while (digits.length > 3) {
		out = "," + digits.slice(-3) + out;
		digits = digits.slice(0, -3);
	}
	return digits + out;
}

function mainText(source) {
	var defs = definitions(source);
	var begin = source.indexOf("\\begin{document}");
	var body = begin < 0 ? source : source.substring(begin + 16);
	// References and everything after them, or the appendix if that comes first.
	var end = body.search(/\\(end\s*\{document\}|appendix(?![a-zA-Z])|bibliography\s*\{|printbibliography(?![a-zA-Z])|begin\s*\{(thebibliography|appendices)\})/);
	if (end >= 0) body = body.substring(0, end);
	return plainText(dropEnvironments(body), defs, 0);
}

// --- TeXstudio ---------------------------------------------------------------
//
// TeXstudio 4.7.2 can crash when a script holds document objects or replaces a
// background script: it then frees documents that are still open. So this part
//  - never touches document objects, only file names, and reads the saved files;
//  - does not call registerAsBackgroundScript (handlers stay alive without it).
//
// Every opened file runs the macro in a new script engine. They share one action,
// whose "What's this" text holds the state: "", "busy", "again" or "denied".

var ACTION_ID = "main/tools/wordcount";

function setText(title, details) {
	var menu = app.getManagedMenu("main/tools");
	var action = app.newManagedAction(menu, "wordcount", title); // updates an existing action
	action.toolTip = details + "\nClick to recount";
	return action;
}

function showCount(path) {
	if (!path) {
		setText("Words: \u2013", "Save the document to count its words");
		return true;
	}
	var denied = false;
	var source = loadPaper(path, function (file) {
		if (denied) return null; // do not ask again for every file
		var content = readFile(file);
		if (content === undefined || content === null) { denied = true; return null; }
		return String(content);
	}, function (file) { return app.fileExists(file); });
	if (denied) {
		setText("Words: ?", "No permission to read the files");
		return false;
	}
	var words = withCommas(countWords(mainText(source)));
	setText("Words: " + words, path.substring(path.lastIndexOf("/") + 1) + ": " + words + " words of main text\n" +
		"Without references, tables, figures, captions and appendices");
	return true;
}

function refresh() {
	var action = app.getManagedAction(ACTION_ID);
	if (action.whatsThis === "denied") return;
	if (action.whatsThis !== "") { action.whatsThis = "again"; return; } // permission dialog is open
	action.whatsThis = "busy";
	var allowed = true, again = false;
	try {
		// The compile file is the main document, also when a chapter is being edited.
		allowed = showCount(documentManager.getCurrentFileName() && documentManager.getCompileFileName());
	} finally {
		again = action.whatsThis === "again";
		action.whatsThis = allowed ? "" : "denied";
	}
	if (again && allowed) refreshSoon();
}

// Events arrive just before TeXstudio updates its current document, so wait a bit.
// TeXstudio's setTimeout evaluates the second word of the string it is given.
function refreshSoon() {
	setTimeout("call refresh()", 150);
}

// Whenever TeXstudio rebuilds its toolbars, it gives buttons without an icon its own
// logo, which hides the text. Undo that at once, with an empty icon from the menu.
function keepTextVisible(action) {
	var emptyIcon = app.getManagedMenu("main/tools").icon;
	var busy = false;
	action.changed.connect(function () {
		if (busy) return; // setting the icon is a change as well
		busy = true;
		action.icon = emptyIcon;
		busy = false;
	});
}

if (typeof app !== "undefined" && typeof editor !== "undefined") {
	if (!app.getManagedAction(ACTION_ID)) { // first run in this session
		var counter = setText("Words: \u2013", "");
		counter.triggered.connect(function () {
			if (counter.whatsThis === "denied") counter.whatsThis = "";
			refresh();
		});
		keepTextVisible(counter);
		app.infoFileSaved.connect(refreshSoon);
		app.infoFileClosed.connect(refreshSoon);
		app.setupToolBars(); // toolbars were built before this action existed
	}
	editor.focusReceived.connect(refreshSoon); // there is no event for switching tabs
	refreshSoon();
}

if (typeof module !== "undefined") {
	module.exports = { loadPaper: loadPaper, mainText: mainText, countWords: countWords, withCommas: withCommas };
}
