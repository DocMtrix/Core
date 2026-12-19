# DocMtrix

**Make setup docs usable across shells.** DocMtrix is an experimental, local-first
Markdown checker for maintainers who support developers using different shells.

A setup guide may accidentally label a POSIX command as PowerShell, or document
only one shell for a step that is supposed to work on both. DocMtrix flags such
mistakes with file and line numbers. It also supports an opt-in coverage matrix
for individual setup steps.

DocMtrix does not install dependencies, execute code fences, modify files, upload
documentation, or prove that a command will run successfully.

## Quick start

Install Node.js 22+; clone or extract this repository, then run:

```bash
npm ci
npm test
node src/cli.js examples/healthy.md
```

```powershell
npm ci
npm test
node src/cli.js examples/healthy.md
```

Analyze an intentionally problematic example:

```bash
node src/cli.js examples/problematic.md
node src/cli.js --json examples/problematic.md
```

```powershell
node src/cli.js examples/problematic.md
node src/cli.js --json examples/problematic.md
```

The example reports three findings and exits with status 1. To list rules, use
`node src/cli.js --list-rules`.

To scan several files in one run, pass all their paths. Use `--json` to get one
report. The same command works in Bash and PowerShell.

```bash
node src/cli.js --json examples/healthy.md examples/problematic.md
echo "$?"
```

```powershell
node src/cli.js --json examples/healthy.md examples/problematic.md
Write-Output $LASTEXITCODE
```

The `files` array contains a report for each file, including files with zero
findings. In this run, `totalFindings` is 3 and all findings belong to
`examples/problematic.md`. The command exits with status 1 if any file has a
finding, and 0 if the entire batch is clean. Omit `--json` for text output.

## Setup-step coverage

Opt in for each step that needs alternatives by placing a marker directly
before each labeled fence. The same marker ID groups variants within a document.

````markdown
<!-- docmtrix:step configure -->

```bash
export APP_MODE=development
```

<!-- docmtrix:step configure -->

```powershell
$env:APP_MODE = "development"
```
````

Both variants are present. Remove the PowerShell variant and DocMtrix reports
the missing target. An empty or whitespace-only fence also leaves the target
missing. The default required targets are Bash and PowerShell. Change
them with `--require bash,sh,cmd`. Targets are shell labels, not operating
systems: Bash can run on Windows, and PowerShell can run on Linux.

Unmarked fences are checked for obvious mismatches, but aren't required to
include alternate shell variants.

## Rule catalog

| ID | Meaning |
| --- | --- |
| DP001 | POSIX-style export/source in a PowerShell or cmd fence |
| DP002 | Known PowerShell syntax in a Bash, sh, or zsh fence |
| DP003 | Detached setup-step marker |
| DP004 | Unrecognized shell label on a marked step |
| DP005 | Required shell variant missing from a marked step |

Findings are review signals, not definitive incompatibility claims. They never
include full command contents, so environment-variable values are not echoed.
File paths and user-defined step IDs appear in findings.

## Exit codes and CI

- 0: no findings
- 1: at least one finding
- 2: invalid usage or unreadable input

`--json` produces versioned structured output for integrations. The project
ships with a proposed test matrix for Ubuntu, Windows and macOS; the initial
development verification is local.

## How this differs

DocMtrix focuses on **explicit shell coverage of documentation steps** and obvious
shell-label mismatches, not complete shell parsing, environment introspection,
filename linting, dependency installation, or running untrusted documentation.
It complements specialist shell linters and onboarding CI tools. Similar tools
exist; validate the niche with maintainers before widening scope.

## Current limitations

- Only explicitly supplied Markdown files and top-level fenced blocks are supported;
  nested list/blockquote fences and general Markdown AST behavior are not covered.
- Rules are intentionally conservative heuristics and can produce false positives
  or miss valid syntax issues. Coverage measures labels, not command equivalence.
- No execution, workspace recursion, config file, automatic fix, or npm release yet.
- A 5 MiB per-file limit is enforced for ordinary files at read time; filesystem
  metadata can change during a scan. Use trusted local paths.

See [contributing](CONTRIBUTING.md), [roadmap](docs/ROADMAP.md),
and [starter backlog](docs/STARTER-ISSUES.md).

## License

MIT. This is a pre-release project; the package is deliberately marked private
until naming, ownership, adoption and release policy are settled.
