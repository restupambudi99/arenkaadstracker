import {moneyAmounts} from './reply-rules.mjs';

// A human label confirms the sale; the transcript must still supply an explicit monetary total.
export function labelClosingValue(thread) {
  return labelClosingDetails(thread)?.value??null;
}
export function labelClosingDetails(thread) {
  for(const message of [...thread].reverse()) {
    if(!message.outgoing||typeof message.text!=='string')continue;
    const lines=message.text.replace(/[*_]/g,'').split(/\r?\n/).filter(line=>/^\s*(?:total(?:\s+(?:COD|bayar|pembayaran|pesanan))?|COD)\s*[:=]?\s*(?:Rp\.?\s*)?\d/i.test(line));
    if(!lines.length)continue;
    const amounts=[...new Set(lines.flatMap(line=>moneyAmounts(line)))];
    return amounts.length===1&&Number.isSafeInteger(amounts[0])&&amounts[0]>0&&amounts[0]<=1e9?{value:amounts[0],messageId:message.id??null}:null;
  }
  return null;
}
