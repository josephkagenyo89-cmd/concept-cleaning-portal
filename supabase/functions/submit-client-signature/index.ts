import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.4';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Cache-Control': 'no-store',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  try {
    const contentLength = Number(req.headers.get('content-length') || '0');
    if (contentLength > 2500000) {
      return new Response(JSON.stringify({ error: 'Request too large' }), {
        status: 413, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const body = await req.json();
    const token = typeof body.token === 'string' ? body.token : '';
    const signature = typeof body.signature === 'string' ? body.signature : '';
    const clientName = typeof body.clientName === 'string' ? body.clientName.trim() : '';

    if (!token || !signature || !clientName) {
      return new Response(JSON.stringify({ error: 'Missing required fields' }), {
        status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    if (token.length < 32 || token.length > 256 || clientName.length > 200 ||
        !signature.startsWith('data:image/') || signature.length > 2000000) {
      return new Response(JSON.stringify({ error: 'Invalid signature details' }), {
        status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    );
    const { error: applyError } = await supabase.rpc('apply_client_signature', {
      p_token: token, p_signature: signature, p_client_name: clientName,
    });

    if (applyError) {
      const message = applyError.message || '';
      const isClientError =
        message.includes('Invalid signature token') ||
        message.includes('Invalid signature format') ||
        message.includes('Invalid client name') ||
        message.includes('Invalid, expired, or already used signature link') ||
        message.includes('already has a client signature');
      return new Response(JSON.stringify({
        error: isClientError ? message : 'Failed to save signature',
      }), {
        status: isClientError ? 409 : 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch {
    return new Response(JSON.stringify({ error: 'Internal server error' }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
