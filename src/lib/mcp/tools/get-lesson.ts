import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { currentUserId, notAuthenticated, sb } from "./_client";

export default defineTool({
  name: "get_lesson",
  title: "Get mini-lesson",
  description: "Return the full content of a mini-lesson (title, concept, explanation, example) owned by the signed-in user.",
  inputSchema: {
    id: z.string().uuid().describe("Mini-lesson id."),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ id }, ctx) => {
    if (!ctx.isAuthenticated()) return notAuthenticated;
    const client = sb(ctx);
    const userId = await currentUserId(client, ctx);
    if (!userId) return notAuthenticated;
    const { data, error } = await client
      .from("mini_lessons")
      .select("id, title, concept, explanation, example, lesson_order, page_start, page_end, context_id")
      .eq("id", id)
      .eq("user_id", userId)
      .maybeSingle();
    if (error) return { content: [{ type: "text", text: error.message }], isError: true };
    if (!data) return { content: [{ type: "text", text: "Not found" }], isError: true };
    return {
      content: [{ type: "text", text: JSON.stringify(data) }],
      structuredContent: { lesson: data },
    };
  },
});