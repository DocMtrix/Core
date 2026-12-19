import { parseMarkdown } from './markdown.js';
import { rules } from './rules/index.js';
import { normalizeShell, supportedShells } from './shells.js';

export { rules, supportedShells };

export function scanMarkdown(markdown, {
  file = '<input>', requireShells = ['bash', 'powershell']
} = {}) {
  if (typeof markdown !== 'string') throw new TypeError('Expected Markdown text.');
  if (!Array.isArray(requireShells) || requireShells.some((shell) =>
    typeof shell !== 'string' || !normalizeShell(shell))) {
    throw new Error('Required shells must be supported shell labels.');
  }
  const required = [...new Set(requireShells.map(normalizeShell))];
  const { blocks, markers } = parseMarkdown(markdown);
  const findings = [];
  const coverage = new Map();
  const add = (line, rule, message, suggestion) => findings.push({
    file, line, rule, message, suggestion
  });

  for (const marker of markers) {
    if (!coverage.has(marker.id)) coverage.set(marker.id, {
      line: marker.number, shells: new Set()
    });
  }

  const attachedMarkers = new Set(blocks.map(block => block.markerNumber));
  for (const marker of markers) {
    if (!attachedMarkers.has(marker.number)) {
      add(marker.number, 'DP003', `Setup step "${marker.id}" is not followed by a code fence.`,
        'Place the marker immediately before a shell code fence (blank lines are allowed).');
    }
  }

  for (const block of blocks) {
    if (block.step && coverage.has(block.step)) {
      if (!block.shell) {
        add(block.number, 'DP004', `Setup step "${block.step}" has an unrecognized shell label.`,
          'Use an explicit supported shell label.');
      } else if (block.lines.some(({ text }) => text.trim())) {
        coverage.get(block.step).shells.add(block.shell);
      }
    }
    if (!block.shell) continue;
    for (const { number, text } of block.lines) {
      for (const rule of rules) {
        if (!rule.shells.includes(block.shell)) continue;
        const result = rule.inspect(text);
        if (result) add(number, rule.id, result.message, result.suggestion);
      }
    }
  }

  const steps = [];
  for (const [step, item] of coverage) {
    const missing = required.filter(shell => !item.shells.has(shell));
    steps.push({ step, present: [...item.shells], missing });
    if (missing.length) {
      add(item.line, 'DP005', `Setup step "${step}" lacks: ${missing.join(', ')}.`,
        'Add the corresponding fenced command with the same docmtrix:step marker, or adjust the required shells.');
    }
  }
  findings.sort((a, b) => a.line - b.line || a.rule.localeCompare(b.rule));
  return { file, blocks: blocks.length, steps, findings };
}
