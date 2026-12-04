function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value || value.trim() === '') {
    throw new Error(name + ' is not set. Add it to backend/.env');
  }
  return value;
}

const nodeEnv = process.env.NODE_ENV ?? 'development';
const jwtSecret = requireEnv('JWT_SECRET');
if (nodeEnv === 'production' && jwtSecret.length < 16) {
  throw new Error('JWT_SECRET must be at least 16 characters in production');
}

const rawCorsOrigins = process.env.CORS_ORIGINS?.trim();
const corsOrigins = rawCorsOrigins
  ? rawCorsOrigins.split(',').map((s) => s.trim()).filter(Boolean)
  : undefined;

type AiProvider = 'gemini' | 'openai' | 'none';

function resolveAiConfig(): {
  provider: AiProvider;
  apiKey: string;
  model: string;
  baseUrl: string;
} {
  const explicit = process.env.AI_PROVIDER?.trim().toLowerCase();
  const geminiKey = process.env.GEMINI_API_KEY?.trim() || '';
  const groqKey = process.env.GROQ_API_KEY?.trim() || '';
  const openAiKey = process.env.OPENAI_API_KEY?.trim() || '';
  const genericKey = process.env.AI_API_KEY?.trim() || '';

  if (explicit === 'none') {
    return { provider: 'none', apiKey: '', model: '', baseUrl: '' };
  }
  if (explicit === 'gemini' || (!explicit && geminiKey)) {
    const apiKey = genericKey || geminiKey;
    return {
      provider: apiKey ? 'gemini' : 'none',
      apiKey,
      model: process.env.AI_MODEL?.trim() || 'gemini-3.5-flash-lite',
      baseUrl: process.env.AI_BASE_URL?.trim() || 'https://generativelanguage.googleapis.com/v1beta'
    };
  }
  if (explicit === 'openai' || explicit === 'groq' || (!explicit && (openAiKey || groqKey || genericKey))) {
    const isGroq = explicit === 'groq' || (!openAiKey && Boolean(groqKey));
    const apiKey = genericKey || (isGroq ? groqKey : openAiKey);
    return {
      provider: apiKey ? 'openai' : 'none',
      apiKey,
      model:
        process.env.AI_MODEL?.trim() ||
        (isGroq ? 'meta-llama/llama-4-scout-17b-16e-instruct' : 'gpt-4o-mini'),
      baseUrl:
        process.env.AI_BASE_URL?.trim() ||
        (isGroq ? 'https://api.groq.com/openai/v1' : 'https://api.openai.com/v1')
    };
  }
  return { provider: 'none', apiKey: '', model: '', baseUrl: '' };
}

export const config = {
  databaseUrl: requireEnv('DATABASE_URL'),
  jwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '7d',
  port: Number(process.env.PORT ?? 4000),
  nodeEnv,
  corsOrigins,
  ai: resolveAiConfig(),
  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME ?? '',
    apiKey: process.env.CLOUDINARY_API_KEY ?? '',
    apiSecret: process.env.CLOUDINARY_API_SECRET ?? ''
  }
};

/** True when all three Cloudinary credentials are present. */
export function hasCloudinaryConfig(): boolean {
  return Boolean(config.cloudinary.cloudName && config.cloudinary.apiKey && config.cloudinary.apiSecret);
}
