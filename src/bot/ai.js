// Optional LLM fallback for open questions. Only used when OPENAI_API_KEY (or a compatible
// AI_BASE_URL endpoint) is set. The model only ANSWERS questions from the catalog.
// It cannot create orders: cart/checkout stay in the deterministic engine.
export async function aiAnswer(config, products, storeName, question, fetchImpl = fetch) {
  if (!config.ai.apiKey) return null;
  const catalogText = products.map((p) => `${p.id}. ${p.name} - ${p.price} EGP - stock ${p.stock} - ${p.desc}`).join('\n');
  try {
    const res = await fetchImpl(`${config.ai.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.ai.apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: config.ai.model,
        temperature: 0.3,
        max_tokens: 300,
        messages: [
          { role: 'system', content: `You are the WhatsApp assistant of the store "${storeName}". Reply in Egyptian Arabic, short and friendly. Use ONLY this catalog; never invent products, prices or policies. If unsure, tell the customer to write "خدمة العملاء". To order, tell them to write "اطلب" + product name.\nCatalog:\n${catalogText}` },
          { role: 'user', content: question },
        ],
      }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data.choices?.[0]?.message?.content?.trim() || null;
  } catch { return null; }
}
