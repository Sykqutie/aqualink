/* Small fetch wrapper for the AquaLink API. */
const API = (() => {
  async function request(path, options = {}) {
    const { method = 'GET', body, raw = false } = options;
    const headers = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    let response;
    try {
      response = await fetch(`/api${path}`, {
        method,
        headers,
        credentials: 'same-origin',
        body: body === undefined ? undefined : JSON.stringify(body)
      });
    } catch (error) {
      throw Object.assign(new Error('Cannot reach the server. Check your connection.'), { status: 0 });
    }
    if (raw) return response;
    let payload;
    try { payload = await response.json(); } catch (_) { payload = null; }
    if (!response.ok || (payload && payload.success === false)) {
      const message = payload && payload.error && payload.error.message
        ? payload.error.message
        : `Request failed (${response.status}).`;
      throw Object.assign(new Error(message), {
        status: response.status,
        details: payload && payload.error && payload.error.details
      });
    }
    return payload ? payload.data : {};
  }

  return {
    get: (path) => request(path),
    post: (path, body) => request(path, { method: 'POST', body }),
    patch: (path, body) => request(path, { method: 'PATCH', body }),
    del: (path) => request(path, { method: 'DELETE' }),
    request
  };
})();
