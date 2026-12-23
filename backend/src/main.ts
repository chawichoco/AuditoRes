import "reflect-metadata";
import { ValidationPipe } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import helmet from "helmet";
import { SwaggerModule, DocumentBuilder } from "@nestjs/swagger";
import { AppModule } from "./app.module";

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix("api");
  app.use(helmet());
  app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));

  const origins = (process.env.CORS_ORIGIN || "http://localhost:5500")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);

  // Require an explicit frontend origin in production.
  if (
    process.env.NODE_ENV === "production" &&
    (!process.env.CORS_ORIGIN || origins.includes("*"))
  ) {
    throw new Error("A valid CORS_ORIGIN must be configured for production.");
  }

  app.enableCors({ origin: origins, credentials: true });

  if (process.env.ENABLE_SWAGGER === "true") {
    const swagger = new DocumentBuilder()
      .setTitle("AuditoRes API")
      .setDescription("Single-auditorium reservation backend")
      .setVersion("1.0")
      .addBearerAuth()
      .build();

    SwaggerModule.setup(
      "api/docs",
      app,
      SwaggerModule.createDocument(app, swagger),
    );
  }

  await app.listen(process.env.PORT || 3000);
}
bootstrap();
