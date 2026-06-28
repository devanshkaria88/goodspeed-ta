import type { OpenAICompatibleConfig } from './openai-compatible.provider';

/**
 * The catalog of OpenAI-compatible providers. This is configuration, not code.
 *
 * Every entry here speaks the same `/v1/chat/completions` protocol, so they all
 * run through the one OpenAICompatibleProvider adapter. Adding a provider that
 * follows the OpenAI spec means adding one object below: an id, a label, the base
 * URL, and the models it serves. No adapter, no application-code change, no new
 * type. That is the whole point of the abstraction.
 *
 * Model lists live here (backend config) rather than the frontend, which gets
 * them from GET /providers. Swapping a model is a config edit. For an endpoint
 * whose models are dynamic (a local Ollama), the natural extension is to read
 * GET /v1/models at runtime; noted in the README.
 *
 * Ollama's base URL can be pointed elsewhere with OLLAMA_BASE_URL.
 */
export const OPENAI_COMPATIBLE_PROVIDERS: OpenAICompatibleConfig[] = [
  {
    id: 'openai',
    label: 'OpenAI',
    baseURL: 'https://api.openai.com/v1',
    models: [
      { id: 'gpt-4.1', label: 'GPT-4.1', contextWindow: 1_047_576 },
      { id: 'gpt-4.1-mini', label: 'GPT-4.1 mini', contextWindow: 1_047_576 },
      { id: 'gpt-4o', label: 'GPT-4o', contextWindow: 128_000 },
    ],
  },
  {
    id: 'groq',
    label: 'Groq',
    baseURL: 'https://api.groq.com/openai/v1',
    models: [
      { id: 'llama-3.3-70b-versatile', label: 'Llama 3.3 70B', contextWindow: 131_072 },
      { id: 'llama-3.1-8b-instant', label: 'Llama 3.1 8B Instant', contextWindow: 131_072 },
    ],
  },
  {
    id: 'together',
    label: 'Together AI',
    baseURL: 'https://api.together.xyz/v1',
    models: [
      {
        id: 'meta-llama/Llama-3.3-70B-Instruct-Turbo',
        label: 'Llama 3.3 70B Turbo',
        contextWindow: 131_072,
      },
      {
        id: 'Qwen/Qwen2.5-72B-Instruct-Turbo',
        label: 'Qwen 2.5 72B Turbo',
        contextWindow: 32_768,
      },
    ],
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    baseURL: 'https://openrouter.ai/api/v1',
    models: [
      { id: 'openai/gpt-4.1', label: 'GPT-4.1 (via OpenRouter)', contextWindow: 1_047_576 },
      {
        id: 'anthropic/claude-3.5-sonnet',
        label: 'Claude 3.5 Sonnet (via OpenRouter)',
        contextWindow: 200_000,
      },
      {
        id: 'meta-llama/llama-3.3-70b-instruct',
        label: 'Llama 3.3 70B (via OpenRouter)',
        contextWindow: 131_072,
      },
    ],
  },
  {
    id: 'ollama',
    label: 'Ollama (local)',
    baseURL: process.env.OLLAMA_BASE_URL ?? 'http://localhost:11434/v1',
    apiKeyRequired: false,
    models: [
      { id: 'llama3.2', label: 'Llama 3.2', contextWindow: 131_072 },
      { id: 'qwen2.5', label: 'Qwen 2.5', contextWindow: 32_768 },
    ],
  },
];
