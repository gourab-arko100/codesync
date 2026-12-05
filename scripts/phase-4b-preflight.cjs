const {loadLocalEnvironment} = require('./local-env.cjs');

for (const profile of ['web', 'realtime', 'browserTests']) loadLocalEnvironment(profile);

const groups = {
  clerk: ['NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY', 'CLERK_SECRET_KEY'],
  clerkWebhook: ['CLERK_WEBHOOK_SIGNING_SECRET'],
  neon: ['DATABASE_URL'],
  blob: ['BLOB_READ_WRITE_TOKEN'],
  gemini: ['AI_ENABLED', 'GEMINI_API_KEY', 'GEMINI_MODEL'],
  github: [
    'GITHUB_ENABLED', 'GITHUB_APP_SLUG', 'GITHUB_CLIENT_ID',
    'GITHUB_CLIENT_SECRET', 'GITHUB_CALLBACK_URL', 'GITHUB_TOKEN_ENCRYPTION_KEY',
  ],
  githubWebhook: ['GITHUB_WEBHOOK_SECRET'],
  administrator: ['CODESYNC_SUPER_ADMIN_IDS'],
  collaborationBrowser: ['OWNER_STORAGE_STATE', 'EDITOR_STORAGE_STATE'],
  facultyBrowser: ['FACULTY_STORAGE_STATE', 'TEST_CLASSROOM_ID'],
  adminBrowser: ['ADMIN_STORAGE_STATE'],
};
const enabledFlags = new Set(['AI_ENABLED', 'GITHUB_ENABLED']);
const missing = Object.fromEntries(Object.entries(groups).map(([group, names]) => [
  group, names.filter(name => enabledFlags.has(name) ? process.env[name] !== 'true' : !process.env[name]?.trim()),
]));
console.log(JSON.stringify({check: 'configuration-presence-only', missing}, null, 2));
