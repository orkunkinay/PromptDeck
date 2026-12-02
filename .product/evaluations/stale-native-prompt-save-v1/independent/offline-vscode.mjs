export class Disposable {
  constructor(dispose = () => {}) { this.dispose = dispose; }
}
export class EventEmitter {
  listeners = new Set();
  event = listener => {
    this.listeners.add(listener);
    return new Disposable(() => this.listeners.delete(listener));
  };
  fire(value) { for (const listener of this.listeners) listener(value); }
  dispose() { this.listeners.clear(); }
}
const open = new EventEmitter(), change = new EventEmitter(), close = new EventEmitter();
export const workspace = {
  textDocuments: [],
  onDidOpenTextDocument: open.event,
  onDidChangeTextDocument: change.event,
  onDidCloseTextDocument: close.event
};
export const feedback = [];
export const window = {
  showErrorMessage: message => { feedback.push(message); return Promise.resolve(undefined); }
};
export const FileType = { File: 1 };
export const FileChangeType = { Changed: 1, Created: 2, Deleted: 3 };
export const FileSystemError = {
  FileNotFound: value => Object.assign(Error('File not found ' + value.toString()), {code:'FileNotFound'}),
  NoPermissions: message => Object.assign(Error(message), {code:'NoPermissions'})
};
export const TextDocumentChangeReason = { Undo: 1, Redo: 2 };
export const controls = { workspace, open, change, close, feedback };
