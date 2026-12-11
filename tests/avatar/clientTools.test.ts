import { describe, expect, it } from "vitest";
import { readClientToolCall } from "@/avatar/context";

describe("readClientToolCall", () => {
  it("reads a flat or nested client_tool_call passthrough", () => {
    const flat = { elevenlabs_event_type: "client_tool_call", data: { tool_name: "navigate_to", tool_call_id: "t1", parameters: { path: "/en" } } };
    const nested = { elevenlabs_event_type: "client_tool_call", data: { client_tool_call: flat.data } };
    const expected = { toolName: "navigate_to", toolCallId: "t1", parameters: { path: "/en" } };
    expect(readClientToolCall(flat)).toEqual(expected);
    expect(readClientToolCall(nested)).toEqual(expected);
  });

  it("ignores every other event, and a call without a name or id", () => {
    expect(readClientToolCall({ elevenlabs_event_type: "agent_response", data: {} })).toBeNull();
    expect(readClientToolCall({ elevenlabs_event_type: "client_tool_call", data: { tool_name: "x" } })).toBeNull();
    expect(readClientToolCall(null)).toBeNull();
  });
});
