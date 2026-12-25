import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { ValidationPipe } from '@nestjs/common';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';

import fastifyCors from '@fastify/cors';
import fastifyCookie from '@fastify/cookie';
import multipart from '@fastify/multipart';

import { randomBytes } from 'crypto';
import passport from 'passport';
import { REDIS_URL } from './modules/Realtime/redis';
import { RedisIoAdapter } from './modules/Realtime/redis-io.adapter';
import { ALLOWED_ORIGINS } from './shared/const';

async function bootstrap() {
  const trustedProxyHops = Number(process.env.TRUST_PROXY_HOPS ?? 1);
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter({
      logger: true,
      // Ghi hai dòng log cho mỗi request tốn CPU đáng kể; nginx đã ghi access log.
      disableRequestLogging: process.env.LOG_REQUESTS !== 'true',
      keepAliveTimeout: 60000,
      requestTimeout: 65000,
      // Chỉ tin số proxy đứng trước (nginx). Tin tất cả thì client tự giả được
      // X-Forwarded-For để né giới hạn tần suất.
      trustProxy: (_address, hop) => hop < trustedProxyHops,
    }),
  );

  if (REDIS_URL) app.useWebSocketAdapter(new RedisIoAdapter(app));

  const config = new DocumentBuilder()
    .setTitle('Fireant Stock API')
    .setDescription('API documentation for Fireant Stock application')
    .setVersion('1.0.0')
    .addBearerAuth({
      type: 'http',
      scheme: 'bearer',
      bearerFormat: 'JWT',
      name: 'Authorization',
      description: 'Enter JWT token',
      in: 'header',
    })
    .build();

  app
    .getHttpAdapter()
    .getInstance()
    .addHook('onRequest', (req: any, res: any, done: any) => {
      res.setHeader = (key: string, value: string) =>
        res.raw.setHeader(key, value);

      res.end = (data?: any) => {
        res.raw.end(data);
      };

      req.res = res;
      done();
    });

  await app.register(multipart, {
    limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  });

  await app.register(fastifyCors, {
    origin: ALLOWED_ORIGINS,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: true,
  });

  await app.register(fastifyCookie, {
    secret: process.env.COOKIE_SECRET || randomBytes(32).toString('hex'),
    parseOptions: {},
  });

  app.use(passport.initialize());

  app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));
  app.setGlobalPrefix('api');

  const documentFactory = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api', app, documentFactory);

  await app.listen(process.env.PORT ?? 8000, '0.0.0.0');
}

bootstrap();
