const AdminApi = {
  // Vercel bere požadavek nejvýš do 4,5 MB a data s historickými ročníky jsou
  // větší, proto se velká těla posílají zkomprimovaná gzipem (server je rozbalí).
  async gzipBody(obj) {
    const json = JSON.stringify(obj);
    if (typeof CompressionStream === 'undefined') {
      return { headers: { 'Content-Type': 'application/json' }, body: json };
    }
    const stream = new Blob([json]).stream().pipeThrough(new CompressionStream('gzip'));
    const body = await new Response(stream).arrayBuffer();
    return {
      headers: { 'Content-Type': 'application/octet-stream', 'X-Body-Encoding': 'gzip' },
      body,
    };
  },

  async call(path, options = {}) {
    let headers;
    let body;
    if (options.body && options.gzip) {
      ({ headers, body } = await this.gzipBody(options.body));
    } else if (options.body) {
      headers = { 'Content-Type': 'application/json' };
      body = JSON.stringify(options.body);
    }
    const res = await fetch(path, { method: options.method || 'GET', headers, body });
    let json = null;
    try {
      json = await res.json();
    } catch {
      // no body
    }
    if (!res.ok) {
      const err = new Error((json && json.error) || `Požadavek selhal (${res.status})`);
      err.status = res.status;
      err.body = json;
      throw err;
    }
    return json;
  },

  status() {
    return this.call('/api/auth/status');
  },
  login(password) {
    return this.call('/api/auth/login', { method: 'POST', body: { password } });
  },
  logout() {
    return this.call('/api/auth/logout', { method: 'POST' });
  },
  currentData() {
    return this.call('/api/current-data');
  },
  syncFetch(competitionKey) {
    return this.call('/api/sync/fetch', { method: 'POST', body: { competitionKey } });
  },
  discoverCompetitions(tournamentId) {
    return this.call(`/api/sync/discover-competitions?tournamentId=${encodeURIComponent(tournamentId)}`);
  },
  publish(data, message) {
    return this.call('/api/publish', { method: 'POST', body: { data, message }, gzip: true });
  },
};
