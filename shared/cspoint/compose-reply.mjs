import {addressContext,addressProblems,postalReference} from './address-context.mjs';
import { allowedAmounts, checkReply, csShipping, customerFacts, customerWords, fallbackReply, finalizeReply, orderState, packageCatalog } from './reply-rules.mjs';

async function complete(router, prompt, { attempts, sleep, active }) {
  let error;
  for (let attempt = 0; attempt < attempts; attempt++) {
    try { return { text: await router.complete(prompt) }; }
    catch (caught) {
      error = caught;
      if (caught?.status !== 502 || attempt === attempts - 1 || !active()) break;
      await sleep(1000 * (attempt + 1));
    }
  }
  return { error };
}

// One thread in, one checked reply out. Used by WhatsApp auto replies and by "Uji Balasan AI".
export async function composeReply({ store, router, buildMessages, agent, thread, memory = [], lead = null, attempts = 4, sleep = ms => new Promise(resolve => setTimeout(resolve, ms)), active = () => true }) {
  const customer = thread.filter(item => !item.outgoing && typeof item?.text === 'string' && item.text.trim());
  const pdfShipping = store.knowledge.shipping(thread);
  const shipping = csShipping(thread, pdfShipping) || pdfShipping;
  const references = store.knowledge.relevant(customer.slice(-4).map(item => item.text).join('\n'));
  const products = store.products.list();
  const address=addressContext(thread);
  const postal=store.knowledge.postal?await store.knowledge.postal(address,shipping):{status:"unavailable"};
  const context = { address,postal,shipping, facts: customerFacts(customer), order: orderState(thread), lead };
  const rules = {
    amounts: allowedAmounts({ instructions: agent.instructions, products, references, shipping, customerTexts: customer.map(item => item.text) }),
    shipping,
    latestCustomerText: customer.at(-1)?.text || '',
    knownWords: customerWords(customer, shipping),
    stockKnown: products.some(product => Number(product.stock) > 0) || /ready\s*stoc?k|stok\s+(?:selalu\s+)?(?:ready|tersedia|ada)/i.test(agent.instructions || ''),
    packages: packageCatalog(agent.instructions, ...products.flatMap(product => [product.price, product.description])),
  };
  const first = await complete(router, buildMessages(agent, thread, products, references, memory, context), { attempts, sleep, active });
  if (!first.text) return { text: null, error: first.error, context, guarded: false, problems: [] };
  let text = first.text;
  let problems = [...checkReply(text, rules),...addressProblems(text,address)];
  if (problems.length && active()) {
    const second = await complete(router, buildMessages(agent, thread, products, references, memory, { ...context, corrections: problems }), { attempts: Math.min(attempts, 2), sleep, active });
    if (second.text) { text = second.text; problems = [...checkReply(text, rules),...addressProblems(text,address)]; }
  }
  const guarded = problems.length > 0;
  return { text: finalizeReply(guarded ? (addressProblems(text,address).length||addressProblems(fallbackReply(context),address).length?'Alamat yang Kakak berikan sudah saya catat:\n'+address.raw+'\n\nBagian wilayah yang belum pasti akan saya teruskan ke admin untuk dicek.':fallbackReply(context)) : text, context), context, guarded, problems };
}
