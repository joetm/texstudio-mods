// Citation counter for TeXstudio: shows "Citations: N" on a toolbar and in the
// Bibliography menu.
// N = number of distinct works cited in the paper, including \input/\include files.

// --- Parsing -----------------------------------------------------------------

// Contain "cite" but do not cite anything themselves.
var NOT_CITATIONS = /^(nocite|citestyle|setcitestyle|citetext|defcitealias|bibcite|citeindextrue|citeindexfalse|citereset|citesetup)$/;

function stripIgnored(text) {
	text = text.replace(/\r\n?/g, "\n");
	// Verbatim first: a % inside it is not a comment.
	text = text.replace(/\\begin\{(verbatim\*?|Verbatim|lstlisting|minted)\}[\s\S]*?\\end\{\1\}/g, "");
	text = text.replace(/\\(?:verb\*?|lstinline)([^a-zA-Z\s*{\[])[^\n]*?\1/g, "");
	// An escaped \% is text, but \\% is a line break followed by a comment.
	text = text.replace(/(^|[^\\])((?:\\\\)*)%[^\n]*/gm, "$1$2");
	text = text.replace(/\\begin\{comment\}[\s\S]*?\\end\{comment\}/g, "");
	return text;
}

function skipSpace(s, i) {
	while (i < s.length && /\s/.test(s.charAt(i))) i++;
	return i;
}

// s[i] is an opening bracket; returns the index after its partner, or -1.
function skipGroup(s, i) {
	var open = s.charAt(i);
	var close = { "[": "]", "(": ")", "{": "}", "<": ">" }[open];
	var braces = 0;
	for (var j = i + 1; j < s.length; j++) {
		var c = s.charAt(j);
		if (c === "\\") j++;
		else if (c === close && braces === 0) return j + 1;
		else if (c === "{") braces++;
		else if (c === "}") braces--;
		if (braces < 0) return -1;
	}
	return -1;
}

function skipOptional(s, i, brackets) {
	for (;;) {
		var j = skipSpace(s, i);
		if (j >= s.length || brackets.indexOf(s.charAt(j)) < 0) return j;
		j = skipGroup(s, j);
		if (j < 0) return s.length;
		i = j;
	}
}

// All cited keys in order of appearance, repeats included.
function citedKeys(text) {
	var keys = [];
	var command = /\\([a-zA-Z]*[cC]ite[a-zA-Z]*)\*?/g;
	var m;
	while ((m = command.exec(text)) !== null) {
		var name = m[1];
		if (NOT_CITATIONS.test(name)) continue;
		var multi = /cites$/.test(name) || /^[cC]ites/.test(name); // \cites[..]{a}[..]{b}
		var i = skipOptional(text, command.lastIndex, multi ? "[(" : "[<");
		if (/volcites?$/i.test(name) && text.charAt(i) === "{") { // \volcite{volume}[page]{key}
			i = skipGroup(text, i);
			if (i < 0) continue;
			i = skipOptional(text, i, "[");
		}
		while (text.charAt(i) === "{") {
			var end = skipGroup(text, i);
			if (end < 0) break;
			text.substring(i + 1, end - 1).split(",").forEach(function (key) {
				key = key.trim();
				// "#1" and "\foo" come from macro definitions, they are not keys.
				if (key && key !== "*" && !/[#\\{}]/.test(key)) keys.push(key);
			});
			if (!multi) break;
			i = skipOptional(text, end, "[");
		}
	}
	return keys;
}

// Included files as { dir, name }; dir is only set by \import and friends.
function includedFiles(text) {
	var files = [];
	var m;
	var plain = /\\(?:input|include|subfile|subfileinclude)(?:\s*\{([^{}]+)\}|\s+([^\s{}\\]+))/g;
	while ((m = plain.exec(text)) !== null) files.push({ dir: "", name: (m[1] || m[2]).trim() });
	var imported = /\\(?:sub)?(?:import|inputfrom|includefrom)\*?\s*\{([^{}]*)\}\s*\{([^{}]+)\}/g;
	while ((m = imported.exec(text)) !== null) files.push({ dir: m[1].trim(), name: m[2].trim() });
	return files.filter(function (f) { return !/[#\\]/.test(f.dir + f.name); });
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

// read(path) returns the text, or null if unreadable; exists(path) is a boolean.
function countCitations(rootPath, read, exists) {
	var visited = {}, distinct = {};
	var result = { distinct: 0, total: 0, files: 0, unreadable: 0 };

	function locate(file, currentDir) {
		var name = file.dir ? file.dir.replace(/\/?$/, "/") + file.name : file.name;
		var bases = /^(\/|[a-zA-Z]:)/.test(name) ? [""] : [folderOf(rootPath), currentDir];
		for (var i = 0; i < bases.length; i++) {
			var path = normalize(bases[i] + name);
			if (exists(path + ".tex")) return path + ".tex";
			if (/\.[^\/.]+$/.test(path) && exists(path)) return path;
		}
		return null;
	}

	function visit(path) {
		if (visited["$" + path]) return;
		visited["$" + path] = true;
		var text = read(path);
		if (text === null) { result.unreadable++; return; }
		result.files++;
		text = stripIgnored(text);
		var end = text.indexOf("\\end{document}");
		if (end >= 0) text = text.substring(0, end);
		citedKeys(text).forEach(function (key) {
			result.total++;
			if (!distinct["$" + key]) { distinct["$" + key] = true; result.distinct++; }
		});
		includedFiles(text).forEach(function (file) {
			var target = locate(file, folderOf(path));
			if (target) visit(target);
		});
	}

	visit(rootPath);
	return result;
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

var ACTION_ID = "main/bibliography/citationcount";

function setText(title, details) {
	var menu = app.getManagedMenu("main/bibliography");
	var action = app.newManagedAction(menu, "citationcount", title); // updates an existing action
	action.toolTip = details + "\nClick to recount";
	return action;
}

function showCount(path) {
	if (!path) {
		setText("Citations: \u2013", "Save the document to count its citations");
		return true;
	}
	var denied = false;
	var r = countCitations(path, function (file) {
		if (denied) return null; // do not ask again for every file
		var content = readFile(file);
		if (content === undefined || content === null) { denied = true; return null; }
		return String(content);
	}, function (file) { return app.fileExists(file); });
	if (denied) {
		setText("Citations: ?", "No permission to read the files");
		return false;
	}
	setText("Citations: " + r.distinct, path.substring(path.lastIndexOf("/") + 1) + ": " + r.distinct +
		" works, cited " + r.total + " times in " + r.files + (r.files === 1 ? " file" : " files"));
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
	var emptyIcon = app.getManagedMenu("main/bibliography").icon;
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
		var counter = setText("Citations: \u2013", "");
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
	module.exports = { stripIgnored: stripIgnored, citedKeys: citedKeys, countCitations: countCitations };
}
