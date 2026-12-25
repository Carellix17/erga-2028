import { Webhook } from 'https://esm.sh/standardwebhooks@1.0.0'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { checkRateLimit, rateLimitResponse, hashIp } from '../_shared/rateLimit.ts'

const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
)

type SuppressionReason = 'bounce' | 'complaint'
type SendLogStatus = 'bounced' | 'complained'

const LOG_MESSAGES: Record<SuppressionReason, string> = {
  bounce: 'Permanent bounce — email address is invalid or rejected',
  complaint: 'Spam complaint — recipient marked email as spam',
}

async function record(
  messageId: string | null,
  recipient: string,
  reason: SuppressionReason,
  status: SendLogStatus,
) {
  const email = recipient.toLowerCase()

  const { error: suppressError } = await supabase
    .from('suppressed_emails')
    .upsert({ email, reason, metadata: null }, { onConflict: 'email' })

  if (suppressError) {
    console.error('Failed to upsert suppressed email', { code: suppressError.code })
    throw new Error('Failed to write suppression')
  }

  const { error: logError } = await supabase.from('email_send_log').insert({
    message_id: messageId,
    template_name: 'system',
    recipient_email: email,
    status,
    error_message: LOG_MESSAGES[reason],
    metadata: null,
  })

  if (logError) {
    console.error('Failed to insert email_send_log', { code: logError.code })
    throw new Error('Failed to write send log')
  }
}

interface ResendEvent {
  type: string
  data: {
    email_id?: string
    to?: string[]
    [key: string]: unknown
  }
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response('not allowed', { status: 405 })
  }

  const rl = await checkRateLimit({ bucket: 'handle-email-events', identity: await hashIp(req), windowSeconds: 60, max: 120 })
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds)

  const secretRaw = Deno.env.get('RESEND_WEBHOOK_SECRET')
  if (!secretRaw) {
    console.error('RESEND_WEBHOOK_SECRET is not configured')
    return new Response(JSON.stringify({ error: 'Server configuration error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  const payload = await req.text()
  const headers = Object.fromEntries(req.headers)
  const wh = new Webhook(secretRaw.replace('whsec_', ''))

  let event: ResendEvent
  try {
    event = wh.verify(payload, headers) as ResendEvent
  } catch (error) {
    console.error('Resend webhook signature verification failed')
    return new Response(JSON.stringify({ error: 'Invalid signature' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  try {
    const recipients = Array.isArray(event.data?.to) ? event.data.to : []
    const messageId = typeof event.data?.email_id === 'string' ? event.data.email_id : null

    if (event.type === 'email.bounced') {
      for (const recipient of recipients) await record(messageId, recipient, 'bounce', 'bounced')
    } else if (event.type === 'email.complained') {
      for (const recipient of recipients) await record(messageId, recipient, 'complaint', 'complained')
    }
    // Other event types (delivered, opened, clicked, sent, ...) are received but
    // ignored — we only track bounces/complaints, to keep suppressed_emails current.
  } catch (error) {
    console.error('Failed to process Resend webhook event', { type: event.type })
    return new Response(JSON.stringify({ error: 'Failed to process event' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  return new Response(JSON.stringify({ received: true }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  })
})
