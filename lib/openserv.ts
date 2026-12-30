// OpenServ (SERV Reasoning) model IDs: https://docs.openserv.ai/serv-reasoning/models
const MODEL = 'gpt-5.4-nano';

// Uses OpenServ's Responses endpoint, which serves OpenAI models only. Agent options go under `openai`.
export function openserv() {
  const apiKey = process.env.OPENSERV_API_KEY;
  if (!apiKey) {
    throw new Error('OPENSERV_API_KEY environment variable is not set');
  }
  return { id: `openserv/${MODEL}` as const, url: 'https://inference-api.openserv.ai/v1', apiKey, api: 'responses' as const };
}
