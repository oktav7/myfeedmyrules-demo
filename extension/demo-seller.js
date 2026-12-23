// DEMO ONLY. Stands in for Polar inside this browser: nothing leaves the computer.
// The key DEMO is good, in any case. Every other key is not found.
globalThis.fetch = async (address, { body }) => {
  const good = JSON.parse(body).key.trim().toUpperCase() === 'DEMO';
  const answer = (status, data) => ({ status, json: async () => data });
  if (!good) return answer(404, { error: 'ResourceNotFound' });
  if (address.endsWith('deactivate')) return answer(204, null);
  return answer(200, { id: 'demo-place', license_key: { benefit_id: 'demo' } });
};
