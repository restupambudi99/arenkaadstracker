import { allowedAmounts, checkReply, csShipping, customerFacts, customerWords, moneyAmounts, orderState, packageCatalog } from './reply-rules.mjs';
import { normalizePlace } from './shipping.mjs';

// Read the recap that was actually sent, followed by the customer's confirmation.
// Missing/ambiguous facts leave the order for a human to record in Leads.
export function confirmedOrder(thread, { instructions = '', products = [], references = [], shipping = {} } = {}) {
  if (!orderState(thread).confirmedNow) return null;
  const latest = thread.findLastIndex(item => !item.outgoing);
  const recap = thread.slice(0, latest).findLast(item => item.outgoing && ['ai', 'cs'].includes(item.source));
  if (!recap?.id || !thread[latest]?.id) return null;
  const customer = thread.slice(0, latest + 1).filter(item => !item.outgoing);
  const writtenFacts = customerFacts(customer), recapFacts = customerFacts([{ text: recap.text }]);
  const facts = { ...recapFacts, ...writtenFacts };
  const customerSource = normalizePlace(customer.map(item => item.text).join('\n'));
  for (const key of ['name', 'address', 'landmark']) {
    if (!writtenFacts[key] && (!recapFacts[key] || !customerSource.includes(normalizePlace(recapFacts[key])))) return null;
  }
  if (!facts.name || !facts.address || facts.address.length < 15 || !facts.landmark) return null;
  if (recapFacts.name !== facts.name || recapFacts.address !== facts.address || recapFacts.landmark !== facts.landmark) return null;
  const clean = recap.text.replace(/[*_]/g, '');
  const product = clean.match(/^\s*(?:Produk|Paket)\s*:\s*(.+)$/im)?.[1]?.trim();
  const quantity = Number(clean.match(/^\s*Jumlah\s*:\s*(\d{1,4})\b/im)?.[1]);
  const totals = [...clean.matchAll(/^\s*Total(?:\s+(?:COD|pesanan|pembayaran))?\s*:\s*(.+)$/gim)].flatMap(match => moneyAmounts(match[1]));
  if (!product || product.length > 200 || !Number.isInteger(quantity) || quantity < 1 || totals.length !== 1 || totals[0] <= 0) return null;
  const sources = [instructions, ...products.flatMap(item => [item.name, item.description]), ...customer.map(item => item.text)].join('\n').toLowerCase();
  if (!sources.includes(product.toLowerCase())) return null;
  const customerText = customer.map(item => item.text).join('\n');
  const quantities = [...customerText.matchAll(/\b(\d{1,4})\s*(?:pcs|buah|box|pack|pak|unit|lembar)\b/gi)].map(match => Number(match[1]));
  quantities.push(...[...customerText.matchAll(/\bjumlah\s*[:=]\s*(\d{1,4})\b/gi)].map(match => Number(match[1])));
  const packages = packageCatalog(instructions, ...products.flatMap(item => [item.price, item.description]));
  const selectedPackage = facts.package?.match(/paket\s*([1-9])/i)?.[1];
  if (selectedPackage && packages.has(selectedPackage)) quantities.push(packages.get(selectedPackage).pcs);
  if (quantities.at(-1) !== quantity) return null;
  const effectiveShipping = csShipping(thread.slice(0, latest + 1), shipping) || shipping;
  const problems = checkReply(recap.text, {
    amounts: allowedAmounts({ instructions, products, references, shipping: effectiveShipping, customerTexts: customer.map(item => item.text) }),
    shipping: effectiveShipping, knownWords: customerWords(customer, effectiveShipping), stockKnown: true,
    packages,
  });
  if (problems.length) return null;
  return { name: facts.name, address: `${facts.address}\nPatokan: ${facts.landmark}`, product_name: product, quantity, value: totals[0], confirmation_key: recap.id };
}
