/* eslint-disable @typescript-eslint/no-explicit-any -- P20-targhetta: quarantena documentata. Gli any sono eredita' dello scaffale Deno (prova del nove: 14 errori prima / 14 dopo sulle due funzioni toccate, zero aggiunti da questo pacco). I file gia' usano deno-lint-ignore mirati per il loro linter di casa; questo segnalibro vale per il cancello eslint node. */
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { withCors, errorResponse, successResponse } from "../_shared/auth.ts";
import { checkRateLimit, rateLimitResponse } from "../_shared/rateLimit.ts";
import { optionalUuid } from "../_shared/inputGuards.ts";
import { logErrorDiag, logRef } from "../_shared/logRef.ts";
import { mammothHtmlToMarkdown } from "../_shared/docxMarkdown.ts";
import { pptxSlideXmlToText, odfContentXmlToText, odpContentXmlToText } from "../_shared/officeXml.ts";

const MAX_FILE_SIZE = 100 * 1024 * 1024; // 100MB
const MAX_IMAGE_SIZE = 8 * 1024 * 1024; // limite morbido per singola foto (dopo compressione client)
// 📱 P19: HEIC/HEIF di iPhone spesso non sono comprimibili dal browser (canvas
// non li decodifica): passano originali, e 8 MB sono troppo pochi per una foto
// 48MP non ricodificata. Tetto dedicato più alto (l'analisi AI li regge).
const MAX_HEIC_IMAGE_SIZE = 14 * 1024 * 1024;
const isHeicFile = (f: File) =>
  f.type === "image/heic" || f.type === "image/heif" || /\.hei[cf]$/i.test(f.name);
const MAX_IMAGES = 20;
const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"];

// 🩺 P7: il vecchio trigger era un solo colpo fire-and-forget — un blip di
// rete e il materiale restava "in elaborazione" PER SEMPRE. Ora si ritenta
// una volta prima di arrendersi (il resto lo cura l'azione "reprocess"
// di extract-pdf, che il client può richiedere all'utente).
async function triggerBackgroundProcessing(
  processUrl: string,
  serviceKey: string,
  body: Record<string, unknown>,
): Promise<void> {
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const resp = await fetch(processUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${serviceKey}` },
        body: JSON.stringify(body),
      });
      if (resp.ok) return;
      console.error(`[P7] trigger elaborazione: HTTP ${resp.status} (tentativo ${attempt}/2)`);
    } catch (err) {
      console.error(`[P7] trigger elaborazione: rete giù (tentativo ${attempt}/2)`, err);
    }
    if (attempt < 2) await new Promise((r) => setTimeout(r, 800));
  }
}

// 📄 P17 — il lettore universale: PDF, DOCX, PPTX, ODT, ODP, TXT e MD.
type FileKind = "pdf" | "docx" | "pptx" | "odt" | "odp" | "text";

function fileKind(file: File): FileKind | null {
  const name = file.name.toLowerCase();
  if (file.type === "application/pdf" || name.endsWith(".pdf")) return "pdf";
  if (name.endsWith(".docx") || file.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") return "docx";
  if (name.endsWith(".pptx") || file.type === "application/vnd.openxmlformats-officedocument.presentationml.presentation") return "pptx";
  if (name.endsWith(".odt") || file.type === "application/vnd.oasis.opendocument.text") return "odt";
  if (name.endsWith(".odp") || file.type === "application/vnd.oasis.opendocument.presentation") return "odp";
  if (file.type.startsWith("text/") || name.endsWith(".txt") || name.endsWith(".md") || name.endsWith(".markdown")) return "text";
  return null;
}

// 🥇 P18 — il DOCX letto "da nobile": mammoth (via esm.sh) ricostruisce la
// STRUTTURA vera (titoli, elenchi, tabelle) in HTML, e il nostro traduttore
// puro (_shared/docxMarkdown) la rende Markdown per il caveau. Se mammoth non
// risponde o il file lo manda in crisi, si apre il paracadute: il frullatore
// regex di P17, che perde l'eleganza ma porta a casa il testo.
async function extractDocxMarkdown(file: File): Promise<string> {
  try {
    const mod = await import("https://esm.sh/mammoth@1.12.0");
    // deno-lint-ignore no-explicit-any
    const mammoth: any = (mod as any).default ?? mod;
    const result = await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() });
    if (result?.messages?.length) {
      console.log("mammoth, avvisi di conversione:", result.messages.length);
    }
    const md = mammothHtmlToMarkdown(String(result?.value ?? ""));
    if (md.trim().length < 2) throw new Error("markdown vuoto");
    return md;
  } catch (e) {
    console.warn("mammoth non disponibile o DOCX ostico: apro il paracadute regex:", e);
    return await extractDocxTextLegacy(file);
  }
}

// 🪂 P17 — il "frullatore" originale: apre word/document.xml e spazza via i
// tag col machete. Ora fa da paracadute di mammoth.
async function extractDocxTextLegacy(file: File): Promise<string> {
  const JSZip = (await import("https://esm.sh/jszip@3.10.1")).default;
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const xmlFile = zip.file("word/document.xml");
  if (!xmlFile) throw new Error("DOCX non valido: document.xml mancante");
  const xml = await xmlFile.async("string");
  const text = xml
    .replace(/<w:tab[^>]*\/>/g, "\t")
    .replace(/<w:br[^>]*\/>/g, "\n")
    .replace(/<\/w:p>/g, "\n")
    .replace(/<[^>]+>/g, "");
  return text
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

// 🖼️ PPTX — ogni slide è un file separato nello zip (ppt/slides/slideN.xml):
// le si legge in ordine e si uniscono con un marcatore "=== SLIDE N ===".
async function extractPptxText(file: File): Promise<string> {
  const JSZip = (await import("https://esm.sh/jszip@3.10.1")).default;
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const slideFiles = Object.keys(zip.files)
    .filter((p) => /^ppt\/slides\/slide\d+\.xml$/.test(p))
    .sort((a, b) => {
      const na = Number(a.match(/slide(\d+)\.xml$/)?.[1] ?? 0);
      const nb = Number(b.match(/slide(\d+)\.xml$/)?.[1] ?? 0);
      return na - nb;
    });
  if (!slideFiles.length) throw new Error("PPTX senza slide leggibili");
  const slides: string[] = [];
  for (let i = 0; i < slideFiles.length; i++) {
    const xml = await zip.file(slideFiles[i])!.async("string");
    const text = pptxSlideXmlToText(xml);
    if (text) slides.push(`=== SLIDE ${i + 1} ===\n${text}`);
  }
  return slides.join("\n\n").trim();
}

// 📝 ODT — un solo content.xml per tutto il documento.
async function extractOdtText(file: File): Promise<string> {
  const JSZip = (await import("https://esm.sh/jszip@3.10.1")).default;
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const xmlFile = zip.file("content.xml");
  if (!xmlFile) throw new Error("ODT non valido: content.xml mancante");
  return odfContentXmlToText(await xmlFile.async("string"));
}

// 🖼️ ODP — un solo content.xml, diviso in slide con <draw:page>.
async function extractOdpText(file: File): Promise<string> {
  const JSZip = (await import("https://esm.sh/jszip@3.10.1")).default;
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const xmlFile = zip.file("content.xml");
  if (!xmlFile) throw new Error("ODP non valido: content.xml mancante");
  return odpContentXmlToText(await xmlFile.async("string"));
}

// Stessa tecnica del worker extract-pdf: pdfjs-serverless, pagina per pagina.
async function extractPdfText(bytes: Uint8Array): Promise<string> {
  const pdfjsModule = await import("https://esm.sh/pdfjs-serverless@0.5.1?bundle");
  const pdfjs = await pdfjsModule.resolvePDFJS();
  const doc = await pdfjs.getDocument({ data: bytes, useSystemFonts: true }).promise;
  const pages: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    try {
      const page = await doc.getPage(i);
      const textContent = await page.getTextContent();
      // 🗺️ P8: stessi marcatori dell'estrattore principale — senza, gli allegati
      // PDF nascevano senza mappa pagine (niente page_start/page_end, zero figure).
      // deno-lint-ignore no-explicit-any
      pages.push(`=== PAGINA ${i} ===\n${textContent.items.map((it: any) => (it && typeof it.str === "string" ? it.str : "")).join(" ")}`);
    } catch (e) {
      console.error(`pdfjs: pagina ${i} saltata a piè pari:`, e);
    }
  }
  return pages.join("\n").trim();
}

serve(withCors(async (req) => {
  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

  try {
    const formData = await req.formData();

    // Authenticate user via JWT
    let userId: string | null = null;
    const authHeader = req.headers.get("Authorization");
    
    if (authHeader?.startsWith("Bearer ")) {
      const token = authHeader.replace("Bearer ", "");
      if (token !== supabaseAnonKey) {
        try {
          const supabaseWithAuth = createClient(supabaseUrl, supabaseAnonKey, {
            global: { headers: { Authorization: authHeader } },
          });
          const { data, error } = await supabaseWithAuth.auth.getUser();
          if (!error && data?.user) {
            userId = data.user.id;
            console.log(`Authenticated user for upload: ${logRef(data.user.id)}`);
          }
        } catch (authError) {
          console.log("JWT validation failed:", logErrorDiag(authError));
        }
      }
    }

    if (!userId) {
      return errorResponse("Autenticazione richiesta", 401);
    }

    const rl = await checkRateLimit({ bucket: "upload-pdf", identity: userId, windowSeconds: 60, max: 10 });
    if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);

    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Check if this is a multi-image upload
    const uploadType = formData.get("uploadType") as string | null;

    if (uploadType === "images") {
      // Multi-image upload flow
      // 🧹 P17: si leggono tutti i campi image_* (il vecchio loop si fermava a
      // 20 e rendeva il controllo qui sotto irraggiungibile).
      const imageFiles: File[] = [];
      for (const [key, value] of formData.entries()) {
        if (key.startsWith("image_") && value instanceof File) imageFiles.push(value);
      }

      if (imageFiles.length === 0) {
        return errorResponse("Nessuna immagine fornita", 400);
      }

      if (imageFiles.length > MAX_IMAGES) {
        return errorResponse(`Massimo ${MAX_IMAGES} immagini per volta`, 400);
      }

      // Validate each image
      for (const img of imageFiles) {
        if (!ALLOWED_IMAGE_TYPES.includes(img.type)) {
          return errorResponse(`Formato non supportato: ${img.name}. Usa JPG, PNG o WebP.`, 400);
        }
        if (img.size > MAX_FILE_SIZE) {
          return errorResponse(`Immagine troppo grande: ${img.name}. Max 100MB.`, 400);
        }
        // Limite morbido: dopo la compressione lato client una foto non dovrebbe mai superare gli 8 MB.
        // 📱 P19: per HEIC/HEIF (spesso non comprimibili dal browser) il tetto è 14 MB.
        const sizeLimit = isHeicFile(img) ? MAX_HEIC_IMAGE_SIZE : MAX_IMAGE_SIZE;
        if (img.size > sizeLimit) {
          const limitMb = Math.round(sizeLimit / 1024 / 1024);
          return errorResponse(
            `La foto «${img.name}» pesa ${(img.size / 1024 / 1024).toFixed(1)} MB: troppo per l'elaborazione. Riprova a selezionarla dall'app (le foto vengono ottimizzate automaticamente) oppure scattala con una risoluzione più bassa. Limite: ${limitMb} MB per foto.`,
            400,
          );
        }

      }

      const contextName = formData.get("contextName") as string || `📷 ${imageFiles.length} foto`;
      const timestamp = Date.now();
      const uploadedPaths: string[] = [];

      // Upload all images to storage
      for (let i = 0; i < imageFiles.length; i++) {
        const img = imageFiles[i];
        const ext = img.name.split(".").pop() || "jpg";
        const sanitizedName = img.name.replace(/[^a-zA-Z0-9.-]/g, "_");
        const filePath = `${userId}/${timestamp}_photos_${i}_${sanitizedName}`;

        const { error: uploadError } = await supabase
          .storage
          .from("study-pdfs")
          .upload(filePath, img, {
            contentType: img.type,
            upsert: false,
          });

        if (uploadError) {
          console.error("Storage upload error for image", logErrorDiag(uploadError));
          // Cleanup already uploaded
          if (uploadedPaths.length > 0) {
            await supabase.storage.from("study-pdfs").remove(uploadedPaths);
          }
          return errorResponse("Errore durante il caricamento delle immagini");
        }
        uploadedPaths.push(filePath);
      }

      console.log(`Uploaded ${uploadedPaths.length} images to storage`);

      // Create study_contexts record with all image paths
      const { data: context, error: dbError } = await supabase
        .from("study_contexts")
        .insert({
          user_id: userId,
          file_name: contextName,
          file_path: uploadedPaths.join(","),
          content: "",
          processing_status: "pending"
        })
        .select()
        .single();

      if (dbError) {
        console.error("Database error:", dbError);
        await supabase.storage.from("study-pdfs").remove(uploadedPaths);
        return dbError.message?.includes("FREE_COURSE_LIMIT") ? errorResponse("FREE_COURSE_LIMIT: Con il piano Free puoi creare al massimo 10 corsi a settimana. Passa a Pro per corsi illimitati.", 402) : errorResponse("Errore nel salvataggio");
      }

      // Start async processing for images (🩺 P7: con ritento interno)
      const processUrl = `${supabaseUrl}/functions/v1/extract-pdf`;
      void triggerBackgroundProcessing(processUrl, supabaseServiceKey, { action: "process-images", contextId: context.id });

      console.log(`Context created: ${logRef(context.id)}, image processing started`);

      return successResponse({
        success: true,
        contextId: context.id,
        fileName: contextName,
        fileCount: imageFiles.length,
        status: "processing"
      });
    }

    // Original PDF upload flow
    const file = formData.get("file") as File | null;

    if (!file) {
      return errorResponse("File mancante", 400);
    }

    const kind = fileKind(file);
    if (!kind) {
      return errorResponse(`Formato non supportato: ${file.name}. Accetto PDF, DOCX, PPTX, ODT, ODP, TXT e MD.`, 400);
    }

    if (file.size > MAX_FILE_SIZE) {
      return errorResponse(`File troppo grande. Dimensione massima: 100MB`, 400);
    }

    console.log(`Uploading ${kind} (${(file.size / 1024 / 1024).toFixed(2)}MB) for user ${logRef(userId)}`);

    const contextName = ((formData.get("contextName") as string | null) ?? "").trim() || null;
    // L'id di un percorso a cui allegare finisce in .eq("id", …): solo UUID (mai un File o una stringa-operatore).
    const rawAttachId = formData.get("contextId");
    if (rawAttachId !== null && typeof rawAttachId !== "string") return errorResponse("Identificativo non valido.", 400);
    const attachCheck = optionalUuid(rawAttachId);
    if (!attachCheck.ok) return errorResponse("Identificativo non valido.", 400);
    const attachId = attachCheck.value;

    const timestamp = Date.now();
    const sanitizedName = file.name.replace(/[^a-zA-Z0-9.-]/g, "_");
    const filePath = `${userId}/${timestamp}_${sanitizedName}`;
    const contentTypes: Record<FileKind, string> = {
      pdf: "application/pdf",
      docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      odt: "application/vnd.oasis.opendocument.text",
      odp: "application/vnd.oasis.opendocument.presentation",
      text: "text/plain",
    };

    async function extractText(f: File, k: FileKind): Promise<string> {
      if (k === "text") return (await f.text()).trim();
      if (k === "docx") return await extractDocxMarkdown(f);
      if (k === "pptx") return await extractPptxText(f);
      if (k === "odt") return await extractOdtText(f);
      if (k === "odp") return await extractOdpText(f);
      return await extractPdfText(new Uint8Array(await f.arrayBuffer()));
    }

    // ➕ P17 — ALLEGA a un percorso esistente (il tasto "+" del ripostiglio):
    // testo estratto qui e appeso al contenuto, cartellino "materiale nuovo" acceso.
    if (attachId) {
      const { data: ctx, error: ctxErr } = await supabase
        .from("study_contexts")
        .select("id, user_id, file_path, content, processing_status")
        .eq("id", attachId)
        .maybeSingle();
      if (ctxErr || !ctx || ctx.user_id !== userId) return errorResponse("Percorso non trovato", 404);
      if (ctx.processing_status === "pending" || ctx.processing_status === "processing") {
        return errorResponse("Questo percorso si sta ancora preparando: riprova tra poco.", 409);
      }

      let newText: string;
      try {
        newText = await extractText(file, kind);
      } catch (e) {
        console.error("estrazione allegato fallita:", e);
        return errorResponse(`Non riesco a leggere "${file.name}". Prova con un altro file.`, 422);
      }
      if (!newText) return errorResponse(`"${file.name}" sembra vuoto o illeggibile.`, 422);

      const { error: attachUploadError } = await supabase
        .storage.from("study-pdfs")
        .upload(filePath, file, { contentType: contentTypes[kind], upsert: false });
      if (attachUploadError) {
        console.error("errore storage allegato", logErrorDiag(attachUploadError));
        return errorResponse("Errore durante il caricamento del file");
      }

      const oldPaths = ((ctx.file_path as string | null) ?? "").split(",").filter(Boolean);
      const mergedContent = `${(ctx.content as string) ?? ""}\n\n=== FILE: ${file.name} ===\n\n${newText}`.substring(0, 200000);
      const { error: updErr } = await supabase
        .from("study_contexts")
        .update({
          file_path: [...oldPaths, filePath].join(","),
          content: mergedContent,
          new_material_pending: true,
          processing_status: "completed",
        })
        .eq("id", attachId);
      if (updErr) {
        await supabase.storage.from("study-pdfs").remove([filePath]);
        // 🧹 P15: qui si leggeva "dbError" (variabile dichiarata più sotto:
        // ReferenceError mascherato dal generico "Errore durante il caricamento").
        return updErr.message?.includes("FREE_COURSE_LIMIT") ? errorResponse("FREE_COURSE_LIMIT: Con il piano Free puoi creare al massimo 10 corsi a settimana. Passa a Pro per corsi illimitati.", 402) : errorResponse("Errore nel salvataggio");
      }
      console.log(`File allegato al percorso ${logRef(attachId)} (+${newText.length} caratteri)`);
      return successResponse({ success: true, contextId: attachId, attached: true, fileName: file.name });
    }

    // 🆕 P17 — CREATE da documento testuale (DOCX/TXT/MD): il testo è pronto
    // SUBITO, senza passare dal worker. Cartellino spento: è il primo materiale.
    if (kind !== "pdf") {
      let text: string;
      try {
        text = await extractText(file, kind);
      } catch (e) {
        console.error("estrazione documento fallita:", e);
        return errorResponse(`Non riesco a leggere "${file.name}". Prova con un altro file.`, 422);
      }
      if (!text) return errorResponse(`"${file.name}" sembra vuoto o illeggibile.`, 422);

      const { error: textUploadError } = await supabase
        .storage.from("study-pdfs")
        .upload(filePath, file, { contentType: contentTypes[kind], upsert: false });
      if (textUploadError) {
        console.error("errore storage documento", logErrorDiag(textUploadError));
        return errorResponse("Errore durante il caricamento del file");
      }

      const { data: context, error: dbError } = await supabase
        .from("study_contexts")
        .insert({
          user_id: userId,
          file_name: contextName || file.name,
          file_path: filePath,
          content: text.substring(0, 200000),
          processing_status: "completed",
        })
        .select()
        .single();
      if (dbError) {
        await supabase.storage.from("study-pdfs").remove([filePath]);
        return dbError.message?.includes("FREE_COURSE_LIMIT") ? errorResponse("FREE_COURSE_LIMIT: Con il piano Free puoi creare al massimo 10 corsi a settimana. Passa a Pro per corsi illimitati.", 402) : errorResponse("Errore nel salvataggio");
      }
      console.log(`Percorso testuale creato: ${logRef(context.id)} (${text.length} caratteri, tipo ${kind})`);
      return successResponse({
        success: true,
        contextId: context.id,
        fileName: contextName || file.name,
        fileSize: file.size,
        status: "completed",
      });
    }

    const { error: uploadError } = await supabase
      .storage
      .from("study-pdfs")
      .upload(filePath, file, {
        contentType: contentTypes[kind],
        upsert: false,
      });

    if (uploadError) {
      console.error("Storage upload error", logErrorDiag(uploadError));
      return errorResponse("Errore durante il caricamento del file");
    }

    console.log("File uploaded to storage");

    const { data: context, error: dbError } = await supabase
      .from("study_contexts")
      .insert({
        user_id: userId,
        file_name: contextName || file.name,
        file_path: filePath,
        content: "",
        processing_status: "pending"
      })
      .select()
      .single();

    if (dbError) {
      console.error("Database error:", dbError);
      await supabase.storage.from("study-pdfs").remove([filePath]);
      return dbError.message?.includes("FREE_COURSE_LIMIT") ? errorResponse("FREE_COURSE_LIMIT: Con il piano Free puoi creare al massimo 10 corsi a settimana. Passa a Pro per corsi illimitati.", 402) : errorResponse("Errore nel salvataggio");
    }

    const processUrl = `${supabaseUrl}/functions/v1/extract-pdf`;
    // 🩺 P7: con ritento interno — un blip di rete non lascia più il materiale appeso.
    void triggerBackgroundProcessing(processUrl, supabaseServiceKey, { action: "process", contextId: context.id });

    console.log(`Context created: ${logRef(context.id)}, processing started`);

    return successResponse({ 
      success: true, 
      contextId: context.id,
      fileName: file.name,
      fileSize: file.size,
      status: "processing"
    });

  } catch (error) {
    console.error("Error", logErrorDiag(error));
    return errorResponse("Errore durante il caricamento");
  }
}));
