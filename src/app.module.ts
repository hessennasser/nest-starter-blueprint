import path from 'path';
import { existsSync, mkdirSync } from 'fs';
import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { CacheModule } from '@nestjs/cache-manager';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { ScheduleModule } from '@nestjs/schedule';
import { BullModule } from '@nestjs/bull';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DataSource, DataSourceOptions } from 'typeorm';
import { AcceptLanguageResolver, I18nModule } from 'nestjs-i18n';
import KeyvRedis from '@keyv/redis';
import { Keyv } from 'keyv';

import appConfig from './config/app.config';
import authConfig from './config/auth.config';
import mailConfig from './config/mail.config';
import redisConfig from './config/redis.config';
import databaseConfig from './database/config/database.config';
import { AllConfigType } from './config/config.type';
import { TypeOrmConfigService } from './database/typeorm-config.service';

import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AllExceptionsFilter } from './shared/filters/all-exceptions.filter';
import { FileUrlTransformInterceptor } from './shared/interceptors';
import { MailModule } from './shared/mail/mail.module';

import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { RbacModule } from './modules/rbac/rbac.module';
import { ArticlesModule } from './modules/articles/articles.module';

// Resolve the i18n translation directory across dev (src) and prod (dist).
const resolveI18nPath = (): string => {
  // Next to the running code first: dist/i18n for a build, src/i18n under
  // ts-node and Jest. Checking dist first served stale strings from an old
  // build whenever the app ran from source.
  const candidates = [
    path.join(__dirname, 'i18n'),
    path.join(process.cwd(), 'dist', 'i18n'),
    path.join(process.cwd(), 'src', 'i18n'),
  ];
  const existing = candidates.find((c) => existsSync(c));
  if (existing) return existing;
  mkdirSync(candidates[0], { recursive: true });
  return candidates[0];
};

@Module({
  controllers: [AppController],
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [appConfig, authConfig, mailConfig, redisConfig, databaseConfig],
      envFilePath: ['.env'],
    }),

    ThrottlerModule.forRoot({
      throttlers: [{ ttl: 60_000, limit: 100 }],
    }),

    ScheduleModule.forRoot(),

    TypeOrmModule.forRootAsync({
      useClass: TypeOrmConfigService,
      dataSourceFactory: (options?: DataSourceOptions) =>
        new DataSource(options as DataSourceOptions).initialize(),
    }),

    // Shared Redis cache. @nestjs/cache-manager v3 reads `stores` (plural)
    // and expects Keyv instances; a `store:` key is silently ignored and the
    // cache falls back to per-process memory. Nest disconnects it on shutdown.
    CacheModule.registerAsync({
      isGlobal: true,
      inject: [ConfigService],
      useFactory: (config: ConfigService<AllConfigType>) => {
        const password = config.get('redis.password', { infer: true });
        const auth = password ? `:${encodeURIComponent(password)}@` : '';
        const host = config.getOrThrow('redis.host', { infer: true });
        const port = config.getOrThrow('redis.port', { infer: true });
        const db = config.get('redis.db', { infer: true }) ?? 0;
        return {
          stores: [
            new Keyv({
              store: new KeyvRedis(`redis://${auth}${host}:${port}/${db}`),
              namespace: 'cache',
            }),
          ],
        };
      },
    }),

    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<AllConfigType>) => ({
        redis: {
          host: config.getOrThrow('redis.host', { infer: true }),
          port: config.getOrThrow('redis.port', { infer: true }),
          password: config.get('redis.password', { infer: true }) || undefined,
          db: config.get('redis.db', { infer: true }) ?? 0,
        },
      }),
    }),

    I18nModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<AllConfigType>) => ({
        fallbackLanguage: config.getOrThrow('app.fallbackLanguage', {
          infer: true,
        }),
        loaderOptions: {
          path: resolveI18nPath(),
          // A file watcher keeps the process alive (tests never exit).
          watch: config.get('app.nodeEnv', { infer: true }) === 'development',
        },
      }),
      resolvers: [AcceptLanguageResolver],
    }),

    MailModule,

    // Feature modules
    AuthModule,
    UsersModule,
    RbacModule,
    ArticlesModule,
  ],
  providers: [
    AppService,
    // Order-independent globals. Interceptors added imperatively in main.ts
    // (LoggingInterceptor, ResponseInterceptor) run OUTSIDE these.
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    { provide: APP_INTERCEPTOR, useClass: FileUrlTransformInterceptor },
  ],
})
export class AppModule {}
