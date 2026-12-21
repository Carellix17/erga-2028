import { Resend } from 'npm:resend@4.0.0'

let client: Resend | null = null

function getClient(): Resend {
  if (!client) {
    const apiKey = Deno.env.get('RESEND_API_KEY')
    if (!apiKey) throw new Error('RESEND_API_KEY is not configured')
    client = new Resend(apiKey)
  }
  return client
}

export interface SendEmailParams {
  to: string
  from: string
  subject: string
  html?: string
  text?: string
  replyTo?: string
  /** Dedupes retries of the same logical send within Resend's idempotency window. */
  idempotencyKey?: string
}

export async function sendEmail(params: SendEmailParams): Promise<{ id: string }> {
  const { data, error } = await getClient().emails.send(
    {
      from: params.from,
      to: [params.to],
      subject: params.subject,
      html: params.html,
      text: params.text,
      reply_to: params.replyTo,
    },
    params.idempotencyKey ? { idempotencyKey: params.idempotencyKey } : undefined,
  )

  if (error) {
    throw new Error(`Resend error${error.name ? ` (${error.name})` : ''}: ${error.message ?? 'send failed'}`)
  }
  if (!data?.id) {
    throw new Error('Resend returned no message id')
  }
  return { id: data.id }
}
