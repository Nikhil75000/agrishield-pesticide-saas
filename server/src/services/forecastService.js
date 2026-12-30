import { tenantDb } from '../config/db.js';

export function getCurrentSeason() {
  const month = new Date().getMonth() + 1;
  if (month >= 6 && month <= 10) return 'Kharif';
  if (month >= 11 || month <= 3) return 'Rabi';
  return 'Zaid';
}

export async function generateSmartReorders(orgId) {
  const tdb = tenantDb(orgId);
  const [products, batches, sales, suppliers] = await Promise.all([
    tdb.find('products'),
    tdb.find('batches'),
    tdb.find('sales'),
    tdb.find('suppliers'),
  ]);

  const season = getCurrentSeason();
  const todayStr = new Date().toISOString().slice(0, 10);

  const soldMap = {};
  for (const s of sales) {
    if (s.status === 'returned') continue;
    for (const item of s.items || []) {
      soldMap[item.productId] = (soldMap[item.productId] || 0) + Number(item.qty || 0);
    }
  }

  const recommendations = [];
  for (const p of products) {
    if (p.banned || p.recalled) continue;
    const validStock = batches
      .filter((b) => b.productId === p._id && b.expiryDate >= todayStr && b.qty > 0)
      .reduce((sum, b) => sum + Number(b.qty || 0), 0);

    const recentSold = soldMap[p._id] || 0;
    const dailyVelocity = Math.max(recentSold / 14, 0.5);
    const seasonMultiplier = p.season === season || p.season === 'Both' ? 1.35 : 0.85;

    const sampleBatch = batches.find((b) => b.productId === p._id && b.supplierId);
    const supplier = suppliers.find((s) => s._id === sampleBatch?.supplierId) || suppliers[0];
    const leadDays = supplier?.leadTimeDays || 5;

    const forecastedLeadDemand = Math.ceil(dailyVelocity * (leadDays + 14) * seasonMultiplier);
    const safetyThreshold = Math.max(p.reorderLevel || 20, forecastedLeadDemand);

    if (validStock < safetyThreshold) {
      const suggestedQty = Math.max(
        Math.ceil((safetyThreshold - validStock) * 1.15),
        p.unitsPerCarton ? Math.ceil(p.unitsPerCarton / 2) : 10
      );
      const urgency = validStock <= 10 ? 'critical' : validStock < (p.reorderLevel || 20) ? 'high' : 'medium';
      recommendations.push({
        productId: p._id,
        brand: p.brand,
        technicalName: p.technicalName,
        company: p.company,
        unit: p.unit,
        currentValidStock: validStock,
        reorderLevel: p.reorderLevel || 20,
        dailyVelocity: Number(dailyVelocity.toFixed(1)),
        season,
        seasonMultiplier,
        leadTimeDays: leadDays,
        suggestedQty,
        estimatedCost: Math.round(suggestedQty * (p.purchasePrice || 0)),
        supplierId: supplier?._id || '',
        supplierName: supplier?.name || 'Default Supplier',
        supplierPhone: supplier?.phone || '',
        urgency,
        reason: `${season} demand (${seasonMultiplier}x) + ${leadDays}d lead time; valid stock ${validStock} below target ${safetyThreshold}.`,
      });
    }
  }

  return {
    season,
    generatedAt: new Date().toISOString(),
    count: recommendations.length,
    totalEstimatedValue: recommendations.reduce((s, r) => s + r.estimatedCost, 0),
    recommendations: recommendations.sort((a, b) => {
      const rank = { critical: 0, high: 1, medium: 2 };
      return rank[a.urgency] - rank[b.urgency];
    }),
  };
}
