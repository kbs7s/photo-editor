// Snapshot-based undo/redo. Image pixels live in the asset store, so a
// snapshot is only the small JSON description of the document.
const LIMIT = 80;

export class History {
  constructor() { this.reset(null); }

  reset(doc, selectedId = null) {
    this.stack = doc ? [{ json: JSON.stringify(doc), sel: selectedId }] : [];
    this.index = this.stack.length - 1;
  }

  push(doc, selectedId) {
    const json = JSON.stringify(doc);
    if (this.stack[this.index]?.json === json) { this.stack[this.index].sel = selectedId; return false; }
    this.stack.splice(this.index + 1);
    this.stack.push({ json, sel: selectedId });
    if (this.stack.length > LIMIT) this.stack.shift();
    this.index = this.stack.length - 1;
    return true;
  }

  get canUndo() { return this.index > 0; }
  get canRedo() { return this.index < this.stack.length - 1; }

  undo() {
    if (!this.canUndo) return null;
    const sel = this.stack[this.index].sel;
    this.index--;
    return { doc: JSON.parse(this.stack[this.index].json), sel };
  }

  redo() {
    if (!this.canRedo) return null;
    this.index++;
    const e = this.stack[this.index];
    return { doc: JSON.parse(e.json), sel: e.sel };
  }
}
