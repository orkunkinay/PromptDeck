export function installPopupNativeObserver({ failureVersion }) {
    const trace = window.popupNative = {
        opens: [],
        transactions: [],
        reads: [],
        sequence: 0
    };
    const stamp = () => ({ seq: ++trace.sequence, at: Date.now() }),
        transactions = new WeakMap();
    const open = IDBFactory.prototype.open;
    IDBFactory.prototype.open = function (name, version) {
        const forwarded = name === 'PromptDeckDB' && failureVersion !== null ? failureVersion : version;
        const entry = {
            name,
            requestedVersion: version,
            forwardedVersion: forwarded,
            ...stamp()
        };
        trace.opens.push(entry);
        const request = forwarded === undefined ? open.call(this, name) : open.call(this, name, forwarded);
        request.addEventListener('success', event => {
            entry.success = {
                version: request.result.version,
                trusted: event.isTrusted,
                ...stamp()
            };
        });
        request.addEventListener('error', event => {
            entry.failure = {
                name: request.error?.name,
                message: request.error?.message,
                trusted: event.isTrusted,
                ...stamp()
            };
        });
        return request;
    };
    const transaction = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function (...args) {
        const tx = transaction.apply(this, args),
            entry = {
            id: trace.transactions.length + 1,
            stores: [...tx.objectStoreNames],
            mode: tx.mode,
            ...stamp()
        };
        transactions.set(tx, entry.id);
        trace.transactions.push(entry);
        tx.addEventListener('complete', event => entry.complete = { trusted: event.isTrusted, ...stamp() });
        tx.addEventListener('abort', event => entry.abort = {
            name: tx.error?.name,
            trusted: event.isTrusted,
            ...stamp()
        });
        return tx;
    };
    for (const constructor of [IDBObjectStore, IDBIndex])
        for (const method of ['get', 'getAll', 'openCursor']) {
            const native = constructor.prototype[method];
            if (typeof native !== 'function')
                continue;
            constructor.prototype[method] = function (...args) {
                const store = this instanceof IDBIndex ? this.objectStore : this,
                    request = native.apply(this, args),
                    entry = {
                    store: store.name,
                    index: this instanceof IDBIndex ? this.name : null,
                    method,
                    transaction: transactions.get(store.transaction),
                    args: method === 'get' ? args : undefined,
                    keys: [],
                    ...stamp()
                };
                trace.reads.push(entry);
                request.addEventListener('success', event => {
                    const result = request.result;
                    if (method === 'openCursor') {
                        if (result) {
                            entry.keys.push(result.primaryKey);
                        }
                        else
                            entry.terminal = {
                                count: entry.keys.length,
                                trusted: event.isTrusted,
                                ...stamp()
                            };
                    }
                    else {
                        entry.terminal = {
                            count: Array.isArray(result) ? result.length : undefined,
                            value: store.name === 'meta' ? result : undefined,
                            ids: Array.isArray(result) ? result.map(r => r.id) : undefined,
                            trusted: event.isTrusted,
                            ...stamp()
                        };
                    }
                });
                request.addEventListener('error', event => entry.failure = {
                    name: request.error?.name,
                    trusted: event.isTrusted,
                    ...stamp()
                });
                return request;
            };
        }
}
export async function nativeSnapshot(page) {
    return page.evaluate(() => new Promise((resolve, reject) => {
        const request = indexedDB.open('PromptDeckDB');
        request.onupgradeneeded = () => {
            request.transaction.abort();
            reject(Error('Expected existing database, not new DB'));
        };
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
            const db = request.result,
                result = { version: db.version, stores: [...db.objectStoreNames] },
                tx = db.transaction(['prompts', 'meta'], 'readonly');
            const p = tx.objectStore('prompts').getAll(),
                m = tx.objectStore('meta').getAll();
            p.onsuccess = () => result.prompts = p.result;
            m.onsuccess = () => result.meta = m.result;
            tx.oncomplete = () => {
                db.close();
                resolve(result);
            };
            tx.onabort = () => {
                db.close();
                reject(tx.error);
            };
        };
    }));
}
export async function startBlocker(page, limits, id) {
    return page.evaluate(({ limits, id }) => new Promise((resolve, reject) => {
        const request = indexedDB.open('PromptDeckDB');
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
            const db = request.result,
                tx = db.transaction(['prompts', 'meta'], 'readwrite');
            const b = window.popupBlocker = {
                startedAt: Date.now(),
                active: true,
                count: 0,
                releaseRequested: false,
                stores: [...tx.objectStoreNames],
                mode: tx.mode
            };
            tx.oncomplete = () => {
                b.completeAt = Date.now();
                b.active = false;
                db.close();
            };
            tx.onabort = () => {
                b.abort = { at: Date.now(), name: tx.error?.name };
                b.active = false;
                db.close();
            };
            function next() {
                if (b.releaseRequested) {
                    b.stopReason = 'observer-release';
                    return;
                }
                if (b.count >= limits.maxRequests) {
                    b.stopReason = 'request-cap';
                    return;
                }
                if (Date.now() - b.startedAt >= limits.maxDurationMs) {
                    b.stopReason = 'time-cap';
                    return;
                }
                const isMeta = b.count % 2 === 0;
                b.count++;
                const r = tx.objectStore(isMeta ? 'meta' : 'prompts').get(isMeta ? 'seeded' : id);
                r.onsuccess = () => {
                    if (!b.firstSuccessAt) {
                        b.firstSuccessAt = Date.now();
                        resolve({ startedAt: b.startedAt, firstSuccessAt: b.firstSuccessAt });
                    }
                    next();
                };
                r.onerror = () => {
                    b.requestError = r.error?.name;
                    reject(r.error);
                };
            }
            next();
        };
    }), { limits, id });
}
