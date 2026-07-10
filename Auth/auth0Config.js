const environment = process.env.ENVIRONMENT || process.env.NODE_ENV || 'development';
const isDevelopment = environment === 'development';

export const issuerEnvKey = isDevelopment
  ? 'AUTH0_ISSUER_BASE_URL_DEV'
  : 'AUTH0_ISSUER_BASE_URL_PROD';

export const audienceEnvKey = isDevelopment
  ? 'AUTH0_AUDIENCE_DEV'
  : 'AUTH0_AUDIENCE_PROD';

export const issuerBaseURL = process.env[issuerEnvKey];
export const audience = process.env[audienceEnvKey];

const explicitBypass = process.env.AUTH0_BYPASS === 'true' || process.env.AUTH_BYPASS === 'true';
const isPlaceholder = (value) => !value || value.includes('your-') || value.includes('YOUR_');

export const hasAuth0Config = !explicitBypass && !isPlaceholder(audience) && !isPlaceholder(issuerBaseURL);
export const forceBypass = !hasAuth0Config;
