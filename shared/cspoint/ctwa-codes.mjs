const formats = { V: 'Video', C: 'Carousel', G: 'Gambar' };

// A greeting code labels a creative; it is never a Meta click ID.
export function greetingCode(message) {
  const found = [...String(message ?? '').matchAll(/(?:^|[^a-z0-9_])Ads([a-z][a-z0-9]{0,23}?)([VCG])([1-9]\d{0,2})(?=$|[^a-z0-9_])/gi)];
  const codes = new Map(found.map(match => {
    const product = match[1].toUpperCase(), format = match[2].toUpperCase(), sequence = Number(match[3]);
    const code = `ADS${product}${format}${sequence}`;
    return [code, { code, product, format, sequence, name: `${product} · ${formats[format]} ${sequence}` }];
  }));
  return codes.size === 1 ? [...codes.values()][0] : null;
}
