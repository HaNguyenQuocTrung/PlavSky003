export function createHttpAdapter({ resourcePath, apiClient }) {
  if (!resourcePath || !apiClient) throw new TypeError("resourcePath and apiClient are required.");
  const base = `/${String(resourcePath).replace(/^\/+|\/+$/g, "")}`;
  const unwrap = async (promise) => (await promise).data;
  return {
    async list() { const data = await unwrap(apiClient.get(base)); return Array.isArray(data) ? data : (data?.items || data?.records || []); },
    async get(id) { try { return await unwrap(apiClient.get(`${base}/${encodeURIComponent(id)}`)); } catch (error) { if (error.status === 404) return null; throw error; } },
    async put(record) { return unwrap(apiClient.put(`${base}/${encodeURIComponent(record.id)}`, record)); },
    async remove(id) { try { await unwrap(apiClient.delete(`${base}/${encodeURIComponent(id)}`)); return true; } catch (error) { if (error.status === 404) return false; throw error; } },
    async replaceAll(records) { const data = await unwrap(apiClient.put(base, { records })); return Array.isArray(data) ? data : records; },
  };
}
