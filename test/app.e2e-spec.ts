import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { CACHE_MANAGER, type Cache } from '@nestjs/cache-manager';
import { AppModule } from 'src/app.module';

/**
 * Smoke test. Needs a reachable Postgres + Redis (see docker-compose.dev.yml).
 * Run with `pnpm test:e2e`. The login test needs `pnpm seed:rbac` with
 * SEED_SUPER_ADMIN_EMAIL / SEED_SUPER_ADMIN_PASSWORD set; it skips otherwise.
 */
describe('App (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, transform: true }),
    );
    // Listen once: supertest otherwise opens a new ephemeral port per request,
    // and suites running side by side can land on each other's server.
    await app.listen(0, '127.0.0.1');
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/health → 200 envelope', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/health')
      .expect(200);
    const body = res.body as { success: boolean; data: { status: string } };
    expect(body.success).toBe(true);
    expect(body.data.status).toBe('ok');
  });

  it('GET /api/users → 401 without a token', async () => {
    await request(app.getHttpServer()).get('/api/users').expect(401);
  });

  it('cache writes land in Redis, not process memory', async () => {
    const cache = app.get<Cache>(CACHE_MANAGER);
    await cache.set('e2e:probe', 'ok', 10_000);
    const store = cache.stores[0] as { opts?: { store?: object } };
    expect(store.opts?.store?.constructor.name).toBe('KeyvRedis');
    expect(await cache.get('e2e:probe')).toBe('ok');
    await cache.del('e2e:probe');
  });

  const email = process.env.SEED_SUPER_ADMIN_EMAIL;
  const password = process.env.SEED_SUPER_ADMIN_PASSWORD;
  (email && password ? it : it.skip)(
    'POST /api/auth/login → 200 with tokens',
    async () => {
      const res = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email, password })
        .expect(200);
      const body = res.body as { data: { accessToken: string } };
      expect(body.data.accessToken).toEqual(expect.any(String));
    },
  );
});
