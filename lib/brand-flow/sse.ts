export interface SseEvent {
  event: string;
  data: string;
  id?: string;
}

/** SSE 텍스트 버퍼에서 완성된 이벤트(빈 줄로 끝난 것)를 뽑고 남은 조각을 돌려준다. `:` 주석 · `retry:` 줄은 무시한다. */
export function parseSseChunk(buffer: string): { events: SseEvent[]; rest: string } {
  const text = buffer.replace(/\r\n/g, "\n");
  const blocks = text.split("\n\n");
  const rest = blocks.pop() ?? "";
  const events: SseEvent[] = [];
  for (const block of blocks) {
    let event = "";
    let id: string | undefined;
    const data: string[] = [];
    for (const line of block.split("\n")) {
      if (!line || line.startsWith(":")) continue;
      const i = line.indexOf(":");
      const field = i < 0 ? line : line.slice(0, i);
      const value = i < 0 ? "" : line.slice(i + 1).replace(/^ /, "");
      if (field === "event") event = value;
      else if (field === "data") data.push(value);
      else if (field === "id") id = value;
    }
    if (!event && !data.length) continue;
    events.push({ event: event || "message", data: data.join("\n"), ...(id !== undefined && { id }) });
  }
  return { events, rest };
}
