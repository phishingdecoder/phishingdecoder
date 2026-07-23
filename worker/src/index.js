import { analyzeUrl } from './analyzer.js';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Max-Age': '86400',
};

export default {
  async fetch(request, env, ctx) {
    // 1. Handle CORS Preflight Requests
    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: corsHeaders,
      });
    }

    const url = new URL(request.url);

    // 2. Health Check / Info Endpoint
    if (url.pathname === '/' || url.pathname === '/api/health') {
      return new Response(
        JSON.stringify({
          status: 'healthy',
          service: 'Phishing Decoder API',
          version: '1.0.0',
          timestamp: new Date().toISOString(),
        }),
        {
          status: 200,
          headers: {
            ...corsHeaders,
            'Content-Type': 'application/json',
          },
        }
      );
    }

    // 3. Scan Endpoint
    if (url.pathname === '/api/scan' && request.method === 'POST') {
      try {
        const body = await request.json();
        const targetUrl = body.url;
        
        if (!targetUrl) {
          return new Response(
            JSON.stringify({ error: 'URL parameter is required.' }),
            {
              status: 400,
              headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            }
          );
        }

        // Handle user-specified API key overrides from frontend settings (optional)
        const activeEnv = {
          SAFE_BROWSING_API_KEY: body.custom_safebrowsing_api_key || env.SAFE_BROWSING_API_KEY,
          VIRUSTOTAL_API_KEY: body.custom_virustotal_api_key || env.VIRUSTOTAL_API_KEY,
          GEMINI_API_KEY: body.custom_gemini_api_key || env.GEMINI_API_KEY,
        };

        // Run Passive Scan
        const scanResult = await analyzeUrl(targetUrl, activeEnv);

        if (!scanResult.isValid) {
          return new Response(
            JSON.stringify(scanResult),
            {
              status: 400,
              headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            }
          );
        }

        // Return unified response
        return new Response(
          JSON.stringify(scanResult),
          {
            status: 200,
            headers: {
              ...corsHeaders,
              'Content-Type': 'application/json',
            },
          }
        );

      } catch (err) {
        return new Response(
          JSON.stringify({ error: `Internal Server Error: ${err.message}` }),
          {
            status: 500,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          }
        );
      }
    }

    // 4. Return 404 for all other paths
    return new Response(
      JSON.stringify({ error: 'Endpoint not found.' }),
      {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  }
};
