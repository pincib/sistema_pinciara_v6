import { Module } from "@nestjs/common";
import { NegociosModule } from "../negocios/negocios.module.js";
import { JobsController } from "./jobs.controller.js";

@Module({
  imports: [NegociosModule],
  controllers: [JobsController],
})
export class JobsModule {}
