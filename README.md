# TeXstudio mods

Macros that extend [TeXstudio](https://www.texstudio.org/).

## Citation count

Shows the number of distinct works cited in your paper on a toolbar:

```
File  Edit  Idefix  Tools  LaTeX  ...
[Citations: 42]  New  Open  Save  ...
```

Hover over it for details, such as "main.tex: 42 works, cited 87 times in 5 files".
Click it to recount. The same entry is at the bottom of the **Bibliography** menu.

### Install

**Import the macro**

1. In TeXstudio, open **Macros → Edit Macros...**
2. Click **Import** and choose `citation-count/citation-count.txsMacro`.
3. Click **OK**, restart TeXstudio and open a `.tex` file.
4. TeXstudio asks whether the script may read your files. Choose
   **Yes, grant permanent read access to everything** (see below).

**Put the count on the toolbar** (once)

1. Open a `.tex` file first, so that the macro has run.
2. Open **Options → Configure TeXstudio...** and tick **Show Advanced Options** at the
   bottom left.
3. Select **Toolbars** on the left.
4. Above the middle list, make sure **Custom** is selected.
5. Above the right list, change **Latex/Math menus** to **All menus**.
6. In the right list, click the small arrow next to **Bibliography** and scroll to its
   last entry, **Citations: ...**.
7. Select it and click the left-pointing arrow between the two lists. It now appears in
   the middle list. Click **OK**.
8. Right-click an empty part of the menu bar or toolbar and tick **Custom**. This only
   shows or hides the toolbar; it does not add the count to it.

You can drag the toolbar by its handle to another position.

**Update**: in **Macros → Edit Macros...**, remove the old "Citation count" macro, import
the new file and restart. The toolbar setting is kept.

**Uninstall**: remove the macro there, remove the entry from the Custom toolbar, and restart.

Do not copy the file into `~/.config/texstudio/macro/` while TeXstudio is running:
TeXstudio rewrites that folder when it exits.

### The permission popup

| Button | Effect |
|---|---|
| Yes, grant permanent read access to everything | Not asked again, for any file |
| Yes, allow this reading | Allows one read; asked again on every save, tab switch and included file |
| No, abort the call | Shows `Citations: ?`; not asked again until you click it or restart |

"Everything" means this macro may read any file your user account can read. Other
macros do not get that access. The macro only reads your main `.tex` file and the
files it includes, and never writes or sends anything.

The popup returns if the macro's code changes, because the permission is tied to the
exact script. It may also return if TeXstudio crashes before saving its settings.

### Troubleshooting

| Problem | Solution |
|---|---|
| The Custom toolbar is an empty space | The count has not been added to it. Follow steps 2 to 7 of "Put the count on the toolbar". |
| **Citations** is not listed under **Bibliography** in the settings | Check that the right list shows **All menus**. If it does, the macro has not run yet: click **Cancel**, open a `.tex` file, grant read access if asked, and try again. |
| The toolbar shows the TeXstudio logo instead of "Citations: 42" | An old version of the macro is installed. Click the logo to get the text back for now, and update the macro as described above. |
| The count was added, but no toolbar appears | Right-click the menu bar and tick **Custom**. |
| The count is in the menu bar, right of **Help** | An old version of the macro is installed. Update it as described above. |
| The permission popup keeps coming back | Choose **Yes, grant permanent read access to everything**, then close TeXstudio normally so that it saves the permission. |

### What is counted

| Counted | Not counted |
|---|---|
| Each work once, however often it is cited | Entries in the `.bib` file that are never cited |
| Every key in `\cite{a,b,c}` | `\nocite` |
| Commands with "cite" in the name: `\citep`, `\textcite`, `\parencite`, `\autocites`, your own `\mycite`, ... | Citations in comments, `verbatim`, `lstlisting`, `minted` and `comment` |
| Files pulled in with `\input`, `\include`, `\subfile`, `\import` | Anything after `\end{document}` |

While you edit a chapter, the count is for the whole paper, as long as TeXstudio
knows the main document (it is open, or set as root document).

### When it updates

The count updates when you save (Ctrl+S), open or close a file, and when you switch
tabs. No compilation is needed.

- It reads the saved files, so it does not change while you type.
- Citing a work again does not raise the number. Hover over the count to see the total
  number of citations.
- If files change outside TeXstudio (Git, Overleaf sync, ...), click the count to refresh it.

| Shown | Meaning |
|---|---|
| `Citations: 42` | 42 distinct works cited |
| `Citations: –` | No file open, or the file has never been saved |
| `Citations: ?` | Read permission was denied; click it to be asked again |

### Limitations

- The source is scanned, not compiled. Citations in `\iffalse` blocks are counted,
  and keys generated by macros are not.
- A misspelled key counts as a work, because the `.bib` file is not checked.
- The number can differ from the printed reference list, for example with `\nocite`.
- Tested with TeXstudio 4.7.2 on Linux.

### Changing the macro

Edit `citation-count.js`, then test and rebuild (needs Node.js):

```bash
cd citation-count
node --test test.js   # tests the citation parser
node build.js         # writes citation-count.txsMacro
```

Then update the macro in TeXstudio as described above and grant read access again.

Keep document objects (`documents`, `documentManager.currentDocument`, ...) and
`registerAsBackgroundScript` out of the script: both made TeXstudio 4.7.2 crash.

| File | Purpose |
|---|---|
| `citation-count.txsMacro` | The macro to import (generated) |
| `citation-count.js` | Source |
| `build.js` | Packs the source into the macro file |
| `test.js` | Parser tests |
