export interface ParsedChunkResult {
  contentDelta: string;
  reasoningDelta: string;
}

/**
 * Stateful parser for OpenAI-compatible SSE frames plus inline <think>...</think>
 * reasoning isolation across arbitrarily split token boundaries.
 */
export class ThinkAndSseStreamParser {
  private sseBuffer = '';
  private inThinkTag = false;
  private tagMatchBuffer = '';

  /**
   * Feeds a raw decoded UTF-8 string chunk from a ReadableStream.
   * Returns `{ events, done }` where each event emits separated content vs. reasoning.
   */
  public feedSseChunk(chunkText: string): {
    contentDelta: string;
    reasoningDelta: string;
    done: boolean;
  } {
    this.sseBuffer += chunkText.replace(/\r\n/g, '\n');
    let contentDelta = '';
    let reasoningDelta = '';
    let done = false;

    let boundary = this.sseBuffer.indexOf('\n\n');
    while (boundary !== -1) {
      const frame = this.sseBuffer.slice(0, boundary);
      this.sseBuffer = this.sseBuffer.slice(boundary + 2);

      const frameResult = this.processSseFrame(frame);
      contentDelta += frameResult.contentDelta;
      reasoningDelta += frameResult.reasoningDelta;
      if (frameResult.done) {
        done = true;
      }

      boundary = this.sseBuffer.indexOf('\n\n');
    }

    return { contentDelta, reasoningDelta, done };
  }

  /**
   * Flushes any trailing partial tag buffer once the stream ends.
   */
  public flush(): ParsedChunkResult {
    let contentDelta = '';
    let reasoningDelta = '';

    if (this.sseBuffer.trim().length > 0) {
      const tail = this.processSseFrame(this.sseBuffer);
      contentDelta += tail.contentDelta;
      reasoningDelta += tail.reasoningDelta;
      this.sseBuffer = '';
    }

    if (this.tagMatchBuffer.length > 0) {
      if (this.inThinkTag) {
        reasoningDelta += this.tagMatchBuffer;
      } else {
        contentDelta += this.tagMatchBuffer;
      }
      this.tagMatchBuffer = '';
    }

    return { contentDelta, reasoningDelta };
  }

  private processSseFrame(frame: string): {
    contentDelta: string;
    reasoningDelta: string;
    done: boolean;
  } {
    let contentDelta = '';
    let reasoningDelta = '';
    let done = false;

    const lines = frame.split('\n');
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;
      const dataStr = trimmed.slice(5).trim();
      if (!dataStr) continue;
      if (dataStr === '[DONE]') {
        done = true;
        continue;
      }

      try {
        const json = JSON.parse(dataStr) as {
          choices?: Array<{
            delta?: {
              content?: string | null;
              reasoning_content?: string | null;
              reasoning?: string | null;
            };
          }>;
        };

        const delta = json.choices?.[0]?.delta;
        if (!delta) continue;

        if (typeof delta.reasoning_content === 'string' && delta.reasoning_content.length > 0) {
          reasoningDelta += delta.reasoning_content;
        }
        if (typeof delta.reasoning === 'string' && delta.reasoning.length > 0) {
          reasoningDelta += delta.reasoning;
        }
        if (typeof delta.content === 'string' && delta.content.length > 0) {
          const split = this.routeContentThroughThinkFilter(delta.content);
          contentDelta += split.contentDelta;
          reasoningDelta += split.reasoningDelta;
        }
      } catch {
        // Ignore malformed or partial JSON keepalive comments
      }
    }

    return { contentDelta, reasoningDelta, done };
  }

  /**
   * Routes delta.content through a character-safe <think>...</think> state machine
   * so partial tags like "<thi" + "nk>" or "</thi" + "nk>" across chunks never leak.
   */
  public routeContentThroughThinkFilter(text: string): ParsedChunkResult {
    const combined = this.tagMatchBuffer + text;
    this.tagMatchBuffer = '';

    let contentDelta = '';
    let reasoningDelta = '';
    let i = 0;

    while (i < combined.length) {
      if (!this.inThinkTag) {
        const openIdx = combined.indexOf('<think>', i);
        const partialIdx = combined.lastIndexOf('<');

        if (openIdx !== -1) {
          contentDelta += combined.slice(i, openIdx);
          this.inThinkTag = true;
          i = openIdx + '<think>'.length;
          continue;
        }

        // Check if tail ends with a prefix of "<think>"
        if (partialIdx >= i) {
          const tail = combined.slice(partialIdx);
          if ('<think>'.startsWith(tail)) {
            contentDelta += combined.slice(i, partialIdx);
            this.tagMatchBuffer = tail;
            break;
          }
        }

        contentDelta += combined.slice(i);
        break;
      } else {
        const closeIdx = combined.indexOf('</think>', i);
        const partialIdx = combined.lastIndexOf('<');

        if (closeIdx !== -1) {
          reasoningDelta += combined.slice(i, closeIdx);
          this.inThinkTag = false;
          i = closeIdx + '</think>'.length;
          continue;
        }

        // Check if tail ends with a prefix of "</think>"
        if (partialIdx >= i) {
          const tail = combined.slice(partialIdx);
          if ('</think>'.startsWith(tail)) {
            reasoningDelta += combined.slice(i, partialIdx);
            this.tagMatchBuffer = tail;
            break;
          }
        }

        reasoningDelta += combined.slice(i);
        break;
      }
    }

    return { contentDelta, reasoningDelta };
  }
}
