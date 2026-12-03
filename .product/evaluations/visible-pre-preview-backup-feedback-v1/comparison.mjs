export function comparison(kind) {
  if (kind === 'One O108 fixed pre-preview feedback sequence') {
    return { protocol: './protocol-fixed.json', freeze: './freeze-fixed.json', name: 'fixed' };
  }
  if (kind === 'One O108 cross pre-preview feedback sequence') {
    return { protocol: './protocol-cross.json', freeze: './freeze-cross.json', name: 'cross' };
  }
  throw Error('Exact separately released O108 comparison required');
}
