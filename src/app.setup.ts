import { RequestMethod, VersioningType } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { requestContextMiddleware } from './common/request-context.middleware';
import type { EnvVars } from './config/env.validation';

/**
 * HTTP-level configuration shared by main.ts and the e2e tests, so the tests exercise
 * exactly the production middleware stack. (The app must be created with rawBody: true.)
 */
export function configureApp(app: NestExpressApplication): void {
  const config = app.get<ConfigService<EnvVars, true>>(ConfigService);

  if (config.get('TRUST_PROXY', { infer: true })) app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(requestContextMiddleware());
  // Vercel forwards the original path as a ?path= query parameter for the single-function entry.
  // Drop it here too, so query validation never sees a parameter the client did not send.
  app.use((req: { url?: string; query?: Record<string, unknown> }, _res: unknown, next: () => void) => {
    if (req.query && 'path' in req.query) delete req.query.path;
    if (typeof req.url === 'string' && req.url.includes('path=')) {
      const [pathname, search] = req.url.split('?');
      const params = new URLSearchParams(search ?? '');
      params.delete('path');
      const rest = params.toString();
      req.url = rest ? `${pathname}?${rest}` : pathname;
    }
    next();
  });
  app.use(helmet());

  const frontendUrl = config.get('FRONTEND_URL', { infer: true });
  const extraOrigins = config
    .get('CORS_ORIGINS', { infer: true })
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  app.enableCors({
    origin: [new URL(frontendUrl).origin, ...extraOrigins],
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Authorization', 'Content-Type', 'X-Request-Id'],
    exposedHeaders: ['X-Request-Id'],
    maxAge: 600,
  });

  // Stripe events can exceed the 100kb default; rawBody is preserved for signatures.
  app.useBodyParser('json', { limit: '1mb' });

  app.setGlobalPrefix('api', {
    exclude: [
      { path: 'health', method: RequestMethod.GET },
      { path: '/', method: RequestMethod.GET },
    ],
  });
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
  app.enableShutdownHooks();

  if (config.get('SWAGGER_ENABLED', { infer: true })) {
    const document = SwaggerModule.createDocument(
      app,
      new DocumentBuilder()
        .setTitle('SaaS Billing API')
        .setDescription(
          'Multi-tenant subscription billing on Stripe. All amounts are integers in the ' +
            "currency's minor unit (e.g. cents). Errors share one envelope: " +
            '{ statusCode, error, message, code?, details?, requestId, path, timestamp }.',
        )
        .setVersion('1.0')
        .addBearerAuth()
        .build(),
    );
    SwaggerModule.setup('docs', app, document, {
      jsonDocumentUrl: 'docs/openapi.json',
    });
  }
}
