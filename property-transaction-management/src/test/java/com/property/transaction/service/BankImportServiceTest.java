package com.property.transaction.service;

import com.property.transaction.domain.BankTransaction;
import com.property.transaction.domain.ImportBatch;
import com.property.transaction.dto.BankTransactionImportRequest;
import com.property.transaction.dto.ImportBatchResponse;
import com.property.transaction.repository.BankTransactionRepository;
import com.property.transaction.repository.ImportBatchRepository;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mock.web.MockMultipartFile;

import java.io.ByteArrayOutputStream;
import java.time.LocalDate;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class BankImportServiceTest {

    @Mock private ImportBatchRepository importBatchRepository;
    @Mock private BankTransactionRepository bankTransactionRepository;
    @Mock private CategoryRuleService categoryRuleService;
    @Mock private CategoryDetectionService detectionService;

    @InjectMocks
    private BankImportService bankImportService;

    @Test
    void importExcel_parsesStatementAndTriggersDetection() throws Exception {
        byte[] xlsxBytes;
        try (XSSFWorkbook wb = new XSSFWorkbook()) {
            Sheet sheet = wb.createSheet("Statement");
            Row header = sheet.createRow(0);
            header.createCell(1).setCellValue("Transaction Date");
            header.createCell(17).setCellValue("Details");
            header.createCell(31).setCellValue("Debit");
            header.createCell(37).setCellValue("Credit");
            header.createCell(42).setCellValue("Balance");

            Row row1 = sheet.createRow(1);
            row1.createCell(1).setCellValue("01/10/2026");
            row1.createCell(17).setCellValue("EVN ELECTRICITY");
            row1.createCell(31).setCellValue("500,000");
            row1.createCell(42).setCellValue("10,000,000");

            ByteArrayOutputStream out = new ByteArrayOutputStream();
            wb.write(out);
            xlsxBytes = out.toByteArray();
        }

        MockMultipartFile file = new MockMultipartFile(
                "file", "statement.xlsx",
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                xlsxBytes);

        BankTransactionImportRequest req = new BankTransactionImportRequest();
        req.setFileName("statement.xlsx");
        req.setBankName("Techcombank");
        req.setStatementStartDate(LocalDate.of(2026, 10, 1));
        req.setStatementEndDate(LocalDate.of(2026, 10, 31));

        when(importBatchRepository.save(any(ImportBatch.class))).thenAnswer(inv -> {
            ImportBatch b = inv.getArgument(0);
            if (b.getId() == null) b.setId(15L);
            return b;
        });
        when(categoryRuleService.categorize("EVN ELECTRICITY")).thenReturn(null);
        when(bankTransactionRepository.saveAll(anyList())).thenAnswer(inv -> inv.getArgument(0));

        ImportBatchResponse response = bankImportService.importExcel(file, req);

        assertThat(response.getId()).isEqualTo(15L);
        assertThat(response.getTotalRecords()).isEqualTo(1);
        assertThat(response.getStatus()).isEqualTo("COMPLETED");
        verify(detectionService).startDetection(15L);
    }
}
