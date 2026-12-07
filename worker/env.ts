export interface Env {
  DB: D1Database;
  BUCKET?: R2Bucket;
  BETTER_AUTH_SECRET: string;
  BETTER_AUTH_URL?: string;
  QRIS_WEBHOOK_SECRET?: string;
  APP_NAME?: string;
  APP_URL?: string;
  ADMIN_EMAIL?: string;
  BREVO_API_KEY?: string;
  EMAIL_FROM?: string;
  EMAIL_FROM_NAME?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
}
