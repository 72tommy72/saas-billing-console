import { Module } from '@nestjs/common';
import { BackgroundTasks } from './background-tasks.service';

/**
 * Not global on purpose: see BackgroundTasks. Import it where tasks are started.
 * Nest keeps one instance per module class, so every importer shares the same queue.
 */
@Module({
  providers: [BackgroundTasks],
  exports: [BackgroundTasks],
})
export class BackgroundModule {}
