import { Mastra } from '@mastra/core';
import { followUpAgent } from './agents/follow-up-agent';
import { waiverAgent } from './agents/waiver-agent';

export const mastra = new Mastra({
  agents: { waiverAgent, followUpAgent },
});
