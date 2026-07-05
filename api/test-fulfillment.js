// TEMPORARY TEST ROUTE — delete after verifying the Dad hat self-fulfillment flow.
// GET /api/test-fulfillment?key=yetipoop-test-7fq3
// Simulates a Premium Embroidered Dad Hat order and runs the SAME code a real order
// runs: emails yetipoopskiwax@gmail.com + appends a row to the "Dad Hat Fulfillment" tab.
// Does NOT touch Stripe or Printful. Uses the Google/Gmail env vars already in Vercel.

const products = require('./_products-data');
const { handleManualFulfillment } = require('./_dad-hat-fulfillment');

const TEST_KEY = 'yetipoop-test-7fq3';

function getProductInfo(productId, variantId) {
  const product = products.find(p => p.id === productId);
  if (!product) return { title: 'Item', variantTitle: '' };
  const variant = product.variants.find(v => v.id === Number(variantId));
  return { title: product.title, variantTitle: variant?.title || '' };
}

module.exports = async function handler(req, res) {
  if (req.query.key !== TEST_KEY) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  // Fake order for the self-fulfilled hat.
  const session = {
    id: 'cs_test_' + Date.now(),
    amount_total: 3999,
    metadata: {
      cart: JSON.stringify([{ productId: 'yeti-hat-direct', variantId: 900001, quantity: 1 }]),
    },
  };
  const customer = { name: 'TEST ORDER', email: 'yetipoopskiwax@gmail.com', phone: '555-0100' };
  const shipping = {
    name: 'TEST ORDER',
    address: {
      line1: '123 Test St', line2: '', city: 'Kirkwood',
      state: 'CA', postal_code: '95646', country: 'US',
    },
  };
  const items = [{ productId: 'yeti-hat-direct', variantId: 900001, quantity: 1 }];

  try {
    await handleManualFulfillment({ session, shipping, customer, items, getProductInfo });
    return res.status(200).json({
      ok: true,
      message: 'Test order processed. Check yetipoopskiwax@gmail.com and the "Dad Hat Fulfillment" tab.',
      sessionId: session.id,
    });
  } catch (e) {
    return res.status(500).json({ ok: false, error: e.message });
  }
};
