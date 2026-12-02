export interface AppEnv {
  MONGODB_URI: string;
  MONGODB_DB_NAME: string;
  ADMIN_SETUP_SECRET: string;
  SESSION_SECRET: string;
  APP_URL: string;
  NODE_ENV: string;
}

export function getEnv(): AppEnv {
  const MONGODB_URI = process.env.MONGODB_URI?.trim() || "";
  const MONGODB_DB_NAME = process.env.MONGODB_DB_NAME?.trim() || "kodez_unlock";
  const ADMIN_SETUP_SECRET = process.env.ADMIN_SETUP_SECRET?.trim() || "";
  const SESSION_SECRET = process.env.SESSION_SECRET?.trim() || "";
  const APP_URL = (process.env.APP_URL?.trim() || "http://localhost:3000").replace(/\/$/, "");
  const NODE_ENV = process.env.NODE_ENV || "development";

  return {
    MONGODB_URI,
    MONGODB_DB_NAME,
    ADMIN_SETUP_SECRET,
    SESSION_SECRET,
    APP_URL,
    NODE_ENV,
  };
}

export function requireEnvKey(key: keyof AppEnv): string {
  const env = getEnv();
  const value = env[key];
  if (!value) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
}
