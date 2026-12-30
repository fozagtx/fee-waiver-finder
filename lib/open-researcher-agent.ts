import type { RequestContext } from '@mastra/core/request-context';
import { mastra } from '@/mastra';

export type OnEvent = (event: { type: string; [key: string]: unknown }) => void;

// The chat and results panel know tools by these names
const CALL_NAMES: Record<string, string> = { search_web: 'firecrawl_search', read_page: 'firecrawl_scrape' };
const RESULT_NAMES: Record<string, string> = { search_web: 'web_search', read_page: 'deep_scrape' };

interface ToolOutput {
  content?: string;
  message?: string; // set instead of content when Mastra rejects the tool input
  screenshots?: Array<{ url: string; screenshot?: string }>;
}

function toUserError(error: unknown): Error {
  const statusCode = error && typeof error === 'object' && 'statusCode' in error ? error.statusCode : undefined;
  if (statusCode === 401) return new Error('OpenServ rejected the API key. Check OPENSERV_API_KEY.');
  if (statusCode === 402) return new Error('OpenServ is out of credits, or its monthly spend limit is used up. Raise it at console.openserv.ai.');
  return error instanceof Error && error.message ? error : new Error('The AI service failed without giving a reason. Try again.');
}

// Runs the waiver agent and translates its stream into the chat's events
export async function runWaiverAgent(prompt: string, requestContext: RequestContext, onEvent: OnEvent): Promise<string> {
  const stream = await mastra.getAgent('waiverAgent').stream(prompt, { requestContext });

  const blocks = new Map<string, string>(); // open reasoning and text blocks, by id
  const toolStarts = new Map<string, number>();
  let thinkingCount = 0;
  let toolCallCount = 0;
  let finalResponse = '';

  for await (const chunk of stream.fullStream) {
    switch (chunk.type) {
      case 'reasoning-delta':
      case 'text-delta':
        blocks.set(chunk.payload.id, (blocks.get(chunk.payload.id) ?? '') + chunk.payload.text);
        break;

      case 'reasoning-end': {
        const content = blocks.get(chunk.payload.id);
        blocks.delete(chunk.payload.id);
        if (content) onEvent({ type: 'thinking', number: ++thinkingCount, content });
        break;
      }

      case 'text-end': {
        const content = blocks.get(chunk.payload.id);
        blocks.delete(chunk.payload.id);
        if (content) finalResponse = content;
        break;
      }

      case 'tool-call': {
        const { toolCallId, toolName, args } = chunk.payload;
        toolStarts.set(toolCallId, Date.now());
        finalResponse = ''; // text before a tool call is not the answer
        onEvent({
          type: 'tool_call',
          number: ++toolCallCount,
          tool: CALL_NAMES[toolName] ?? toolName,
          parameters: toolName === 'read_page' && args && 'url' in args ? { source_url: args.url } : args,
        });
        break;
      }

      case 'tool-result':
      case 'tool-error': {
        const { toolCallId, toolName } = chunk.payload;
        const output: ToolOutput = chunk.type === 'tool-result'
          ? chunk.payload.result as ToolOutput
          : { content: chunk.payload.error instanceof Error ? chunk.payload.error.message : String(chunk.payload.error) };
        onEvent({
          type: 'tool_result',
          tool: RESULT_NAMES[toolName] ?? toolName,
          duration: Date.now() - (toolStarts.get(toolCallId) ?? Date.now()),
          result: output.content ?? output.message ?? '',
          screenshots: output.screenshots,
        });
        break;
      }

      case 'error':
        throw toUserError(chunk.payload.error);
    }
  }

  return finalResponse || 'The search reached its step limit before finishing. Anything found so far is saved below.';
}
