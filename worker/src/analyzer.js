/**
 * Passive URL Analyzer Engine
 * Performs passive security analysis on URLs without exploiting or attacking.
 */

// Helper: Compute Levenshtein distance between two strings
function getLevenshteinDistance(s1, s2) {
  const len1 = s1.length;
  const len2 = s2.length;
  const matrix = Array.from({ length: len1 + 1 }, () => Array(len2 + 1).fill(0));

  for (let i = 0; i <= len1; i++) matrix[i][0] = i;
  for (let j = 0; j <= len2; j++) matrix[0][j] = j;

  for (let i = 1; i <= len1; i++) {
    for (let j = 1; j <= len2; j++) {
      const cost = s1[i - 1] === s2[j - 1] ? 0 : 1;
      matrix[i][j] = Math.min(
        matrix[i - 1][j] + 1,      // deletion
        matrix[i][j - 1] + 1,      // insertion
        matrix[i - 1][j - 1] + cost // substitution
      );
    }
  }
  return matrix[len1][len2];
}

// List of popular domains to check for typosquatting
const TOP_BRANDS = [
  'google', 'paypal', 'microsoft', 'amazon', 'netflix', 'apple', 'facebook',
  'github', 'chase', 'wellsfargo', 'bankofamerica', 'instagram', 'twitter',
  'linkedin', 'yahoo', 'adobe', 'dropbox', 'steam', 'roblox', 'epicgames',
  'binance', 'coinbase', 'metamask', 'discord', 'telegram', 'whatsapp', 'zoom'
];

// List of common URL shorteners
const SHORTENER_DOMAINS = new Set([
  'bit.ly', 'tinyurl.com', 't.co', 'goo.gl', 'rebrand.ly', 'is.gd', 'buff.ly',
  'adf.ly', 'ow.ly', 'mcaf.ee', 'su.pr', 'tiny.cc', 'lnk.to', 'shorte.st',
  'cutt.ly', 't.me', 'qr.ae', 'tiny.one', 'v.gd', 'tr.im', 'linktr.ee', 'clck.ru'
]);

// Suspicious phishing keywords
const SUSPICIOUS_KEYWORDS = [
  'login', 'signin', 'secure', 'account', 'update', 'verify', 'verification',
  'banking', 'support', 'billing', 'webscr', 'recovery', 'wallet', 'portal',
  'credential', 'passcode', 'security', 'resolve', 'dispute', 'refund'
];

export async function analyzeUrl(urlString, env = {}) {
  const findings = [];
  const details = {};
  let score = 100;

  // 1. URL Validation
  let urlObj;
  try {
    // Basic clean up: add protocol if missing
    if (!/^https?:\/\//i.test(urlString)) {
      urlString = 'https://' + urlString;
    }
    urlObj = new URL(urlString);
  } catch (err) {
    return {
      isValid: false,
      error: 'Invalid URL structure',
      score: 0,
      status: 'Phishing',
      findings: [{ type: 'validation', severity: 'high', message: 'The URL has an invalid format.' }],
      details: { url: urlString }
    };
  }

  const hostname = urlObj.hostname.toLowerCase();
  const path = urlObj.pathname.toLowerCase();
  details.url = urlObj.href;
  details.hostname = hostname;
  details.protocol = urlObj.protocol;

  // 2. HTTPS Check
  const isHttps = urlObj.protocol === 'https:';
  details.isHttps = isHttps;
  if (!isHttps) {
    score -= 20;
    findings.push({
      type: 'https',
      severity: 'medium',
      message: 'Connection is not encrypted. HTTP protocol is active.'
    });
  }

  // 3. SSL Certificate Validation (Passive check via head request fetch)
  details.sslValid = null;
  if (isHttps) {
    try {
      const sslRes = await fetch(urlObj.href, {
        method: 'HEAD',
        redirect: 'manual',
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) PhishingDecoder/1.0' }
      });
      details.sslValid = true; // Connection succeeded without certificate errors
    } catch (err) {
      // Fetch in worker throws for certificate errors or network failures
      details.sslValid = false;
      score -= 25;
      findings.push({
        type: 'ssl',
        severity: 'high',
        message: 'SSL/TLS handshake failed. The domain may have an expired, invalid, or self-signed certificate.'
      });
    }
  }

  // 4. IP-based URL Detection
  const ipPattern = /^(?:[0-9]{1,3}\.){3}[0-9]{1,3}$/;
  const isIpBased = ipPattern.test(hostname) || hostname.startsWith('[') && hostname.endsWith(']'); // ipv6 support
  details.isIpBased = isIpBased;
  if (isIpBased) {
    score -= 25;
    findings.push({
      type: 'ip_address',
      severity: 'high',
      message: 'The URL uses a raw IP address instead of a domain name, which is typical for phishing sites.'
    });
  }

  // 5. URL Shorteners
  const isShortener = SHORTENER_DOMAINS.has(hostname);
  details.isShortener = isShortener;
  if (isShortener) {
    score -= 15;
    findings.push({
      type: 'shortener',
      severity: 'low',
      message: 'URL shortener detected. Shortened links are frequently used to hide the final target.'
    });
  }

  // 6. Suspicious Keywords
  const matchedKeywords = [];
  for (const kw of SUSPICIOUS_KEYWORDS) {
    // Check hostname parts or path
    if (hostname.includes(kw) || path.includes(kw)) {
      matchedKeywords.push(kw);
    }
  }
  details.matchedKeywords = matchedKeywords;
  if (matchedKeywords.length > 0) {
    const penalty = Math.min(25, matchedKeywords.length * 10);
    score -= penalty;
    findings.push({
      type: 'keywords',
      severity: 'medium',
      message: `Suspicious keyword(s) detected: ${matchedKeywords.join(', ')}. Phishing links often mimic brand keywords.`
    });
  }

  // 7. Typosquatting Detection
  let typosquattingBrand = null;
  if (!isIpBased) {
    // Extract second-level domain (e.g. "google" from "google.com" or "sub.paypal.co.uk")
    const parts = hostname.split('.');
    let sld = parts[parts.length - 2];
    if (parts.length >= 3 && (parts[parts.length - 1].length <= 3 && parts[parts.length - 2].length <= 3)) {
      // Handle co.uk, com.br, etc.
      sld = parts[parts.length - 3];
    }

    if (sld) {
      for (const brand of TOP_BRANDS) {
        if (sld !== brand) {
          const dist = getLevenshteinDistance(sld, brand);
          // If distance is very small (1 or 2 changes) and the brand is not a exact match
          if (dist > 0 && dist <= 2 && sld.length >= brand.length - 1) {
            typosquattingBrand = brand;
            break;
          }
        }
      }
    }
  }
  details.typosquattingBrand = typosquattingBrand;
  if (typosquattingBrand) {
    score -= 30;
    findings.push({
      type: 'typosquatting',
      severity: 'high',
      message: `Potential typosquatting detected. The domain looks suspicious and mimics the trusted brand: "${typosquattingBrand}".`
    });
  }

  // 8. IDN Homograph (Unicode / Punycode) Detection
  const isPunycode = hostname.startsWith('xn--');
  // Check for non-ASCII characters in raw string
  const hasNonAscii = /[^\x00-\x7F]/.test(hostname);
  // Detect mixed Cyrillic/Latin script
  const hasCyrillic = /[\u0400-\u04FF]/.test(hostname);
  const hasLatin = /[a-z]/.test(hostname);
  const isMixedScript = hasCyrillic && hasLatin;

  details.isPunycode = isPunycode;
  details.hasNonAscii = hasNonAscii;
  details.isMixedScript = isMixedScript;

  if (isPunycode || hasNonAscii || isMixedScript) {
    score -= 35;
    let message = 'Internationalized Domain Name (IDN) detected. ';
    if (isMixedScript) {
      message += 'Mixed Cyrillic and Latin characters detected. This is a strong indicator of a homograph spoofing attack.';
    } else {
      message += 'Punycode or non-ASCII characters found, which can be used to forge trusted domains.';
    }
    findings.push({
      type: 'homograph',
      severity: 'high',
      message
    });
  }

  // 9. DNS Lookup (via Cloudflare DNS-over-HTTPS JSON API)
  details.dnsRecords = null;
  details.mxRecords = null;
  if (!isIpBased) {
    try {
      const dnsA = await fetch(`https://cloudflare-dns.com/dns-query?name=${hostname}&type=A`, {
        headers: { 'Accept': 'application/dns-json' }
      }).then(r => r.json());

      const dnsMX = await fetch(`https://cloudflare-dns.com/dns-query?name=${hostname}&type=MX`, {
        headers: { 'Accept': 'application/dns-json' }
      }).then(r => r.json());

      details.dnsRecords = dnsA.Answer || [];
      details.mxRecords = dnsMX.Answer || [];

      if (dnsA.Status === 3 || (!dnsA.Answer && dnsA.Status !== 0)) {
        // NXDOMAIN
        score -= 40;
        findings.push({
          type: 'dns',
          severity: 'high',
          message: 'NXDOMAIN returned. The domain has no DNS A record and does not resolve.'
        });
      } else if (!dnsMX.Answer) {
        // Legitimate sites typically have MX records, phishing often lacks them
        score -= 5;
        findings.push({
          type: 'dns_mx',
          severity: 'low',
          message: 'No mail servers (MX records) found for this domain.'
        });
      }
    } catch (err) {
      // DNS lookup failed passively
      findings.push({
        type: 'dns_error',
        severity: 'low',
        message: 'Could not fetch DNS records.'
      });
    }
  }

  // 10. WHOIS / RDAP check (Domain Age)
  details.domainAgeDays = null;
  details.creationDate = null;
  if (!isIpBased) {
    try {
      const parts = hostname.split('.');
      // Extract apex domain (e.g. google.com from sub.google.com)
      let apexDomain = parts.slice(-2).join('.');
      if (parts.length >= 3 && (parts[parts.length - 1].length <= 3 && parts[parts.length - 2].length <= 3)) {
        apexDomain = parts.slice(-3).join('.');
      }

      const rdapRes = await fetch(`https://rdap.org/domain/${apexDomain}`, {
        headers: { 'Accept': 'application/json', 'User-Agent': 'PhishingDecoder/1.0' }
      });

      if (rdapRes.status === 200) {
        const rdapData = await rdapRes.json();
        // Find registration date
        const regEvent = rdapData.events?.find(e => e.eventAction === 'registration' || e.eventAction === 'creation');
        if (regEvent) {
          const creationDate = new Date(regEvent.eventDate);
          details.creationDate = creationDate.toISOString();
          const ageDiffMs = Date.now() - creationDate.getTime();
          const ageDays = Math.floor(ageDiffMs / (1000 * 60 * 60 * 24));
          details.domainAgeDays = ageDays;

          if (ageDays < 30) {
            score -= 30;
            findings.push({
              type: 'domain_age',
              severity: 'high',
              message: `Domain is extremely young (${ageDays} days old). Newly registered domains are highly correlated with phishing.`
            });
          } else if (ageDays < 180) {
            score -= 15;
            findings.push({
              type: 'domain_age',
              severity: 'medium',
              message: `Domain is relatively new (${ageDays} days old).`
            });
          }
        }
      } else if (rdapRes.status === 404) {
        // RDAP returns 404 if unregistered or not found
        score -= 20;
        findings.push({
          type: 'whois',
          severity: 'medium',
          message: 'Domain registration records not found in public RDAP.'
        });
      }
    } catch (err) {
      // RDAP fail
    }
  }

  // 11. Redirect Detection (passive fetch following manual redirects)
  const redirectChain = [];
  let currentUrl = urlObj.href;
  let hops = 0;
  const maxHops = 5;
  let isRedirectLoop = false;

  while (hops < maxHops) {
    try {
      const redirectRes = await fetch(currentUrl, {
        method: 'HEAD',
        redirect: 'manual',
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
        }
      });

      if (redirectRes.status >= 300 && redirectRes.status < 400) {
        const nextLoc = redirectRes.headers.get('location');
        if (nextLoc) {
          const nextUrlResolved = new URL(nextLoc, currentUrl).href;
          redirectChain.push({
            from: currentUrl,
            to: nextUrlResolved,
            status: redirectRes.status
          });

          if (nextUrlResolved === currentUrl || redirectChain.some(c => c.from === nextUrlResolved)) {
            isRedirectLoop = true;
            break;
          }

          currentUrl = nextUrlResolved;
          hops++;
        } else {
          break;
        }
      } else {
        break;
      }
    } catch (err) {
      break;
    }
  }

  details.redirectChain = redirectChain;
  details.hopsCount = hops;

  if (hops > 0) {
    let penalty = hops * 5;
    if (isRedirectLoop) {
      penalty += 15;
      score -= penalty;
      findings.push({
        type: 'redirect_loop',
        severity: 'high',
        message: 'Redirect loop detected. Phishing pages sometimes use loops to evade scanners.'
      });
    } else {
      score -= penalty;
      findings.push({
        type: 'redirects',
        severity: 'medium',
        message: `URL redirects ${hops} time(s). Redirect chain: ${redirectChain.map(c => c.to).join(' -> ')}.`
      });
    }
  }

  // 12. Google Safe Browsing Check (Optional, API Key dependent)
  details.googleSafeBrowsingHit = null;
  const safeBrowsingKey = env.SAFE_BROWSING_API_KEY;
  if (safeBrowsingKey) {
    try {
      const gsbRes = await fetch(`https://safebrowsing.googleapis.com/v4/threatMatches:find?key=${safeBrowsingKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client: { clientId: 'phishing-decoder', clientVersion: '1.0.0' },
          threatInfo: {
            threatTypes: ['MALWARE', 'SOCIAL_ENGINEERING', 'UNWANTED_SOFTWARE', 'POTENTIALLY_HARMFUL_APPLICATION'],
            platformTypes: ['ANY_PLATFORM'],
            threatEntryTypes: ['URL'],
            threatEntries: [{ url: urlObj.href }]
          }
        })
      });

      if (gsbRes.status === 200) {
        const gsbData = await gsbRes.json();
        if (gsbData.matches && gsbData.matches.length > 0) {
          details.googleSafeBrowsingHit = gsbData.matches;
          score -= 80;
          findings.push({
            type: 'google_safe_browsing',
            severity: 'critical',
            message: `URL is blacklisted in Google Safe Browsing under category: ${gsbData.matches[0].threatType}.`
          });
        } else {
          details.googleSafeBrowsingHit = false;
        }
      }
    } catch (err) {
      // Safe Browsing check fail
    }
  }

  // 13. VirusTotal Check (Optional, API Key dependent)
  details.virusTotalStats = null;
  const vtKey = env.VIRUSTOTAL_API_KEY;
  if (vtKey) {
    try {
      // Base64 encode the URL for VirusTotal v3 API (URL-safe, no padding)
      const encoder = new TextEncoder();
      const rawBytes = encoder.encode(urlObj.href);
      const binaryString = String.fromCharCode(...rawBytes);
      const base64Url = btoa(binaryString)
        .replace(/=/g, '')
        .replace(/\+/g, '-')
        .replace(/\//g, '_');

      const vtRes = await fetch(`https://www.virustotal.com/api/v3/urls/${base64Url}`, {
        headers: { 'x-apikey': vtKey }
      });

      if (vtRes.status === 200) {
        const vtData = await vtRes.json();
        const stats = vtData.data?.attributes?.last_analysis_stats;
        details.virusTotalStats = stats;

        if (stats) {
          const maliciousCount = stats.malicious || 0;
          const suspiciousCount = stats.suspicious || 0;
          if (maliciousCount > 0) {
            const penalty = Math.min(80, maliciousCount * 15);
            score -= penalty;
            findings.push({
              type: 'virustotal',
              severity: 'critical',
              message: `VirusTotal scanners flagged this URL: ${maliciousCount} malicious, ${suspiciousCount} suspicious reviews.`
            });
          }
        }
      }
    } catch (err) {
      // VirusTotal check fail
    }
  }

  // Ensure score stays bounded [0, 100]
  score = Math.max(0, Math.min(100, score));

  // Determine final status
  let status = 'Safe';
  if (score < 50) {
    status = 'Phishing';
  } else if (score < 80) {
    status = 'Suspicious';
  }

  // Add default findings if the site is perfectly safe and has no findings
  if (findings.length === 0 && score === 100) {
    findings.push({
      type: 'clean_scan',
      severity: 'low',
      message: 'All passive analysis checks passed successfully. No anomalies detected.'
    });
  }

  // Generate security recommendations
  const recommendations = [];
  if (!isHttps) {
    recommendations.push('Do NOT submit credentials or personal information; communication is unencrypted.');
  }
  if (details.sslValid === false) {
    recommendations.push('Check the browser lock icon and SSL certificate. The website certificate is invalid or self-signed.');
  }
  if (isIpBased) {
    recommendations.push('Avoid using raw IP-based URLs. Legitimate companies always register named domains.');
  }
  if (isShortener) {
    recommendations.push('Investigate the destination page. Use a link expander tool to inspect shortened links before clicking.');
  }
  if (typosquattingBrand) {
    recommendations.push(`Verify the domain carefully. It seems to typo-squat or mimic "${typosquattingBrand}". Go to the official site directly.`);
  }
  if (isPunycode || hasNonAscii) {
    recommendations.push('Be cautious of homograph script character spoofing. Re-type the domain in your browser.');
  }
  if (details.domainAgeDays !== null && details.domainAgeDays < 90) {
    recommendations.push('Exercise caution. This domain was registered recently. Threat actors frequently create quick burn-and-dump domains.');
  }
  if (hops > 2) {
    recommendations.push('Review the final redirect location. Malicious paths often redirect users through multiple nodes to obscure the source.');
  }
  if (details.googleSafeBrowsingHit || (details.virusTotalStats && details.virusTotalStats.malicious > 0)) {
    recommendations.push('Leave the website immediately. It has been reported as a security risk by global intelligence systems.');
  }

  if (recommendations.length === 0) {
    recommendations.push('Maintain standard security vigilance. Check for visual anomalies on the page before entering data.');
  }

  return {
    isValid: true,
    url: urlObj.href,
    hostname,
    score,
    status,
    findings,
    recommendations,
    details
  };
}
