package com.property.transaction.service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;

/**
 * Separate Spring bean hosting the @Async entry point so calls from
 * CategoryDetectionService go through the Spring async proxy instead of
 * bypassing it via self-invocation.
 */
@Component
@Slf4j
public class CategoryDetectionWorker {

    @Async("categoryDetectionExecutor")
    public void submit(Runnable task) {
        log.debug("Executing category detection task on thread {}", Thread.currentThread().getName());
        task.run();
    }
}
