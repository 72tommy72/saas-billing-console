import { PrismaClient } from '@prisma/client';
import { existsSync } from 'node:fs';

/** Loads ./.env (Node >= 20.12 built-in) when present, without overriding real env vars. */
export function loadEnv(): void {
  if (existsSync('.env')) process.loadEnvFile('.env');
}

export function createScriptPrismaClient(): PrismaClient {
  return new PrismaClient();
}

export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    console.error(`Missing required environment variable ${name}`);
    process.exit(1);
  }
  return value;
}

export function refuseInProduction(scriptName: string): void {
  if (process.env.NODE_ENV === 'production') {
    console.error(`${scriptName} must not run with NODE_ENV=production`);
    process.exit(1);
  }
}
