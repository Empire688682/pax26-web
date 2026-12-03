/**
 * AI Provider Abstraction Layer
 *
 * Tries providers in order: Groq → Mistral
 * Each provider has a timeout and graceful error handling.
 * Never throws — always returns { text } or { error }.
 */

import Groq from 'groq-sdk';
import { Mistral } from '@mistralai/mistralai';

const TIMEOUT_MS = 6000; // 6 seconds per provider limit

/**
 * Wraps a promise with a timeout.
 */
function withTimeout(promise, ms) {
  return Promise.race([
    promise,
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error(`Provider timed out after ${ms}ms`)), ms)
    ),
  ]);
}

/**
 * Try Groq (llama-3.1-8b-instant primary — free tier)
 */
async function tryGroq(systemPrompt, history, userMessage) {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) throw new Error('GROQ_API_KEY not set');

  const groq = new Groq({ apiKey });

  // Convert history to OpenAI-style messages
  const messages = [
    { role: 'system', content: systemPrompt },
    ...history.map((h) => ({
      role: h.role === 'model' ? 'assistant' : 'user',
      content: h.parts?.[0]?.text ?? '',
    })),
    { role: 'user', content: userMessage },
  ];

  const modelsToTry = [
    'llama-3.1-8b-instant',
    'llama-3.1-70b-versatile',
    'openai/gpt-oss-120b',
    'mixtral-8x7b-32768',
  ];

  for (const modelName of modelsToTry) {
    try {
      const completion = await withTimeout(
        groq.chat.completions.create({
          model: modelName,
          messages,
          max_tokens: 1024,
          temperature: 0.7,
        }),
        TIMEOUT_MS
      );

      const text = completion.choices?.[0]?.message?.content;
      if (!text) continue;

      console.log(`[aiProvider] Groq success with model: ${modelName}`);
      return { text };
    } catch (err) {
      console.warn(`[aiProvider] Groq ${modelName} failed: ${err.message}`);
      if (err?.status === 401 || err?.message?.includes('Invalid API Key')) {
        throw err;
      }
      continue;
    }
  }

  throw new Error('All Groq models exhausted');
}

/**
 * Try Mistral (mistral-small-latest — free tier available)
 */
async function tryMistral(systemPrompt, history, userMessage) {
  const apiKey = process.env.MISTRAL_API_KEY;
  if (!apiKey) throw new Error('MISTRAL_API_KEY not set');

  const mistral = new Mistral({ apiKey });

  const messages = [
    { role: 'system', content: systemPrompt },
    ...history.map((h) => ({
      role: h.role === 'model' ? 'assistant' : 'user',
      content: h.parts?.[0]?.text ?? '',
    })),
    { role: 'user', content: userMessage },
  ];

  const modelsToTry = [
    'mistral-small-latest',
    'open-mistral-7b',
    'open-mistral-nemo',
    'mistral-medium-latest',
    'mistral-large-latest',
  ];

  for (const modelName of modelsToTry) {
    try {
      const result = await withTimeout(
        mistral.chat.complete({
          model: modelName,
          messages,
          maxTokens: 1024,
          temperature: 0.7,
        }),
        TIMEOUT_MS
      );

      const text = result.choices?.[0]?.message?.content;
      if (!text) continue;

      console.log(`[aiProvider] Mistral success with model: ${modelName}`);
      return { text };
    } catch (err) {
      console.warn(`[aiProvider] Mistral ${modelName} failed: ${err.message}`);
      if (err?.status === 401 || err?.raw_status_code === 401 || err?.message?.includes('Unauthorized')) {
        throw err;
      }
      continue;
    }
  }

  throw new Error('All Mistral models exhausted');
}

/**
 * Main entry point — tries providers in order, returns first success.
 *
 * @param {string} systemPrompt
 * @param {Array}  history       - Gemini-style: [{ role: 'user'|'model', parts: [{ text }] }]
 * @param {string} userMessage
 * @returns {{ text: string } | { error: string }}
 */
export async function generateAIResponse(systemPrompt, history, userMessage) {
  const providers = [
    { name: 'Groq',    fn: tryGroq    },
    { name: 'Mistral', fn: tryMistral },
  ];

  const errors = [];

  for (const provider of providers) {
    try {
      const result = await provider.fn(systemPrompt, history, userMessage);
      return result;
    } catch (err) {
      console.error(`[aiProvider] ${provider.name} failed: ${err.message}`);
      errors.push(`${provider.name}: ${err.message}`);
    }
  }

  // All providers failed
  console.error('[aiProvider] All providers failed:', errors);
  return {
    error: 'Our Agent assistant is temporarily unavailable. Please try again in a moment.',
  };
}
