// Installs only in an owned manager, after the exact settings preview is reviewed.
export function installLostAckObserver({ settings, transientMessage }) {
  const runtime = chrome.runtime;
  const nativeSend = runtime.sendMessage.bind(runtime);
  const nativeGet = chrome.storage.local.get.bind(chrome.storage.local);
  const ordered = value => {
    if (Array.isArray(value)) return value.map(ordered);
    if (value && typeof value === "object") {
      return Object.fromEntries(Object.keys(value).sort().map(key => [key, ordered(value[key])]));
    }
    return value;
  };
  const stable = value => JSON.stringify(ordered(value));
  const expected = { type: "SETTINGS_SAVE", settings };
  const trace = window.restoreTransport = {
    armed: false,
    expected,
    attempts: [],
    nativeForwards: 0,
    blockedRepeats: [],
    injections: [],
    calibration: {},
    fault: null
  };

  function sameDescriptor(left, right) {
    if (!left || !right) return left === right;
    return left.configurable === right.configurable && left.enumerable === right.enumerable &&
      left.get === right.get && left.set === right.set && left.value === right.value && left.writable === right.writable;
  }
  function withLastError(callback, receipt) {
    const original = Object.getOwnPropertyDescriptor(runtime, "lastError");
    if (original && !original.configurable) throw Error("lastError is not configurable; no simulation authorised");
    receipt.getterReads = 0;
    try {
      Object.defineProperty(runtime, "lastError", {
        configurable: true,
        enumerable: original?.enumerable ?? true,
        get() {
          receipt.getterReads++;
          return { message: transientMessage };
        }
      });
      callback(undefined);
      receipt.callbackReturnedAt = Date.now();
    } finally {
      if (original) Object.defineProperty(runtime, "lastError", original);
      else delete runtime.lastError;
      receipt.descriptorRestored = sameDescriptor(original, Object.getOwnPropertyDescriptor(runtime, "lastError"));
    }
    if (!receipt.descriptorRestored) throw Error("lastError descriptor restoration failed");
  }

  // Observer-owned, non-dispatch calibration. Product callbacks are not involved.
  withLastError(() => {
    if (runtime.lastError?.message !== transientMessage) throw Error("lastError calibration mismatch");
  }, trace.calibration);
  if (trace.calibration.getterReads !== 1 || !trace.calibration.descriptorRestored) {
    throw Error("lastError calibration did not prove the callback boundary");
  }

  runtime.sendMessage = function (message, ...args) {
    if (!trace.armed || message?.type !== "SETTINGS_SAVE" || stable(message) !== stable(expected)) return nativeSend(message, ...args);
    const attempt = { message: structuredClone(message), attemptedAt: Date.now() };
    trace.attempts.push(attempt);
    const callback = args.at(-1);
    if (typeof callback !== "function") {
      trace.fault = "Reviewed settings write did not use the expected callback transport";
      throw Error(trace.fault);
    }
    if (trace.attempts.length > 1) {
      const blocked = { kind: "observer-blocked-repeat", attemptedAt: attempt.attemptedAt };
      trace.blockedRepeats.push(blocked);
      callback({ ok: false, error: "Observer blocked an unexpected repeated settings write." });
      blocked.callbackReturnedAt = Date.now();
      return;
    }
    trace.nativeForwards++;
    attempt.nativeForwardedAt = Date.now();
    const forwarded = [...args];
    forwarded[forwarded.length - 1] = reply => {
      attempt.nativeReply = structuredClone(reply);
      attempt.nativeLastError = runtime.lastError?.message ?? null;
      attempt.nativeAcknowledgedAt = Date.now();
      if (attempt.nativeLastError || reply?.ok !== true || stable(reply.data) !== stable(settings)) {
        trace.fault = "No exact successful native acknowledgement; injection refused";
        callback(reply);
        return;
      }
      void nativeGet(null).then(stored => {
        attempt.storageAfterNativeAck = structuredClone(stored);
        attempt.durableReadAt = Date.now();
        if (stable(stored["promptdeck.settings"]) !== stable(settings)) {
          trace.fault = "Exact durable native settings were not proved; injection refused";
          callback(reply);
          return;
        }
        const injected = {
          kind: "transient-lastError-after-native-success",
          message: transientMessage,
          responseWasUndefined: true,
          injectedAt: Date.now()
        };
        trace.injections.push(injected);
        try {
          withLastError(callback, injected);
          if (injected.getterReads !== 1) trace.fault = "Product callback did not read exactly one injected lastError";
        }
        catch (error) { trace.fault = String(error); }
      }).catch(error => {
        trace.fault = "Native storage confirmation failed: " + String(error);
        callback(reply);
      });
    };
    return nativeSend(message, ...forwarded);
  };
  trace.snapshot = () => structuredClone({
    expected: trace.expected,
    attempts: trace.attempts,
    nativeForwards: trace.nativeForwards,
    blockedRepeats: trace.blockedRepeats,
    injections: trace.injections,
    calibration: trace.calibration,
    fault: trace.fault
  });
  return structuredClone(trace.calibration);
}
