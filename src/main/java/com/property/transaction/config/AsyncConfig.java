package com.property.transaction.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.task.TaskDecorator;
import org.springframework.scheduling.annotation.EnableAsync;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.concurrent.Executor;
import java.util.concurrent.ThreadPoolExecutor;

/**
 * Enables @Async processing and provides dedicated executors that:
 *  - run detection jobs off the request thread (so imports return immediately)
 *  - run file processing jobs off the request thread (so uploads return immediately)
 *  - propagate the caller's SecurityContext so the worker can resolve the
 *    authenticated user for audit / confirmation attribution
 */
@Configuration
@EnableAsync
public class AsyncConfig {

    @Bean(name = "categoryDetectionExecutor")
    public Executor categoryDetectionExecutor() {
        ThreadPoolTaskExecutor executor = new ThreadPoolTaskExecutor();
        executor.setCorePoolSize(4);
        executor.setMaxPoolSize(10);
        executor.setQueueCapacity(200);
        executor.setThreadNamePrefix("category-detection-");
        executor.setTaskDecorator(securityContextCopyingDecorator());
        executor.initialize();
        return executor;
    }

    @Bean(name = "fileProcessingExecutor")
    public Executor fileProcessingExecutor() {
        ThreadPoolTaskExecutor executor = new ThreadPoolTaskExecutor();
        executor.setCorePoolSize(2);
        executor.setMaxPoolSize(5);
        executor.setQueueCapacity(100);
        executor.setThreadNamePrefix("file-processing-");
        executor.setRejectedExecutionHandler(new ThreadPoolExecutor.CallerRunsPolicy());
        executor.initialize();
        return executor;
    }

    /**
     * Captures the submitting thread's SecurityContext and restores it on the
     * worker thread for the duration of the async task.
     */
    public static TaskDecorator securityContextCopyingDecorator() {
        return runnable -> {
            SecurityContext context = SecurityContextHolder.getContext();
            return () -> {
                SecurityContext previous = SecurityContextHolder.getContext();
                SecurityContextHolder.setContext(context);
                try {
                    runnable.run();
                } finally {
                    SecurityContextHolder.setContext(previous);
                }
            };
        };
    }
}
