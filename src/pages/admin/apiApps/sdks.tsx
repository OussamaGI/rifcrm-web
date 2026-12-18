import { useState } from 'react';
import { Box, Button, Card, CardContent, CardHeader, Chip, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import ContentCopy from '@mui/icons-material/ContentCopy';
import type { ApiApp } from '../../../api/types';
import { apiBaseUrl, authorizeUrl } from './helpers';
import type { ReactNode } from 'react';

/** The client SDKs (SDK-1, `rifcrm-sdk`). Mirrors the table in ../docs/developer-guide.md §9; update both when a language ships. */
export const SDKS: { language: string; package: string; runtime: string; available: boolean }[] = [
  { language: 'Node.js', package: '@rifcrm/sdk', runtime: 'Node 20+ and browsers, TypeScript', available: true },
  { language: 'Python', package: 'rifcrm', runtime: 'Python 3.10+', available: true },
  { language: 'PHP', package: 'rifcrm/sdk', runtime: 'PHP 8.1+', available: false },
  { language: 'Java', package: 'io.rifcrm:rifcrm-sdk', runtime: 'Java 17+', available: false },
];

/** The API's address as the SDKs take it (they add /api/v1). */
const apiOrigin = (api = apiBaseUrl()) => api.replace(/\/api\/v1\/?$/, '');

const INSTALL = `// Install the package built from the rifcrm-sdk repository (not on npm yet):
//   npm install ./rifcrm-sdk-0.1.1.tgz`;

/** Node.js code for an app: client credentials for server apps, and the sign-in flow when it has redirect URIs. */
export function nodeQuickStart(a: ApiApp, api: string): string {
  const parts: string[] = [INSTALL];
  const imports = ['RifCRM', ...(a.redirectUris.length ? ['authorizeUrl', 'createPkce'] : [])];
  parts.push(`import { ${imports.join(', ')} } from '@rifcrm/sdk';`);
  if (a.type === 'server') {
    parts.push(`// Acting as the app itself: the SDK gets and renews tokens
const crm = new RifCRM({
  baseUrl: '${apiOrigin(api)}',
  clientId: '${a.clientId}',
  clientSecret: process.env.RIFCRM_CLIENT_SECRET, // keep the secret on your server
});

const { data, meta } = await crm.records('leads').list({ filters: { status: 'New' }, limit: 20 });`);
  }
  if (a.redirectUris.length) {
    const redirect = a.redirectUris[0]!;
    const secret = a.type === 'server' ? '\n  clientSecret: process.env.RIFCRM_CLIENT_SECRET,' : '';
    parts.push(`// Acting for a person: send them to the consent page
const pkce = await createPkce(); // keep codeVerifier and state in their session
const url = authorizeUrl({
  authorizationEndpoint: '${authorizeUrl()}',
  clientId: '${a.clientId}',
  redirectUri: '${redirect}',
  state: pkce.state,
  codeChallenge: pkce.codeChallenge,
});

// Back on ${redirect}: check state, then swap the code
const person = await RifCRM.fromAuthorizationCode({
  baseUrl: '${apiOrigin(api)}',
  clientId: '${a.clientId}',${secret}
  redirectUri: '${redirect}',
  code,
  codeVerifier: pkce.codeVerifier,
  onTokens: (tokens) => saveTokens(tokens), // store the new refresh token after every refresh
});
const me = await person.users.me();`);
  }
  return parts.join('\n\n');
}

const PY_INSTALL = `# Install the wheel built from the rifcrm-sdk repository (not on PyPI yet):
#   pip install ./rifcrm-0.1.0-py3-none-any.whl`;

/** Python code for an app: client credentials for server apps, and the sign-in flow when it has redirect URIs. */
export function pythonQuickStart(a: ApiApp, api: string): string {
  const parts: string[] = [PY_INSTALL];
  const imports = ['RifCRM', ...(a.redirectUris.length ? ['authorize_url', 'create_pkce'] : [])];
  parts.push(`import os\nfrom rifcrm import ${imports.join(', ')}`);
  if (a.type === 'server') {
    parts.push(`# Acting as the app itself: the SDK gets and renews tokens
crm = RifCRM(
    "${apiOrigin(api)}",
    client_id="${a.clientId}",
    client_secret=os.environ["RIFCRM_CLIENT_SECRET"],  # keep the secret on your server
)

page = crm.records("leads").list(filters={"status": "New"}, limit=20)
print(page.meta.total, [lead.title for lead in page.data])`);
  }
  if (a.redirectUris.length) {
    const redirect = a.redirectUris[0]!;
    const secret = a.type === 'server' ? '\n    client_secret=os.environ["RIFCRM_CLIENT_SECRET"],' : '';
    parts.push(`# Acting for a person: send them to the consent page
pkce = create_pkce()  # keep code_verifier and state in their session
url = authorize_url(
    authorization_endpoint="${authorizeUrl()}",
    client_id="${a.clientId}",
    redirect_uri="${redirect}",
    state=pkce.state,
    code_challenge=pkce.code_challenge,
)

# Back on ${redirect}: check state, then swap the code
person = RifCRM.from_authorization_code(
    "${apiOrigin(api)}",
    client_id="${a.clientId}",${secret}
    redirect_uri="${redirect}",
    code=code,
    code_verifier=pkce.code_verifier,
    on_tokens=save_tokens,  # store the new refresh token after every refresh
)
me = person.users.me()`);
  }
  return parts.join('\n\n');
}

/** A code block with a copy button above it, beside an optional toolbar. */
export function CodeSnippet({ code, label, toolbar }: { code: string; label: string; toolbar?: ReactNode }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard?.writeText(code).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, mb: 1 }}>
        <Box>{toolbar}</Box>
        <Button size="small" startIcon={<ContentCopy fontSize="small" />} onClick={copy}>{copied ? 'Copied' : 'Copy'}</Button>
      </Box>
      <Box component="pre" aria-label={label} sx={{ m: 0, p: 2, bgcolor: 'action.hover', borderRadius: 1, overflowX: 'auto', fontSize: 13 }}>{code}</Box>
    </Box>
  );
}

const PYTHON_EXAMPLE = (api: string) => `import os
from rifcrm import RifCRM, ValidationError

crm = RifCRM("${apiOrigin(api)}", client_id="rfc_…", client_secret=os.environ["RIFCRM_CLIENT_SECRET"])

# Filters, paging and every page
page = crm.records("leads").list(filters={"status": "New", "annualRevenue": {"gte": 10000}}, sort="-createdAt")
for lead in crm.records("leads").all(filters={"status": "New"}):
    print(lead.title)

# Retries never create twice; errors say what went wrong
try:
    crm.records("leads").create({"lastName": "Lovelace", "email": "ada@example.com"})
except ValidationError as err:
    print(err.details)`;

const NODE_EXAMPLE = (api: string) => `import { RifCRM, ValidationError } from '@rifcrm/sdk';

const crm = new RifCRM({ baseUrl: '${apiOrigin(api)}', clientId: 'rfc_…', clientSecret: process.env.RIFCRM_CLIENT_SECRET });

// Filters, paging and every page
const page = await crm.records('leads').list({ filters: { status: 'New', annualRevenue: { gte: 10000 } }, sort: '-createdAt' });
for await (const lead of crm.records('leads').all({ filters: { status: 'New' } })) console.log(lead.title);

// Retries never create twice; errors say what went wrong
try {
  await crm.records('leads').create({ lastName: 'Lovelace', email: 'ada@example.com' });
} catch (err) {
  if (err instanceof ValidationError) console.log(err.details);
}`;

/** The SDKs section of the API reference page. */
export function SdkSection({ api }: { api: string }) {
  const [language, setLanguage] = useState<'node' | 'python'>('node');
  return (
    <Card variant="outlined" component="section" aria-labelledby="sdk-title">
      <CardHeader title="Client SDKs" slotProps={{ title: { variant: 'h6', component: 'h2', id: 'sdk-title' } }} sx={{ '& .MuiCardHeader-subheader': { typography: 'body2' } }}
        subheader="Libraries that handle tokens and their renewal, paging, retries with idempotency keys, typed errors and webhook signatures for you." />
      <CardContent sx={{ pt: 0 }}>
        <TableContainer sx={{ mb: 2 }}>
          <Table size="small" aria-label="Client SDKs">
            <TableHead>
              <TableRow>
                <TableCell>Language</TableCell>
                <TableCell>Package</TableCell>
                <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>Runs on</TableCell>
                <TableCell>Status</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {SDKS.map((s) => (
                <TableRow key={s.language}>
                  <TableCell>{s.language}</TableCell>
                  <TableCell sx={{ fontFamily: 'monospace', fontSize: 13, overflowWrap: 'anywhere' }}>{s.package}</TableCell>
                  <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>{s.runtime}</TableCell>
                  <TableCell><Chip size="small" variant="outlined" color={s.available ? 'success' : 'default'} label={s.available ? 'Available' : 'Coming'} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
        <Typography variant="body2" sx={{ mb: 1.5 }}>
          The SDKs are not on package registries yet: install the package built from the <code>rifcrm-sdk</code> repository (each package's README says how).
          Each app's <strong>Quick start</strong> shows the code with its client ID filled in, and the developer guide (section 9) covers sign-in, errors and webhooks.
        </Typography>
        <CodeSnippet
          label={language === 'node' ? 'Node.js example' : 'Python example'}
          code={language === 'node' ? NODE_EXAMPLE(api) : PYTHON_EXAMPLE(api)}
          toolbar={
            <ToggleButtonGroup exclusive size="small" value={language} onChange={(_, v: 'node' | 'python' | null) => v && setLanguage(v)} aria-label="Example language">
              <ToggleButton value="node">Node.js</ToggleButton>
              <ToggleButton value="python">Python</ToggleButton>
            </ToggleButtonGroup>
          }
        />
      </CardContent>
    </Card>
  );
}
