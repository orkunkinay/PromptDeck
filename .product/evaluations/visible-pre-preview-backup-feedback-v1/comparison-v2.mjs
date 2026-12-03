export function comparison(kind) {
  if (kind === 'One calibrated O108 fixed glyph visibility sequence') {
    return {protocol:'./protocol-fixed-v2.json',freeze:'./freeze-fixed-v2.json',name:'fixed'};
  }
  if (kind === 'One calibrated O108 cross glyph visibility sequence') {
    return {protocol:'./protocol-cross-v2.json',freeze:'./freeze-cross-v2.json',name:'cross'};
  }
  throw Error('Exact separately released O108 glyph visibility comparison required');
}
