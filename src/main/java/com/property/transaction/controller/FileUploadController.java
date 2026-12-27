package com.property.transaction.controller;

import com.property.transaction.domain.JobRun;
import com.property.transaction.dto.JobRunStatusResponse;
import com.property.transaction.repository.JobRunRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequestMapping("/api/files")
@RequiredArgsConstructor
public class FileUploadController {

    private final JobRunRepository jobRunRepository;

    /**
     * Get job run status by jobId.
     * Returns 404 if the job does not exist.
     */
    @GetMapping("/jobs/{jobId}")
    public ResponseEntity<JobRunStatusResponse> getJobStatus(@PathVariable UUID jobId) {
        JobRun jobRun = jobRunRepository.findById(jobId)
                .orElse(null);

        if (jobRun == null) {
            return ResponseEntity.notFound().build();
        }

        JobRunStatusResponse response = new JobRunStatusResponse();
        response.setJobId(jobRun.getId());
        response.setFileName(jobRun.getFileName());
        response.setStatus(jobRun.getStatus().name());
        response.setProcessedRows(jobRun.getProcessedRows());
        response.setStartedAt(jobRun.getStartedAt());
        response.setCompletedAt(jobRun.getCompletedAt());
        response.setErrorMessage(jobRun.getErrorMessage());

        return ResponseEntity.ok(response);
    }
}