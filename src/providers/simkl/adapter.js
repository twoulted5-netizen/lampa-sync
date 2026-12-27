import { SIMKL_CAPABILITIES } from './capabilities.js';
import { assertProvider } from '../contracts.js';

export function createSimklProviderAdapter({ http, auth, governor }) {
  if (!http || typeof http.request !== 'function') throw new TypeError('Simkl HTTP transport is required');
  if (!auth || typeof auth.getAccountId !== 'function') throw new TypeError('Simkl AUTH V2 adapter is required');
  if (!governor || typeof governor.execute !== 'function') throw new TypeError('Shared request governor is required');

  const provider = {
    id: 'simkl',
    capabilities: SIMKL_CAPABILITIES,
    isConnected: () => auth.isConnected(),
    getAccountId: () => auth.getAccountId(),

    invalidateCache(cacheKey = null) {
      governor.invalidate({ providerId: 'simkl', accountId: auth.getAccountId(), cacheKey });
    },

    request(method, path, body = null, options = {}) {
      const accountId = auth.getAccountId();
      const normalizedMethod = String(method).toUpperCase();
      const request = governor.execute({
        providerId: 'simkl',
        accountId,
        operation: normalizedMethod + ' ' + path,
        method: normalizedMethod,
        cacheKey: options.cacheKey || null,
        cacheTtlMs: options.cacheTtlMs || 0,
        deduplicate: options.deduplicate !== false,
        retryReadOnce: options.retryReadOnce === true && normalizedMethod === 'GET',
        onDispatch: options.onDispatch,
        run: async () => {
          const requestClientId = auth.getClientId();
          const send = async () => {
            const accessToken = await auth.getAccessToken();
            if (auth.getClientId() !== requestClientId || (accountId && auth.getAccountId() !== accountId)) {
              const contextError = new Error('Simkl account changed before request dispatch');
              contextError.code = 'ACCOUNT_CONTEXT_CHANGED';
              throw contextError;
            }
            return http.request({ method: normalizedMethod, path, body, accessToken, clientId: requestClientId });
          };
          try {
            return await send();
          } catch (error) {
            if (Number(error.status) !== 401 || error.apiCode === 'user_token_required') throw error;
            await auth.refreshAccessToken();
            return send();
          }
        }
      });
      return request;
    },

    async getAllItems(collection, options = {}) {
      if (!SIMKL_CAPABILITIES.collections.includes(collection)) throw new TypeError('Unknown Simkl collection');
      return provider.request('GET', '/sync/all-items/' + collection, null, {
        cacheKey: options.cacheKey || 'all-items:' + collection,
        cacheTtlMs: options.cacheTtlMs || 0,
        retryReadOnce: true
      });
    }
  };

  return assertProvider(provider);
}