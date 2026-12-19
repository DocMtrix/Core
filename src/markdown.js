import { normalizeShell } from './shells.js';

// Deliberately supports top-level CommonMark-style fences and step markers.
// Does not execute commands or evaluate Markdown/HTML.
export function parseMarkdown(markdown) {
  const lines = markdown.split(/\r\n|\n|\r/);
  const blocks = [];
  const markers = [];
  let pending = null;
  let fence = null;
  let inComment = false;

  for (let index = 0; index < lines.length; index++) {
    const line = lines[index];
    const number = index + 1;
    if (fence) {
      const closing = /^ {0,3}(`{3,}|~{3,})\s*$/.exec(line);
      if (closing && closing[1][0] === fence.character &&
          closing[1].length >= fence.length) {
        blocks.push(fence);
        fence = null;
      } else {
        fence.lines.push({ number, text: line });
      }
      continue;
    }

    if (inComment) {
      if (line.includes('-->')) inComment = false;
      continue;
    }

    const marker = /^ {0,3}<!--\s*docmtrix:step\s+([a-zA-Z0-9][a-zA-Z0-9_-]*)\s*-->\s*$/.exec(line);
    if (marker) {
      pending = { id: marker[1], number };
      markers.push(pending);
      continue;
    }

    const comment = /^ {0,3}<!--(.*)$/.exec(line);
    if (comment) {
      pending = null;
      inComment = !comment[1].includes('-->');
      continue;
    }

    const opening = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (opening && !(opening[1][0] === '`' && opening[2].includes('`'))) {
      const label = opening[2].trim().split(/\s+/)[0] ?? '';
      fence = {
        number, character: opening[1][0], length: opening[1].length,
        label, shell: normalizeShell(label), step: pending?.id ?? null,
        markerNumber: pending?.number ?? null, lines: []
      };
      pending = null;
      continue;
    }
    if (line.trim()) pending = null;
  }
  // CommonMark permits a fence to extend to the end of its enclosing block.
  if (fence) blocks.push(fence);
  return { blocks, markers };
}
