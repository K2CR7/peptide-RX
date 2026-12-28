/*
  Exported symbols no other file in src/ mentions.

  Build the word boundary from a character code: written as "\\b" in a shell
  heredoc it collapses to "\b", which in JavaScript source is a BACKSPACE, not
  a word boundary -- so every regex silently matched nothing and the first run
  of this reported all 316 exports as dead, HomeScreen and Button among them.
*/
const fs = require("fs"), path = require("path");
const B = String.fromCharCode(92) + "b";

const ROOT = path.join(__dirname, "..", "app");
const files = [];
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.tsx?$/.test(e.name)) files.push(path.relative(ROOT, p).split(path.sep).join("/"));
  }
})(path.join(__dirname, "..", "app", "src"));

const text = Object.fromEntries(files.map((f) => [f, fs.readFileSync(path.join(ROOT, f), "utf8")]));

// Sanity check: a symbol known to be imported elsewhere must not read as dead.
{
  const probe = new RegExp(B + "HomeScreen" + B);
  const seen = files.filter((g) => g !== "src/screens/HomeScreen.tsx" && probe.test(text[g]));
  if (seen.length === 0) {
    console.error("SELF-CHECK FAILED: HomeScreen reads as unused, so the regex is broken.");
    process.exit(2);
  }
}

const dead = [];
for (const f of files) {
  const re = /^export\s+(?:async\s+)?(?:function|const|interface|type|class)\s+(\w+)/gm;
  let m;
  while ((m = re.exec(text[f]))) {
    const sym = m[1];
    const word = new RegExp(B + sym + B);
    const users = files.filter((g) => g !== f && word.test(text[g]));
    if (users.length === 0) dead.push({ file: f, sym });
  }
}

const byFile = {};
for (const d of dead) (byFile[d.file] ||= []).push(d.sym);
for (const f of Object.keys(byFile).sort()) {
  console.log("  " + f);
  console.log("      " + byFile[f].join(", "));
}
console.log("");
console.log("dead exports: " + dead.length + " across " + Object.keys(byFile).length + " files");
console.log("(entry points and screens mounted by the navigator will appear here legitimately)");
