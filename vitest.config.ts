import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react-swc";
import path from "path";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.{test,spec}.{ts,tsx}"],
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
      // Le Edge Function (Deno) importano da URL/npm: nei test di autorizzazione
      // (src/test/authz) sono sostituiti da stub locali, così gli handler reali
      // girano in vitest contro un database finto.
      "https://deno.land/std@0.168.0/http/server.ts": path.resolve(__dirname, "./src/test/authz/stubs/denoServer.ts"),
      "https://esm.sh/@supabase/supabase-js@2": path.resolve(__dirname, "./src/test/authz/stubs/supabaseJs.ts"),
      "npm:@supabase/supabase-js@2.91.1": path.resolve(__dirname, "./src/test/authz/stubs/supabaseJs.ts"),
      "https://esm.sh/jose@5.9.6": path.resolve(__dirname, "./src/test/authz/stubs/jose.ts"),
      "https://esm.sh/jszip@3.10.1": path.resolve(__dirname, "./src/test/authz/stubs/unused.ts"),
      "https://esm.sh/mammoth@1.12.0": path.resolve(__dirname, "./src/test/authz/stubs/unused.ts"),
      "https://esm.sh/pdfjs-serverless@0.5.1?bundle": path.resolve(__dirname, "./src/test/authz/stubs/unused.ts"),
      "npm:react@18.3.1": path.resolve(__dirname, "./node_modules/react"),
      "npm:@react-email/components@0.0.22": path.resolve(__dirname, "./src/test/authz/stubs/reactEmail.tsx"),
      "npm:web-push@3.6.7": path.resolve(__dirname, "./src/test/authz/stubs/unused.ts"),
    },
  },
});
