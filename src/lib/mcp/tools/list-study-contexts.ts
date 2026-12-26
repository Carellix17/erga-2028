import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { currentUserId, notAuthenticated, sb } from "./_client";

export default defineTool({
  name: "list_study_contexts",
  title: "List study contexts",
  description: "List the signed-in user's study contexts (uploaded PDFs, photos, web-search topics) with their processing status.",
  inputSchema: {
    limit: z.number().int().min(1).max(100).default(20).describe("Maximum number of contexts to return."),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ limit }, ctx) => {
    if (!ctx.isAuthenticated()) return notAuthenticated;
    const client = sb(ctx);
    const userId = await currentUserId(client, ctx);
    if (!userId) return notAuthenticated;
    const { data, error } = await client
      .from("study_contexts")
      .select("id, file_name, processing_status, generation_status, created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(limit);
    if (error) return { content: [{ type: "text", text: error.message }], isError: true };
    return {
      content: [{ type: "text", text: JSON.stringify(data ?? []) }],
      structuredContent: { contexts: data ?? [] },
    };
  },
});