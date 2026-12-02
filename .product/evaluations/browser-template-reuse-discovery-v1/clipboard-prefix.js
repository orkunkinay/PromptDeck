/* Evaluation-only barrier installed in the isolated content world before product content. */
(() => {
  const attempts = [];
  const publish = () => document.documentElement.setAttribute('data-template-reuse-isolated-clipboard', JSON.stringify(attempts));
  const deny = async name => {
    attempts.push(name);
    publish();
    throw Error('Owned template-reuse evaluation blocks clipboard');
  };
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: {
      write: async () => deny('write'), writeText: async () => deny('writeText'),
      read: async () => deny('read'), readText: async () => deny('readText')
    }
  });
  const original = document.execCommand?.bind(document);
  document.execCommand = (name, ...args) => {
    if (/copy|cut|paste/i.test(String(name))) {
      attempts.push('execCommand:' + name);
      publish();
      return false;
    }
    return original?.(name, ...args) ?? false;
  };
  for (const name of ['copy', 'cut', 'paste']) document.addEventListener(name, event => {
    attempts.push('DOM:' + name);
    publish();
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);
  publish();
  document.documentElement.setAttribute('data-template-reuse-isolated-guard', 'installed');
})();
