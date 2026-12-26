import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { currentUserId, notAuthenticated, sb } from "./_client";

export default defineTool({
  name: "list_lessons",
  title: "List mini-lessons",
  description: "List mini-lessons for a study context owned by the signed-in user.",
  inputSchema: {
    contextId: z.string().uuid().describe("Study context id whose lessons to list."),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ contextId }, ctx) => {
    if (!ctx.isAuthenticated()) return notAuthenticated;
    const client = sb(ctx);
    const userId = await currentUserId(client, ctx);
    if (!userId) return notAuthenticated;
    const { data, error } = await client
      .from("mini_lessons")
      .select("id, title, concept, lesson_order, page_start, page_end")
      .eq("context_id", contextId)
      .eq("user_id", userId)
      .order("lesson_order", { ascending: true });
    if (error) return { content: [{ type: "text", text: error.message }], isError: true };
    return {
      content: [{ type: "text", text: JSON.stringify(data ?? []) }],
      structuredContent: { lessons: data ?? [] },
    };
  },
});