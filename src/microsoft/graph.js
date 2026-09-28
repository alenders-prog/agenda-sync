// Minimale Microsoft Graph-client op basis van fetch.
// Docs: https://learn.microsoft.com/graph/use-the-api

const { getAccessToken } = require('./client');

const GRAPH = 'https://graph.microsoft.com/v1.0';

class GraphError extends Error {
  constructor(status, body) {
    const detail = body && body.error ? `${body.error.code}: ${body.error.message}` : JSON.stringify(body);
    super(`Microsoft Graph ${status} – ${detail}`);
    this.status = status;
    this.code = body && body.error && body.error.code;
  }
}

async function graph(method, pathOrUrl, { body, headers = {} } = {}) {
  const url = pathOrUrl.startsWith('https://') ? pathOrUrl : GRAPH + pathOrUrl;

  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${await getAccessToken()}`,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...headers,
      },
      body: body ? JSON.stringify(body) : undefined,
    });

    // Bij throttling (429) of tijdelijke storing even wachten en opnieuw proberen.
    if ((res.status === 429 || res.status === 503) && attempt < 3) {
      const wait = Number(res.headers.get('retry-after')) || 2 ** attempt;
      await new Promise((r) => setTimeout(r, wait * 1000));
      continue;
    }

    if (res.status === 204) return null;
    const text = await res.text();
    const data = text ? JSON.parse(text) : null;
    if (!res.ok) throw new GraphError(res.status, data);
    return data;
  }
}

/** Haalt alle pagina's van een lijst op (volgt @odata.nextLink). */
async function graphList(path, options) {
  const items = [];
  let next = path;
  while (next) {
    const page = await graph('GET', next, options);
    items.push(...(page.value || []));
    next = page['@odata.nextLink'];
  }
  return items;
}

module.exports = { graph, graphList, GraphError };
