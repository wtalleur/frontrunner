import "reflect-metadata";
import { ConsoleLogger } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module";
import { configureApp } from "./bootstrap";
import { ENV } from "./config/config.module";
import { loadEnv, type Env } from "./config/env";

async function main() {
  const boot = loadEnv();
  const logger = new ConsoleLogger({
    json: boot.NODE_ENV === "production",
    logLevels: (["error", "warn", "log", "debug", "verbose"] as const).slice(
      0,
      ["error", "warn", "log", "debug", "verbose"].indexOf(boot.LOG_LEVEL) + 1,
    ),
  });
  const app = await NestFactory.create(AppModule, { logger, rawBody: true });
  const env = app.get<Env>(ENV);
  configureApp(app, env);
  await app.listen(env.API_PORT, "0.0.0.0");
  logger.log(`API listening on :${env.API_PORT}`, "Bootstrap");
}

void main();
