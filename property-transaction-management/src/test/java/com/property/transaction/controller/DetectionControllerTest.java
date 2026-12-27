package com.property.transaction.controller;

import com.property.transaction.dto.BankTransactionRecordDto;
import com.property.transaction.dto.CategoryConfirmationBatchResponse;
import com.property.transaction.dto.CategoryDetectionJobResponse;
import com.property.transaction.dto.PendingConfirmationBatchesResponse;
import com.property.transaction.exception.GlobalExceptionHandler;
import com.property.transaction.service.CategoryDetectionService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.util.List;

import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@ExtendWith(MockitoExtension.class)
class DetectionControllerTest {

    @Mock
    private CategoryDetectionService detectionService;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        DetectionController controller = new DetectionController(detectionService);
        mockMvc = MockMvcBuilders.standaloneSetup(controller)
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    @Test
    void runDetection_returnsAcceptedWithJobId() throws Exception {
        when(detectionService.startDetection(10L)).thenReturn(42L);

        mockMvc.perform(post("/api/v1/detection/10/run"))
                .andExpect(status().isAccepted())
                .andExpect(content().string("42"));
    }

    @Test
    void latestJob_returnsJobOrNoContent() throws Exception {
        when(detectionService.latestJob(10L)).thenReturn(null);
        mockMvc.perform(get("/api/v1/detection/10/job"))
                .andExpect(status().isNoContent());

        CategoryDetectionJobResponse job = new CategoryDetectionJobResponse();
        job.setId(42L);
        job.setImportBatchId(10L);
        job.setStatus("COMPLETED");
        when(detectionService.latestJob(10L)).thenReturn(job);

        mockMvc.perform(get("/api/v1/detection/10/job"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(42))
                .andExpect(jsonPath("$.status").value("COMPLETED"));
    }

    @Test
    void pendingBatches_andSingleBatch_returnTransactions() throws Exception {
        BankTransactionRecordDto tx = new BankTransactionRecordDto();
        tx.setId(101L);
        tx.setDescription("EVN POWER");
        tx.setDetectionStatus("PENDING_CONFIRMATION");

        CategoryConfirmationBatchResponse batch = new CategoryConfirmationBatchResponse();
        batch.setId(5L);
        batch.setImportBatchId(10L);
        batch.setProposedCategory("Utilities");
        batch.setTransactions(List.of(tx));

        when(detectionService.listPendingBatches(10L))
                .thenReturn(PendingConfirmationBatchesResponse.of(10L, List.of(batch)));
        when(detectionService.getBatch(5L)).thenReturn(batch);

        mockMvc.perform(get("/api/v1/detection/10/batches"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.pending[0].id").value(5))
                .andExpect(jsonPath("$.pending[0].transactions[0].id").value(101));

        mockMvc.perform(get("/api/v1/detection/batches/5"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.proposedCategory").value("Utilities"))
                .andExpect(jsonPath("$.transactions[0].description").value("EVN POWER"));
    }

    @Test
    void listTransactions_returnsFilteredRecords() throws Exception {
        BankTransactionRecordDto tx = new BankTransactionRecordDto();
        tx.setId(101L);
        tx.setDetectionStatus("NEEDS_CONFIRMATION");
        when(detectionService.listTransactions(10L, "NEEDS_CONFIRMATION")).thenReturn(List.of(tx));

        mockMvc.perform(get("/api/v1/detection/10/transactions")
                        .param("status", "NEEDS_CONFIRMATION"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(101))
                .andExpect(jsonPath("$[0].detectionStatus").value("NEEDS_CONFIRMATION"));
    }

    @Test
    void pickTransactionsForCategory_acceptsTransactionIdsAndRecordIds() throws Exception {
        when(detectionService.pickTransactionsForCategory(
                eq("Utilities"), eq(List.of(101L, 102L)), eq("7")))
                .thenReturn(new CategoryDetectionService.AssignCategoryResponse(
                        "Utilities", 2, List.of(101L, 102L), "Transactions assigned to category"));

        mockMvc.perform(patch("/api/v1/detection/transactions/category")
                        .header("X-User-Id", "7")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "category": "Utilities",
                                  "transactionIds": [101, 102]
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.category").value("Utilities"))
                .andExpect(jsonPath("$.recordsUpdated").value(2));
    }

    @Test
    void confirmBatch_conflictReturns409() throws Exception {
        when(detectionService.confirmBatch(5L, "Utilities", List.of(101L), "system"))
                .thenThrow(new IllegalStateException("Batch 5 is already CONFIRMED"));

        mockMvc.perform(patch("/api/v1/detection/batches/5/confirm")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "category": "Utilities",
                                  "recordIds": [101]
                                }
                                """))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.message").value("Batch 5 is already CONFIRMED"));
    }
}
