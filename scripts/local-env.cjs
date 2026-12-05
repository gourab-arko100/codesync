const {readFileSync} = require('node:fs');
const {resolve} = require('node:path');
const {parseEnv} = require('node:util');

const replay = [
  'CODESYNC_REPLAY_ENABLED', 'CODESYNC_REPLAY_CHECKPOINTS',
  'CODESYNC_REPLAY_RETENTION_DAYS', 'CODESYNC_REPLAY_INTERVAL_SECONDS',
];
const shared = ['CODESYNC_STAGING_MODE', 'CODESYNC_STAGING_USER_IDS', 'DATABASE_URL', 'CLERK_SECRET_KEY', 'CODESYNC_CHAT_MESSAGES_PER_MINUTE', ...replay];

const profiles = {
  web: [
    ...shared,
    'NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY', 'NEXT_PUBLIC_WS_URL', 'CODESYNC_SITE_URL', 'CLERK_WEBHOOK_SIGNING_SECRET',
    'BLOB_READ_WRITE_TOKEN', 'CODESYNC_BINARY_MAX_BYTES', 'CODESYNC_PROJECT_STORAGE_BYTES',
    'CODESYNC_CHAT_ATTACHMENT_BYTES', 'CODESYNC_CHAT_STORAGE_BYTES', 'CODESYNC_SNAPSHOT_LIMIT',
    'CODESYNC_SUPER_ADMIN_IDS', 'CODESYNC_VERSION', 'CODESYNC_AI_USAGE_RETENTION_DAYS',
    'AI_ENABLED', 'GEMINI_API_KEY', 'GEMINI_MODEL', 'AI_DAILY_REQUEST_LIMIT', 'AI_MONTHLY_REQUEST_LIMIT',
    'AI_GLOBAL_DAILY_REQUEST_LIMIT', 'AI_MAX_CONTEXT_CHARACTERS', 'AI_MAX_OUTPUT_TOKENS',
    'GITHUB_ENABLED', 'GITHUB_APP_SLUG', 'GITHUB_CLIENT_ID', 'GITHUB_CLIENT_SECRET',
    'GITHUB_CALLBACK_URL', 'GITHUB_TOKEN_ENCRYPTION_KEY', 'GITHUB_WEBHOOK_SECRET',
  ],
  realtime: [...shared, 'PORT', 'ALLOWED_ORIGINS'],
  database: ['DATABASE_URL'],
  maintenance: ['DATABASE_URL', 'BLOB_READ_WRITE_TOKEN', 'CODESYNC_AI_USAGE_RETENTION_DAYS', ...replay],
  blobReconciliation: ['DATABASE_URL', 'BLOB_READ_WRITE_TOKEN', 'BLOB_CLEANUP_CURSOR'],
  unitTests: ['CODESYNC_ACADEMIC_SAMPLE_DIR'],
  browserTests: [
    'PLAYWRIGHT_PORT', 'PLAYWRIGHT_BASE_URL', 'PLAYWRIGHT_CHANNEL', 'OWNER_STORAGE_STATE',
    'EDITOR_STORAGE_STATE', 'ADMIN_STORAGE_STATE', 'FACULTY_STORAGE_STATE', 'GITHUB_E2E_STORAGE_STATE',
    'CODESYNC_LIVE_AI_TEST', 'TEST_PROJECT_ID', 'TEST_CLASSROOM_ID', 'GITHUB_ENABLED',
  ],
  websocketSmoke: [
    'CODESYNC_TEST_WS', 'CODESYNC_TEST_ORIGIN', 'CODESYNC_TEST_CONNECTIONS',
    'CODESYNC_TEST_DOCUMENT', 'CODESYNC_TEST_TOKEN',
  ],
};

exports.loadLocalEnvironment = function loadLocalEnvironment(
  profile,
  source = resolve(__dirname, '../.env.local'),
  environment = process.env,
) {
  let contents;
  try {
    contents = readFileSync(source, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return;
    throw error;
  }

  const local = parseEnv(contents);
  for (const key of profiles[profile]) {
    if (environment[key] === undefined && Object.hasOwn(local, key)) {
      environment[key] = local[key];
    }
  }
};
