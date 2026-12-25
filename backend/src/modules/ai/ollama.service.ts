import { env } from "../../config/env.js";

export class ModelUnavailableError extends Error {}

export async function generateWithOllama(system: string, prompt: string): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45_000);
  try {
    const response = await fetch(`${env.OLLAMA_BASE_URL.replace(/\/$/, "")}/api/chat`, {
      method: "POST", signal: controller.signal, headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: env.OLLAMA_MODEL, stream: false, messages: [{ role: "system", content: system }, { role: "user", content: prompt }], options: { temperature: 0.1 } }),
    });
    if (!response.ok) throw new ModelUnavailableError("MarcOn AI is temporarily unavailable. Please try again later.");
    const data = await response.json() as { message?: { content?: string } };
    const content = data.message?.content?.trim();
    if (!content) throw new ModelUnavailableError("MarcOn AI returned an empty response.");
    return content;
  } catch (error) {
    if (error instanceof ModelUnavailableError) throw error;
    throw new ModelUnavailableError("MarcOn AI is temporarily unavailable. Please try again later.");
  } finally { clearTimeout(timer); }
}

export async function ollamaHealthy(): Promise<boolean> {
  try { const response = await fetch(`${env.OLLAMA_BASE_URL.replace(/\/$/, "")}/api/tags`, { signal: AbortSignal.timeout(3000) }); return response.ok; } catch { return false; }
}
