import * as React from 'npm:react@18.3.1'
import { renderAsync } from 'npm:@react-email/components@0.0.22'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { sendEmail } from '../resend.ts'
import { TEMPLATES } from './registry.ts'
import { pickOwn, sanitizeTemplateData } from '../emailSafe.ts'

// Server-only: reads RESEND_API_KEY. Import from edge functions only — never
// expose sending to the browser.

// Configuration baked in at scaffold time
const SITE_NAME = "Erga Rebuild Learning Forever"
// FROM_DOMAIN must be verified as a sending domain in the Resend dashboard.
const FROM_DOMAIN = "erga-learning.app"
const FROM_ADDRESS = `${SITE_NAME} <noreply@${FROM_DOMAIN}>`

export type SendTemplateEmailResult =
  | { sent: true }
  | { sent: false; reason: 'recipient_suppressed' }

export interface SendTemplateEmailOptions {
  templateData?: Record<string, any>
  /** Dedupes retries of the same logical send; defaults to a random UUID (no dedupe). */
  idempotencyKey?: string
  replyTo?: string
}

function serviceClient() {
  const url = Deno.env.get('SUPABASE_URL')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !serviceRoleKey) throw new Error('service configuration unavailable')
  return createClient(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
}

/**
 * Renders a registered template and sends it through Resend. A recipient on
 * our own `suppressed_emails` table (populated from Resend bounce/complaint
 * webhooks by handle-email-events) is skipped as an expected outcome
 * ({ sent: false }); any other failure throws.
 */
export async function sendTemplateEmail(
  templateName: string,
  to: string,
  options: SendTemplateEmailOptions = {}
): Promise<SendTemplateEmailResult> {
  const template = pickOwn(TEMPLATES, templateName)
  if (!template) {
    throw new Error(
      `Template '${templateName}' not found. Available: ${Object.keys(TEMPLATES).join(', ')}`
    )
  }

  // Template-level `to` takes precedence — notification templates always
  // send to their fixed address.
  const recipient = template.to || to
  if (!recipient) {
    throw new Error('Recipient is required (the template defines no fixed recipient)')
  }

  const { data: suppressed, error: suppressionLookupError } = await serviceClient()
    .from('suppressed_emails')
    .select('email')
    .eq('email', recipient.toLowerCase())
    .maybeSingle()
  if (suppressionLookupError) {
    console.error('Failed to check suppression list', { code: suppressionLookupError.code })
  } else if (suppressed) {
    return { sent: false, reason: 'recipient_suppressed' }
  }

  // I dati sono solo valori primitivi: mai oggetti/array che diventino props del template.
  const templateData = sanitizeTemplateData(options.templateData)
  const element = React.createElement(template.component, templateData)
  const html = await renderAsync(element)
  const text = await renderAsync(element, { plainText: true })
  const subject =
    typeof template.subject === 'function'
      ? template.subject(templateData)
      : template.subject

  await sendEmail({
    to: recipient,
    from: FROM_ADDRESS,
    subject,
    html,
    text,
    replyTo: options.replyTo,
    idempotencyKey: options.idempotencyKey,
  })

  return { sent: true }
}
