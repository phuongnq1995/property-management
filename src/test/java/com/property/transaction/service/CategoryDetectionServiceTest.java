package com.property.transaction.service;

import com.property.transaction.domain.*;
import com.property.transaction.dto.BankTransactionRecordDto;
import com.property.transaction.dto.CategoryConfirmationBatchResponse;
import com.property.transaction.dto.PendingConfirmationBatchesResponse;
import com.property.transaction.repository.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.SimpleTransactionStatus;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.*;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class CategoryDetectionServiceTest {

    @Mock private CategoryDetectionJobRepository detectionJobRepo;
    @Mock private CategoryConfirmationBatchRepository batchRepo;
    @Mock private CategoryConfirmationItemRepository itemRepo;
    @Mock private CategoryAuditLogRepository auditLogRepo;
    @Mock private CategoryRepository categoryRepo;
    @Mock private CategoryRuleRepository ruleRepo;
    @Mock private BankTransactionRepository bankTxRepo;
    @Mock private ImportBatchRepository importBatchRepo;
    @Mock private CategoryRuleService categoryRuleService;
    @Mock private CategoryDetectionWorker detectionWorker;
    @Mock private PlatformTransactionManager txManager;

    private CategoryDetectionService service;

    @BeforeEach
    void setUp() {
        lenient().when(txManager.getTransaction(any(TransactionDefinition.class)))
                .thenReturn(new SimpleTransactionStatus());
        service = new CategoryDetectionService(
                detectionJobRepo,
                batchRepo,
                itemRepo,
                auditLogRepo,
                categoryRepo,
                ruleRepo,
                bankTxRepo,
                importBatchRepo,
                categoryRuleService,
                detectionWorker,
                txManager
        );
    }

    @Test
    void startDetection_queuesAsyncJobAndIsIdempotentWhileActive() {
        when(importBatchRepo.existsById(10L)).thenReturn(true);
        when(detectionJobRepo.findFirstByImportBatchIdOrderByIdDesc(10L)).thenReturn(Optional.empty());
        when(detectionJobRepo.save(any(CategoryDetectionJob.class))).thenAnswer(inv -> {
            CategoryDetectionJob j = inv.getArgument(0);
            if (j.getId() == null) j.setId(99L);
            return j;
        });

        Long jobId = service.startDetection(10L);
        assertThat(jobId).isEqualTo(99L);
        verify(detectionWorker).submit(any(Runnable.class));

        // Second call while PENDING returns same jobId without submitting a duplicate
        CategoryDetectionJob active = new CategoryDetectionJob();
        active.setId(99L);
        active.setImportBatchId(10L);
        active.setStatus("RUNNING");
        when(detectionJobRepo.findFirstByImportBatchIdOrderByIdDesc(10L)).thenReturn(Optional.of(active));

        Long secondId = service.startDetection(10L);
        assertThat(secondId).isEqualTo(99L);
        verify(detectionWorker, times(1)).submit(any(Runnable.class));
    }

    @Test
    void runJob_autoCategorizesToPriorUserPreSelectionAndClustersUnmatched() {
        ImportBatch importBatch = new ImportBatch();
        importBatch.setId(1L);

        CategoryDetectionJob job = new CategoryDetectionJob();
        job.setId(5L);
        job.setImportBatchId(1L);
        job.setStatus("PENDING");

        BankTransaction preSelectedTx = new BankTransaction();
        preSelectedTx.setId(101L);
        preSelectedTx.setImportBatch(importBatch);
        preSelectedTx.setTransactionDate(LocalDate.of(2026, 10, 1));
        preSelectedTx.setDescription("EVN ELECTRICITY BILL");
        preSelectedTx.setAmount(new BigDecimal("-500000"));

        BankTransaction unknown1 = new BankTransaction();
        unknown1.setId(102L);
        unknown1.setImportBatch(importBatch);
        unknown1.setTransactionDate(LocalDate.of(2026, 10, 2));
        unknown1.setDescription("ACME PLUMBING 001");
        unknown1.setAmount(new BigDecimal("-200000"));

        BankTransaction unknown2 = new BankTransaction();
        unknown2.setId(103L);
        unknown2.setImportBatch(importBatch);
        unknown2.setTransactionDate(LocalDate.of(2026, 10, 3));
        unknown2.setDescription("ACME PLUMBING 002");
        unknown2.setAmount(new BigDecimal("-300000"));

        when(detectionJobRepo.findById(5L)).thenReturn(Optional.of(job));
        when(detectionJobRepo.save(any())).thenAnswer(inv -> inv.getArgument(0));
        when(auditLogRepo.aggregateUserDecisions())
                .thenReturn(List.<Object[]>of(new Object[]{"EVN ELECTRICITY BILL", "Utilities", 1L}));
        when(bankTxRepo.aggregateManualDecisions()).thenReturn(List.of());
        when(ruleRepo.findByEnabledTrueOrderByPriorityAsc()).thenReturn(List.of());
        when(bankTxRepo.findByImportBatchId(1L)).thenReturn(List.of(preSelectedTx, unknown1, unknown2));
        when(bankTxRepo.findByImportBatchIdAndDetectionStatusIn(eq(1L), anyCollection()))
                .thenReturn(List.of(unknown1, unknown2));
        when(categoryRepo.findByName("Utilities")).thenReturn(Optional.of(new Category()));
        when(batchRepo.save(any(CategoryConfirmationBatch.class))).thenAnswer(inv -> {
            CategoryConfirmationBatch b = inv.getArgument(0);
            b.setId(50L);
            return b;
        });
        when(importBatchRepo.findById(1L)).thenReturn(Optional.of(importBatch));

        service.runJob(5L);

        assertThat(job.getStatus()).isEqualTo("COMPLETED");
        assertThat(preSelectedTx.getCategory()).isEqualTo("Utilities");
        assertThat(preSelectedTx.getDetectionStatus()).isEqualTo("AUTO");
        assertThat(preSelectedTx.isAutoTagged()).isTrue();

        assertThat(unknown1.getDetectionStatus()).isEqualTo("PENDING_CONFIRMATION");
        assertThat(unknown2.getDetectionStatus()).isEqualTo("PENDING_CONFIRMATION");
        assertThat(job.getAutoCategorized()).isEqualTo(1);
        assertThat(job.getNeedsConfirmation()).isEqualTo(1);

        verify(itemRepo, times(2)).save(any(CategoryConfirmationItem.class));
    }

    @Test
    void confirmBatch_withSubsetRecordIds_confirmsSelectedAndReopensUnpicked() {
        ImportBatch importBatch = new ImportBatch();
        importBatch.setId(1L);

        CategoryConfirmationBatch batch = new CategoryConfirmationBatch();
        batch.setId(20L);
        batch.setImportBatchId(1L);
        batch.setProposedCategory("UNCATEGORIZED");
        batch.setStatus("PENDING");

        BankTransaction tx1 = new BankTransaction();
        tx1.setId(11L);
        tx1.setImportBatch(importBatch);
        tx1.setDescription("VINMART DISTRICT 1");
        tx1.setDetectionStatus("PENDING_CONFIRMATION");

        BankTransaction tx2 = new BankTransaction();
        tx2.setId(12L);
        tx2.setImportBatch(importBatch);
        tx2.setDescription("VINMART DISTRICT 2");
        tx2.setDetectionStatus("PENDING_CONFIRMATION");

        when(batchRepo.findById(20L)).thenReturn(Optional.of(batch));
        when(itemRepo.findByConfirmationBatchId(20L)).thenReturn(List.of(
                new CategoryConfirmationItem(20L, 11L),
                new CategoryConfirmationItem(20L, 12L)
        ));
        when(categoryRepo.findByName("Groceries")).thenReturn(Optional.of(new Category()));
        when(bankTxRepo.findById(11L)).thenReturn(Optional.of(tx1));
        when(bankTxRepo.findById(12L)).thenReturn(Optional.of(tx2));
        when(importBatchRepo.findById(1L)).thenReturn(Optional.of(importBatch));
        when(bankTxRepo.findByImportBatchId(1L)).thenReturn(List.of(tx1, tx2));

        CategoryDetectionService.ConfirmBatchResponse res =
                service.confirmBatch(20L, "Groceries", List.of(11L), "user-1");

        assertThat(res.category()).isEqualTo("Groceries");
        assertThat(res.recordsUpdated()).isEqualTo(1);
        assertThat(tx1.getCategory()).isEqualTo("Groceries");
        assertThat(tx1.getDetectionStatus()).isEqualTo("CONFIRMED");
        assertThat(tx2.getDetectionStatus()).isEqualTo("NEEDS_CONFIRMATION");
        assertThat(batch.getStatus()).isEqualTo("CONFIRMED");
        verify(categoryRuleService).learnFromOverride(isNull(), eq("Groceries"), eq("VINMART DISTRICT 1"));
    }

    @Test
    void pickTransactionsForCategory_assignsCategoryLearnsRuleAndUpdatesPendingBatch() {
        ImportBatch importBatch = new ImportBatch();
        importBatch.setId(2L);

        BankTransaction tx = new BankTransaction();
        tx.setId(201L);
        tx.setImportBatch(importBatch);
        tx.setDescription("HOA MONTHLY FEE");
        tx.setAmount(new BigDecimal("-100"));
        tx.setDetectionStatus("PENDING_CONFIRMATION");

        CategoryConfirmationBatch pendingBatch = new CategoryConfirmationBatch();
        pendingBatch.setId(77L);
        pendingBatch.setImportBatchId(2L);
        pendingBatch.setProposedCategory("UNCATEGORIZED");
        pendingBatch.setStatus("PENDING");
        pendingBatch.setRecordCount(1);

        when(bankTxRepo.findAllById(List.of(201L))).thenReturn(List.of(tx));
        when(bankTxRepo.findById(201L)).thenReturn(Optional.of(tx));
        when(categoryRepo.findByName("HOA Fees")).thenReturn(Optional.of(new Category()));
        when(itemRepo.findByBankTransactionId(201L))
                .thenReturn(List.of(new CategoryConfirmationItem(77L, 201L)));
        when(batchRepo.findById(77L)).thenReturn(Optional.of(pendingBatch));
        when(itemRepo.countByConfirmationBatchId(77L)).thenReturn(0L);
        when(importBatchRepo.findById(2L)).thenReturn(Optional.of(importBatch));
        when(bankTxRepo.findByImportBatchId(2L)).thenReturn(List.of(tx));

        CategoryDetectionService.AssignCategoryResponse response =
                service.pickTransactionsForCategory("HOA Fees", List.of(201L), "42");

        assertThat(response.category()).isEqualTo("HOA Fees");
        assertThat(response.recordsUpdated()).isEqualTo(1);
        assertThat(tx.getCategory()).isEqualTo("HOA Fees");
        assertThat(tx.getDetectionStatus()).isEqualTo("CONFIRMED");
        assertThat(tx.isManualCategory()).isTrue();
        assertThat(pendingBatch.getStatus()).isEqualTo("CONFIRMED");

        verify(itemRepo).deleteByBankTransactionIdIn(List.of(201L));
        verify(auditLogRepo).save(any(CategoryAuditLog.class));
        verify(categoryRuleService).learnFromOverride(isNull(), eq("HOA Fees"), eq("HOA MONTHLY FEE"));
    }

    @Test
    void listPendingBatches_includesTransactions() {
        ImportBatch importBatch = new ImportBatch();
        importBatch.setId(3L);

        CategoryConfirmationBatch batch = new CategoryConfirmationBatch();
        batch.setId(30L);
        batch.setImportBatchId(3L);
        batch.setDetectionJobId(8L);
        batch.setProposedCategory("Maintenance");
        batch.setStatus("PENDING");
        batch.setRecordCount(1);

        BankTransaction tx = new BankTransaction();
        tx.setId(301L);
        tx.setImportBatch(importBatch);
        tx.setDescription("REPAIR ROOF");
        tx.setAmount(new BigDecimal("-500"));
        tx.setDetectionStatus("PENDING_CONFIRMATION");

        when(batchRepo.findByImportBatchIdAndStatus(3L, "PENDING")).thenReturn(List.of(batch));
        when(itemRepo.findByConfirmationBatchId(30L))
                .thenReturn(List.of(new CategoryConfirmationItem(30L, 301L)));
        when(bankTxRepo.findAllById(List.of(301L))).thenReturn(List.of(tx));

        PendingConfirmationBatchesResponse result = service.listPendingBatches(3L);
        assertThat(result.getPending()).hasSize(1);
        CategoryConfirmationBatchResponse first = result.getPending().get(0);
        assertThat(first.getTransactions()).hasSize(1);
        BankTransactionRecordDto dto = first.getTransactions().get(0);
        assertThat(dto.getId()).isEqualTo(301L);
        assertThat(dto.getDetectionStatus()).isEqualTo("PENDING_CONFIRMATION");
    }

    @Test
    void confirmBatch_throwsWhenTransactionDoesNotBelongToBatch() {
        CategoryConfirmationBatch batch = new CategoryConfirmationBatch();
        batch.setId(20L);
        batch.setStatus("PENDING");
        batch.setProposedCategory("Utilities");

        when(batchRepo.findById(20L)).thenReturn(Optional.of(batch));
        when(itemRepo.findByConfirmationBatchId(20L))
                .thenReturn(List.of(new CategoryConfirmationItem(20L, 11L)));

        assertThatThrownBy(() -> service.confirmBatch(20L, "Utilities", List.of(999L), "user-1"))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("does not belong");
    }
}
