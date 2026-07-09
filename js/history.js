class HistoryManager {
  constructor(maxSize = 30) {
    this.undoStack = [];
    this.redoStack = [];
    this.maxSize = maxSize;
  }

  push(state) {
    const snapshot = JSON.parse(JSON.stringify(state));
    this.undoStack.push(snapshot);
    if (this.undoStack.length > this.maxSize) {
      this.undoStack.shift();
    }
    this.redoStack = [];
  }

  undo() {
    if (this.undoStack.length <= 1) return null;
    const current = this.undoStack.pop();
    this.redoStack.push(current);
    return JSON.parse(JSON.stringify(this.undoStack[this.undoStack.length - 1]));
  }

  redo() {
    if (this.redoStack.length === 0) return null;
    const state = this.redoStack.pop();
    this.undoStack.push(state);
    return JSON.parse(JSON.stringify(state));
  }

  canUndo() {
    return this.undoStack.length > 1;
  }

  canRedo() {
    return this.redoStack.length > 0;
  }

  clear() {
    this.undoStack = [];
    this.redoStack = [];
  }

  getCurrent() {
    if (this.undoStack.length === 0) return null;
    return JSON.parse(JSON.stringify(this.undoStack[this.undoStack.length - 1]));
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { HistoryManager };
}
