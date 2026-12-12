/** Shapes shared by the AI analyser, the server and the GUI. */

export type AiProvider = 'local' | 'ollama' | 'openai' | 'custom';

export interface AiConfig {
  provider: AiProvider;
  model: string;
  /** Base URL without a trailing slash. Ignored by the local provider. */
  baseUrl: string;
  /** Name of the environment variable that holds the key. The key itself is never stored. */
  apiKeyEnv: string;
  /** False keeps the built-in analyser even when a provider is configured. */
  enabled: boolean;
  timeoutMs: number;
}

export interface AiAnalysis {
  ok: boolean;
  provider: AiProvider;
  model: string;
  /** Markdown-ish text with the answer. */
  text: string;
  /** One-paragraph summary, always produced locally so it is available instantly. */
  summary: string;
  /** 'model' when an external model answered, 'local' for the built-in analyser. */
  source: 'local' | 'model';
  /** Set when a remote provider failed and the local answer was used instead. */
  warning?: string;
}
