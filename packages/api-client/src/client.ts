import createClient, { type Client } from 'openapi-fetch';
import type { paths } from './schema';

export interface ApiClientOptions {
  baseUrl: string;
  /** Returns the current access token, or null when signed out. Called per request. */
  getToken?: () => string | null | Promise<string | null>;
}

export type ApiClient = Client<paths>;

/**
 * The only way the web app talks to the API. Types come from the generated
 * OpenAPI schema, so a contract change surfaces as a type error here and at
 * every call site, not at runtime.
 */
export function createApiClient(options: ApiClientOptions): ApiClient {
  const client = createClient<paths>({ baseUrl: options.baseUrl });

  if (options.getToken) {
    client.use({
      async onRequest({ request }) {
        const token = await options.getToken!();
        if (token) {
          request.headers.set('Authorization', `Bearer ${token}`);
        }
        return request;
      },
    });
  }

  return client;
}
