import { tenantDb } from '../config/db.js';
import { logAudit } from '../middleware/audit.js';
import { getSprayWeatherAdvisory } from './weatherService.js';
import { generateSmartReorders } from './forecastService.js';

function detectLanguage(text) {
  const lower = text.toLowerCase();
  if (/[\u0900-\u097F]/.test(text)) return 'hindi';
  if (/\b(aaj|kya|kitna|kitni|ka|ki|ke|hai|hain|mera|batao|banao|wala|udhaar|dawai|kisan|sale|bill|maal)\b/.test(lower)) {
    return 'hinglish';
  }
  return 'english';
}

export async function processChatMessage(message, user, sessionId = 'default') {
  const orgId = user?.orgId;
  const tdb = tenantDb(orgId);
  const q = message.trim();
  const lower = q.toLowerCase();
  const lang = detectLanguage(q);

  await tdb.create('chatMessages', {
    sessionId,
    role: 'user',
    text: q,
    language: lang,
    pendingAction: null,
    actionStatus: null,
    createdAtIso: new Date().toISOString(),
  });

  const [products, batches, sales, customers, suppliers, licences, org] = await Promise.all([
    tdb.find('products'),
    tdb.find('batches'),
    tdb.find('sales'),
    tdb.find('customers'),
    tdb.find('suppliers'),
    tdb.find('licences'),
    tdb.findById('organizations', orgId),
  ]);

  const shop = org || {};
  const today = new Date().toISOString().slice(0, 10);
  const in30 = new Date();
  in30.setDate(in30.getDate() + 30);
  const in30Str = in30.toISOString().slice(0, 10);

  let reply = '';
  let pendingAction = null;

  // 0. Human handover request
  if (/(human|agent|owner|talk to|call me|insaan|staff|baat karni)/i.test(lower)) {
    const ownerPhone = shop.phone || '';
    reply =
      lang === 'english'
        ? `Handover requested! I've alerted **${shop.ownerName || 'the shop owner'}**${ownerPhone ? ` (Phone/WhatsApp: ${ownerPhone})` : ''}. A human team member will assist you shortly.`
        : `Human handover active! Maine **${shop.ownerName || 'Shop Owner'}** ko notify kar diya hai${ownerPhone ? ` (Phone/WhatsApp: ${ownerPhone})` : ''}. Wo jald hi aapse baat karenge.`;
    await logAudit(user, 'CHATBOT_HUMAN_HANDOVER', 'Chat', sessionId, `User requested human handover: "${q}"`);
  }
  // 1. Mutation Intent: Make an order for supplier X (REQUIRES CONFIRMATION)
  else if (/(make|create|draft|place|banao|bhejo).*(order|po)/i.test(lower)) {
    const matchedSupplier = suppliers.find((s) => lower.includes(s.name.split(' ')[0].toLowerCase())) || suppliers[0];
    if (!matchedSupplier) {
      reply = 'Abhi koi supplier add nahi hai. Pehle Purchases & OCR page mein supplier add karein.';
    } else {
      const reorder = await generateSmartReorders(orgId);
      const items = reorder.recommendations
        .filter((r) => !matchedSupplier || r.supplierId === matchedSupplier._id)
        .slice(0, 3);
      const chosen = items.length ? items : reorder.recommendations.slice(0, 2);
      if (chosen.length === 0) {
        reply = 'Sabhi products ka stock sufficient hai (ya abhi koi product add nahi hai).';
      } else {
        const est = chosen.reduce((s, r) => s + r.estimatedCost, 0);
        pendingAction = {
          type: 'create_po',
          title: `Draft PO for ${matchedSupplier.name}`,
          summary: chosen.map((c) => `${c.brand} × ${c.suggestedQty} ${c.unit} (₹${c.estimatedCost})`).join(', '),
          payload: {
            supplierId: matchedSupplier._id,
            supplierName: matchedSupplier.name,
            items: chosen.map((c) => ({
              productId: c.productId,
              brand: c.brand,
              qty: c.suggestedQty,
              rate: Math.round(c.estimatedCost / c.suggestedQty),
              gstRate: 18,
            })),
            total: est,
          },
        };
        reply =
          lang === 'english'
            ? `I prepared a draft Purchase Order for **${matchedSupplier.name}** totaling **₹${est.toLocaleString('en-IN')}**. Please confirm below before I save it.`
            : `Maine **${matchedSupplier.name}** ke liye draft Purchase Order ready kiya hai (Total: **₹${est.toLocaleString('en-IN')}**). Confirm button dabaiye tabhi order save hoga.`;
      }
    }
  }
  // 2. Mutation Intent: Record payment / ledger entry (REQUIRES CONFIRMATION)
  else if (/(add|record|jama|entry|update).*(payment|ledger|udhaar|credit)/i.test(lower) || /received\s+₹?\d+/i.test(lower)) {
    const amtMatch = q.match(/(\d+(?:,\d+)*(?:\.\d+)?)/);
    const amount = amtMatch ? Number(amtMatch[1].replace(/,/g, '')) : 1000;
    const customer = customers.find((c) => lower.includes(c.name.split(' ')[0].toLowerCase())) || customers[0];
    if (!customer) {
      reply = 'Abhi koi farmer/customer record nahi hai. Pehle Farmers & Udhaar page mein customer add karein.';
    } else {
      pendingAction = {
        type: 'record_payment',
        title: `Record ₹${amount.toLocaleString('en-IN')} payment from ${customer.name}`,
        summary: `Current balance: ₹${customer.balance.toLocaleString('en-IN')} → New balance: ₹${Math.max(0, customer.balance - amount).toLocaleString('en-IN')}`,
        payload: {
          customerId: customer._id,
          customerName: customer.name,
          amount,
          mode: lower.includes('upi') ? 'upi' : 'cash',
        },
      };
      reply = `Confirmation required: **${customer.name}** ke ledger mein **₹${amount.toLocaleString('en-IN')}** jama entry karni hai? Neeche Confirm press karein.`;
    }
  }
  // 3. Mutation Intent: Change price (REQUIRES CONFIRMATION)
  else if (/(change|update|set|badlo).*(price|rate|mrp)/i.test(lower)) {
    const product = products.find((p) => lower.includes(p.brand.toLowerCase()));
    const amtMatch = q.match(/(\d{2,6})/);
    if (product && amtMatch) {
      const newPrice = Number(amtMatch[1]);
      pendingAction = {
        type: 'update_price',
        title: `Update ${product.brand} selling price`,
        summary: `₹${product.sellingPrice} → ₹${newPrice} (MRP ₹${product.mrp})`,
        payload: {
          productId: product._id,
          brand: product.brand,
          oldPrice: product.sellingPrice,
          newPrice,
        },
      };
      reply = `Safety check: Kya aap **${product.brand}** ka selling price **₹${product.sellingPrice}** se **₹${newPrice}** karna chahte hain? Confirm karein.`;
    } else {
      reply = 'Kripya product ka naam aur naya price batayein. Example: "Update Confidor price to 530"';
    }
  }
  // 4. Today's sales ("Aaj ki sale?")
  else if (/(aaj|today|sale|sales|bikri|revenue|आज)/i.test(lower)) {
    const todaySales = sales.filter((s) => s.date === today && s.status !== 'returned');
    const total = todaySales.reduce((s, x) => s + Number(x.total || 0), 0);
    const cash = todaySales.filter((s) => s.paymentMode === 'cash').reduce((s, x) => s + Number(x.paidAmount || 0), 0);
    const upi = todaySales.filter((s) => s.paymentMode === 'upi').reduce((s, x) => s + Number(x.paidAmount || 0), 0);
    const udhaar = todaySales.reduce((s, x) => s + Number(x.dueAmount || 0), 0);
    reply =
      lang === 'english'
        ? `Today's sales (${today}): **₹${total.toLocaleString('en-IN')}** across **${todaySales.length} bills**.\n• Cash: ₹${cash.toLocaleString('en-IN')}\n• UPI: ₹${upi.toLocaleString('en-IN')}\n• Credit (Udhaar): ₹${udhaar.toLocaleString('en-IN')}`
        : `Aaj ki sale (${today}): **₹${total.toLocaleString('en-IN')}** (${todaySales.length} bills).\n• Cash: ₹${cash.toLocaleString('en-IN')}\n• UPI: ₹${upi.toLocaleString('en-IN')}\n• Udhaar: ₹${udhaar.toLocaleString('en-IN')}`;
  }
  // 5. Expiring stock
  else if (/(expir|expire|expires|expiring|dead stock|एक्सपायर)/i.test(lower)) {
    const soon = batches
      .filter((b) => b.qty > 0 && b.expiryDate <= in30Str)
      .map((b) => {
        const p = products.find((x) => x._id === b.productId);
        return `• **${p?.brand || 'Product'}** (Batch \`${b.batchNo}\`) — Qty: ${b.qty}, Exp: **${b.expiryDate}** ${b.expiryDate < today ? '[EXPIRED - BLOCKED]' : ''}`;
      });
    reply = soon.length
      ? `Ye batches agle 30 dino mein expire ho rahe hain (ya ho chuke hain):\n${soon.join('\n')}\n\nFEFO billing inhe pehle bechne ke liye auto-select karegi (expired batches blocked hain).`
      : 'Agle 30 dino mein koi batch expire nahi ho raha hai.';
  }
  // 6. Product price / availability lookup
  else if (products.some((p) => lower.includes(p.brand.toLowerCase()) || lower.includes(p.technicalName.split(' ')[0].toLowerCase()))) {
    const p = products.find((x) => lower.includes(x.brand.toLowerCase()) || lower.includes(x.technicalName.split(' ')[0].toLowerCase()));
    const validQty = batches
      .filter((b) => b.productId === p._id && b.expiryDate >= today && b.qty > 0)
      .reduce((s, b) => s + b.qty, 0);
    reply = `**${p.brand}** (${p.technicalName})\n• Pack: ${p.packSize} | HSN: ${p.hsnCode} | GST: ${p.gstRate}%\n• MRP: ₹${p.mrp} | Selling Price: **₹${p.sellingPrice}** | Dealer Price: ₹${p.dealerPrice}\n• Available Valid Stock: **${validQty} ${p.unit}(s)**${p.banned ? '\n• **WARNING: BANNED / RESTRICTED — Billing Blocked**' : ''}`;
  }
  // 7. Customer / Farmer balance lookup
  else if (/(balance|udhaar|due|baki|pending|farmer|kisan)/i.test(lower)) {
    const matched = customers.find((c) => lower.includes(c.name.split(' ')[0].toLowerCase()));
    if (matched) {
      reply = `**${matched.name}** (${matched.village})\n• Pending Balance: **₹${matched.balance.toLocaleString('en-IN')}** / Limit ₹${matched.creditLimit.toLocaleString('en-IN')}\n• Crops: ${(matched.crops || []).join(', ')}\n• Harvest Repayment Date: **${matched.harvestRepaymentDate || 'Not set'}**\n• Loyalty Points: ${matched.loyaltyPoints}`;
    } else if (!customers.length) {
      reply = 'Abhi koi udhaar account nahi hai. Farmers & Udhaar page mein naye farmers add karein.';
    } else {
      const top = [...customers].sort((a, b) => b.balance - a.balance).slice(0, 4);
      const total = customers.reduce((s, c) => s + c.balance, 0);
      reply = `Total pending udhaar: **₹${total.toLocaleString('en-IN')}**\nTop accounts:\n${top.map((c) => `• ${c.name} (${c.village}): **₹${c.balance.toLocaleString('en-IN')}**`).join('\n')}`;
    }
  }
  // 8. Weather / Spray advisory
  else if (/(weather|spray|barish|rain|mausam|wind)/i.test(lower)) {
    const w = await getSprayWeatherAdvisory(
      shop.aiSettings?.weatherLat,
      shop.aiSettings?.weatherLon,
      shop.aiSettings?.weatherLocationName
    );
    reply = `Spray Advisory (${w.locationName}): **${w.sprayStatus}**\n• Temp: ${w.temperature}°C | Wind: ${w.windSpeed} km/h | Rain Prob: ${w.rainProbabilityNext6h}%\n• Best Window: ${w.bestWindow}\n• Note: ${w.alerts[0]}`;
  }
  // 9. Licences / compliance
  else if (/(licence|license|compliance|banned|audit)/i.test(lower)) {
    const soon = licences.filter((l) => l.expiryDate <= in30Str);
    reply = soon.length
      ? `Compliance Alert: ${soon.map((l) => `**${l.type}** (\`${l.licenceNo}\`) expires on **${l.expiryDate}**`).join('; ')}.`
      : `All ${licences.length} licences are active and valid.`;
  }
  // 10. Reorder / low stock
  else if (/(low stock|reorder|shortage|khatam|order)/i.test(lower)) {
    const reorder = await generateSmartReorders(orgId);
    const list = reorder.recommendations.slice(0, 4);
    reply = list.length
      ? `Smart Reorder Alerts (${reorder.season} Season):\n${list.map((r) => `• **${r.brand}**: Stock ${r.currentValidStock} → Suggest order **${r.suggestedQty} ${r.unit}** (~₹${r.estimatedCost})`).join('\n')}`
      : 'Abhi koi critical low stock nahi hai.';
  }
  // 11. Optional free Gemini/Groq fallback
  else {
    const geminiKey = shop.aiSettings?.geminiApiKey || process.env.GEMINI_API_KEY;
    const groqKey = shop.aiSettings?.groqApiKey || process.env.GROQ_API_KEY;
    if (geminiKey || groqKey) {
      reply = await callFreeLlm(q, { geminiKey, groqKey, lang, org: shop, salesCount: sales.length, productsCount: products.length });
    } else {
      reply =
        'Main aapki shop ke liye ye sab kar sakta hoon:\n• **"Aaj ki sale?"**\n• **"Which stock expires this month?"**\n• **"Weather spray alert?"**\n• **"Low stock alerts?"**\n• **"Make an order for supplier ..."** (with confirmation)';
    }
  }

  const saved = await tdb.create('chatMessages', {
    sessionId,
    role: 'assistant',
    text: reply,
    language: lang,
    pendingAction,
    actionStatus: pendingAction ? 'pending' : null,
    createdAtIso: new Date().toISOString(),
  });

  return saved;
}

export async function confirmChatAction(messageId, decision, user) {
  const tdb = tenantDb(user.orgId);
  const msg = await tdb.findById('chatMessages', messageId);
  if (!msg || !msg.pendingAction) {
    throw new Error('No pending action found on this message');
  }
  if (decision !== 'confirm') {
    const updated = await tdb.updateById('chatMessages', messageId, { actionStatus: 'cancelled' });
    return { status: 'cancelled', message: updated, summary: 'Action cancelled safely.' };
  }

  const { type, payload } = msg.pendingAction;
  let resultSummary = '';

  if (type === 'create_po') {
    const po = await tdb.create('purchases', {
      poNumber: `PO-AI-${Date.now().toString().slice(-4)}`,
      invoiceNo: `DRAFT-${Date.now().toString().slice(-4)}`,
      invoiceDate: new Date().toISOString().slice(0, 10),
      supplierId: payload.supplierId,
      supplierName: payload.supplierName,
      branchId: user?.branchId || '',
      type: 'purchase',
      status: 'ordered',
      items: payload.items,
      subtotal: payload.total,
      gstAmount: 0,
      discount: 0,
      creditNoteAmount: 0,
      total: payload.total,
      paidAmount: 0,
      dueDate: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
      schemeNotes: 'Created via AgriShield AI Chatbot (Owner Confirmed)',
      ocrSource: false,
      createdBy: user?.name || 'Owner',
    });
    await logAudit(user, 'AI_PO_CREATED', 'Purchase', po._id, `Chatbot created PO ${po.poNumber} for ${po.supplierName}`);
    resultSummary = `Purchase Order **${po.poNumber}** created for ${po.supplierName} (₹${po.total.toLocaleString('en-IN')}).`;
  } else if (type === 'record_payment') {
    const customer = await tdb.findById('customers', payload.customerId);
    if (!customer) throw new Error('Customer not found');
    const newBal = Math.max(0, Number(customer.balance || 0) - Number(payload.amount || 0));
    await tdb.updateById('customers', customer._id, { balance: newBal });
    await tdb.create('ledgerEntries', {
      entityType: 'customer',
      entityId: customer._id,
      entityName: customer.name,
      date: new Date().toISOString().slice(0, 10),
      type: 'payment',
      referenceNo: `AI-PAY-${Date.now().toString().slice(-4)}`,
      debit: 0,
      credit: payload.amount,
      balanceAfter: newBal,
      notes: `Payment recorded via AI Chatbot (${payload.mode})`,
      createdBy: user?.name || 'Owner',
    });
    await logAudit(user, 'AI_PAYMENT_RECORDED', 'Customer', customer._id, `Recorded ₹${payload.amount} payment from ${customer.name}`);
    resultSummary = `₹${payload.amount.toLocaleString('en-IN')} recorded for **${customer.name}**. New balance: ₹${newBal.toLocaleString('en-IN')}.`;
  } else if (type === 'update_price') {
    await tdb.updateById('products', payload.productId, { sellingPrice: payload.newPrice });
    await logAudit(user, 'AI_PRICE_UPDATED', 'Product', payload.productId, `Updated ${payload.brand} price ₹${payload.oldPrice} -> ₹${payload.newPrice}`);
    resultSummary = `**${payload.brand}** selling price updated to **₹${payload.newPrice}**.`;
  }

  const updated = await tdb.updateById('chatMessages', messageId, { actionStatus: 'confirmed' });
  await tdb.create('chatMessages', {
    sessionId: msg.sessionId || 'default',
    role: 'assistant',
    text: `Done! ${resultSummary}`,
    language: msg.language || 'hinglish',
    pendingAction: null,
    actionStatus: null,
    createdAtIso: new Date().toISOString(),
  });

  return { status: 'confirmed', message: updated, summary: resultSummary };
}

async function callFreeLlm(question, ctx) {
  const sys = `You are AgriShield AI assistant for an Indian pesticide/agro shop (${ctx.org.name || 'Agro Shop'}). Reply concisely in ${ctx.lang}. Never invent pesticide dosages—only recommend approved CIB&RC labels.`;
  try {
    if (ctx.geminiKey) {
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${ctx.geminiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contents: [{ parts: [{ text: `${sys}\nUser: ${question}` }] }] }),
        }
      );
      const data = await resp.json();
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (text) return text;
    }
    if (ctx.groqKey) {
      const resp = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${ctx.groqKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'llama-3.1-8b-instant',
          messages: [{ role: 'system', content: sys }, { role: 'user', content: question }],
        }),
      });
      const data = await resp.json();
      const text = data.choices?.[0]?.message?.content;
      if (text) return text;
    }
  } catch (err) {
    console.warn('[AI] Free LLM call failed:', err.message);
  }
  return 'Main aapki shop ke data se madad kar sakta hoon. Poochiye: "Aaj ki sale?", "Expiring stock?", ya "Weather spray alert?".';
}
