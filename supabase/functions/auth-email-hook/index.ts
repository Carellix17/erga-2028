import * as React from 'npm:react@18.3.1'
import { renderAsync } from 'npm:@react-email/components@0.0.22'
import { Webhook } from 'https://esm.sh/standardwebhooks@1.0.0'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { sendEmail } from '../_shared/resend.ts'
import { SignupEmail } from '../_shared/email-templates/signup.tsx'
import { InviteEmail } from '../_shared/email-templates/invite.tsx'
import { MagicLinkEmail } from '../_shared/email-templates/magic-link.tsx'
import { RecoveryEmail } from '../_shared/email-templates/recovery.tsx'
import { EmailChangeEmail } from '../_shared/email-templates/email-change.tsx'
import { ReauthenticationEmail } from '../_shared/email-templates/reauthentication.tsx'
import { checkRateLimit, rateLimitResponse, hashIp } from '../_shared/rateLimit.ts'
import { timingSafeEqualStrings } from '../_shared/secretCompare.ts'
import { pickOwn } from '../_shared/emailSafe.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
}

// Configuration
const SITE_NAME = "Erga Rebuild Learning Forever"
const ROOT_DOMAIN = "erga-learning.app"
const FROM_DOMAIN = "erga-learning.app"
const SITE_URL = `https://${ROOT_DOMAIN}`
const FROM_ADDRESS = `${SITE_NAME} <noreply@${FROM_DOMAIN}>`

// Template mapping for preview mode
const EMAIL_TEMPLATES: Record<string, React.ComponentType<any>> = {
  signup: SignupEmail,
  invite: InviteEmail,
  magiclink: MagicLinkEmail,
  recovery: RecoveryEmail,
  email_change: EmailChangeEmail,
  reauthentication: ReauthenticationEmail,
}

// Sample data for preview mode ONLY (not used in actual email sending).
const SAMPLE_PROJECT_URL = "https://erga-demo.lovable.app"
const SAMPLE_EMAIL = "user@example.test"
const SAMPLE_DATA: Record<string, object> = {
  signup: {
    siteName: SITE_NAME,
    siteUrl: SAMPLE_PROJECT_URL,
    recipient: SAMPLE_EMAIL,
    confirmationUrl: SAMPLE_PROJECT_URL,
  },
  magiclink: {
    siteName: SITE_NAME,
    confirmationUrl: SAMPLE_PROJECT_URL,
  },
  recovery: {
    siteName: SITE_NAME,
    confirmationUrl: SAMPLE_PROJECT_URL,
  },
  invite: {
    siteName: SITE_NAME,
    siteUrl: SAMPLE_PROJECT_URL,
    confirmationUrl: SAMPLE_PROJECT_URL,
  },
  email_change: {
    siteName: SITE_NAME,
    oldEmail: SAMPLE_EMAIL,
    email: SAMPLE_EMAIL,
    newEmail: SAMPLE_EMAIL,
    confirmationUrl: SAMPLE_PROJECT_URL,
  },
  reauthentication: {
    token: '123456',
  },
}

// Preview endpoint handler - returns rendered HTML without sending email.
// Gated by a shared secret so only trusted callers (e.g. the app's own admin
// tooling) can render templates; this no longer calls out to Lovable.
async function handlePreview(req: Request): Promise<Response> {
  const previewCorsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, content-type',
  }

  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: previewCorsHeaders })
  }

  const apiKey = Deno.env.get('EMAIL_PREVIEW_KEY')
  const authHeader = req.headers.get('Authorization')

  if (!apiKey || !(await timingSafeEqualStrings(`Bearer ${apiKey}`, authHeader))) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { ...previewCorsHeaders, 'Content-Type': 'application/json' },
    })
  }

  let type: string
  try {
    const body = await req.json()
    type = body.type
  } catch (error) {
    return new Response(JSON.stringify({ error: 'Invalid JSON in request body' }), {
      status: 400,
      headers: { ...previewCorsHeaders, 'Content-Type': 'application/json' },
    })
  }

  const EmailTemplate = pickOwn(EMAIL_TEMPLATES, type)

  if (!EmailTemplate) {
    return new Response(JSON.stringify({ error: 'Unknown email type' }), {
      status: 400,
      headers: { ...previewCorsHeaders, 'Content-Type': 'application/json' },
    })
  }

  const sampleData = pickOwn(SAMPLE_DATA as Record<string, object>, type) || {}
  const html = await renderAsync(React.createElement(EmailTemplate, sampleData))

  return new Response(html, {
    status: 200,
    headers: {
      ...previewCorsHeaders,
      'Content-Type': 'text/html; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; img-src https: data:; style-src 'unsafe-inline'; sandbox",
    },
  })
}

interface EmailHookData {
  token: string
  token_hash: string
  redirect_to: string
  email_action_type: string
  site_url: string
  token_new: string
  token_hash_new: string
  old_email?: string
}

interface EmailHookUser {
  id: string
  email: string
}

let serviceClient: ReturnType<typeof createClient> | null = null

function getServiceClient() {
  if (!serviceClient) {
    serviceClient = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    )
  }
  return serviceClient
}

// auth.users.email_change is the pending new address GoTrue itself writes
// when a user requests an email change (it's what powers Supabase's own
// {{ .NewEmail }} template variable) — read via a SECURITY DEFINER RPC
// since the webhook payload's documented User object has no such field.
async function getPendingNewEmail(userId: string): Promise<string | null> {
  const { data, error } = await getServiceClient().rpc('get_pending_email_change', {
    target_user_id: userId,
  })
  if (error) {
    console.error('Failed to look up pending email change', { code: error.code })
    return null
  }
  return (data as string | null) ?? null
}

// Builds the link the user clicks, which hits Supabase Auth's own verify
// endpoint (not the app's site_url — that field in the hook payload is the
// dashboard's configured Site URL, not the API host).
function buildVerifyUrl(tokenHash: string, actionType: string, redirectTo: string): string {
  const supabaseUrl = Deno.env.get('SUPABASE_URL')!
  const url = new URL(`${supabaseUrl}/auth/v1/verify`)
  url.searchParams.set('token', tokenHash)
  url.searchParams.set('type', actionType)
  url.searchParams.set('redirect_to', redirectTo)
  return url.toString()
}

// Sends the right templated email for a Supabase Auth event. Note on
// email_change: if Supabase's "Secure Email Change" setting is ever turned
// on, GoTrue expects a confirmation to go to BOTH the old and the new
// address (two token/hash pairs). This only sends the one confirmation that
// matters for completing the change — to the new address, resolved via
// getPendingNewEmail — not a second notice to the old address. Revisit if
// Secure Email Change gets enabled.
async function sendAuthEmail(to: string, data: EmailHookData, userId: string): Promise<void> {
  switch (data.email_action_type) {
    case 'signup': {
      const confirmationUrl = buildVerifyUrl(data.token_hash, 'signup', data.redirect_to)
      const html = await renderAsync(
        React.createElement(SignupEmail, { siteName: SITE_NAME, siteUrl: SITE_URL, recipient: to, confirmationUrl })
      )
      await sendEmail({ to, from: FROM_ADDRESS, subject: 'Confirm your email', html })
      return
    }
    case 'invite': {
      const confirmationUrl = buildVerifyUrl(data.token_hash, 'invite', data.redirect_to)
      const html = await renderAsync(
        React.createElement(InviteEmail, { siteName: SITE_NAME, siteUrl: SITE_URL, confirmationUrl })
      )
      await sendEmail({ to, from: FROM_ADDRESS, subject: "You've been invited", html })
      return
    }
    case 'magiclink': {
      const confirmationUrl = buildVerifyUrl(data.token_hash, 'magiclink', data.redirect_to)
      const html = await renderAsync(
        React.createElement(MagicLinkEmail, { siteName: SITE_NAME, confirmationUrl })
      )
      await sendEmail({ to, from: FROM_ADDRESS, subject: 'Your login link', html })
      return
    }
    case 'recovery': {
      const confirmationUrl = buildVerifyUrl(data.token_hash, 'recovery', data.redirect_to)
      const html = await renderAsync(
        React.createElement(RecoveryEmail, { siteName: SITE_NAME, confirmationUrl })
      )
      await sendEmail({ to, from: FROM_ADDRESS, subject: 'Reset your password', html })
      return
    }
    case 'email_change': {
      const newEmail = (await getPendingNewEmail(userId)) ?? to
      const confirmationUrl = buildVerifyUrl(data.token_hash, 'email_change', data.redirect_to)
      const html = await renderAsync(
        React.createElement(EmailChangeEmail, {
          siteName: SITE_NAME,
          oldEmail: data.old_email ?? to,
          email: newEmail,
          newEmail,
          confirmationUrl,
        })
      )
      await sendEmail({ to: newEmail, from: FROM_ADDRESS, subject: 'Confirm your new email', html })
      return
    }
    case 'reauthentication': {
      const html = await renderAsync(React.createElement(ReauthenticationEmail, { token: data.token ?? '' }))
      await sendEmail({ to, from: FROM_ADDRESS, subject: 'Your verification code', html })
      return
    }
    default:
      // Notification-only event types (password_changed_notification, etc.) aren't
      // sent as custom emails yet — Supabase doesn't require us to handle every type.
      console.info('Ignoring unsupported email_action_type', { type: data.email_action_type })
      return
  }
}

Deno.serve(async (req) => {
  const url = new URL(req.url)

  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders })
  }

  if (url.pathname.endsWith('/preview')) {
    return handlePreview(req)
  }

  if (req.method !== 'POST') {
    return new Response('not allowed', { status: 405 })
  }

  // Difesa in profondità: la firma del hook (sotto) protegge dall'autenticità
  // della chiamata, questo limite protegge dal volume.
  const rl = await checkRateLimit({ bucket: 'auth-email-hook', identity: await hashIp(req), windowSeconds: 60, max: 120 })
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds)

  const hookSecretRaw = Deno.env.get('SEND_EMAIL_HOOK_SECRET')
  if (!hookSecretRaw) {
    console.error('SEND_EMAIL_HOOK_SECRET is not configured')
    return new Response(JSON.stringify({ error: { http_code: 500, message: 'Server configuration error' } }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  const payload = await req.text()
  const headers = Object.fromEntries(req.headers)
  const wh = new Webhook(hookSecretRaw.replace('v1,whsec_', ''))

  let user: EmailHookUser
  let emailData: EmailHookData
  try {
    const verified = wh.verify(payload, headers) as { user: EmailHookUser; email_data: EmailHookData }
    user = verified.user
    emailData = verified.email_data
  } catch (error) {
    console.error('Send-email hook signature verification failed')
    return new Response(JSON.stringify({ error: { http_code: 401, message: 'Invalid signature' } }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  try {
    await sendAuthEmail(user.email, emailData, user.id)
  } catch (error) {
    console.error('Auth email send failed', { action_type: emailData.email_action_type })
    return new Response(JSON.stringify({ error: { http_code: 500, message: 'Failed to send email' } }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  return new Response(JSON.stringify({}), { status: 200, headers: { 'Content-Type': 'application/json' } })
})
