import { Agent } from '@mastra/core/agent';
import { openserv } from '../../lib/openserv';

export const followUpAgent = new Agent({
  id: 'follow-up-agent',
  name: 'Follow-up Agent',
  description: 'Suggests follow-up questions for a search query.',
  instructions: 'You generate follow-up research questions.',
  model: () => openserv(),
  defaultOptions: {
    modelSettings: { maxOutputTokens: 2000 }, // covers thinking
    providerOptions: { openai: { reasoningEffort: 'low', store: false } },
  },
});
