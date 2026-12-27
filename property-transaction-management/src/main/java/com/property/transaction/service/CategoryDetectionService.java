package com.property.transaction.service;

import com.property.transaction.domain.*;
import com.property.transaction.dto.*;
import com.property.transaction.repository.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.LocalDateTime;
import java.util.*;
import java.util.function.Supplier;
import java.util.regex.Pattern;

/**
 * Async category detection that runs after a bank import completes.
 *
 * Detection phases:
 *   1. PRIOR-LEARNING — read audit logs + manual overrides to learn how the
 *      user maps descriptions to categories (description → category votes).
 *   2. RULE-MATCH — score each record against enabled rules AND the learned
 *      decisions; assign AUTO where confidence >= HIGH_THRESHOLD.
 *   3. CLUSTER — group the still-ambiguous records by description similarity
 *      into confirmation batches the user can approve in one click.
 *   4. AUTO-CREATE — ensure every referenced category exists in `categories`
 *      (creating non-system categories where needed).
 *
 * The work runs off the request thread via CategoryDetectionWorker.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class CategoryDetectionService {

    private final CategoryDetectionJobRepository detectionJobRepo;
    private final CategoryConfirmationBatchRepository batchRepo;
    private final CategoryConfirmationItemRepository itemRepo;
    private final CategoryAuditLogRepository auditLogRepo;
    private final CategoryRepository categoryRepo;
    private final CategoryRuleRepository ruleRepo;
    private final BankTransactionRepository bankTxRepo;
    private final ImportBatchRepository importBatchRepo;
    private final CategoryRuleService categoryRuleService;
    private final CategoryDetectionWorker detectionWorker;
    private final PlatformTransactionManager txManager;

    // ------------------------------------------------------------------ tuning
    /** At or above this score the category is applied automatically. */
    static final double HIGH_THRESHOLD = 0.80;
    /** At or above this score the record is auto-tagged but stays reviewable. */
    static final double MED_THRESHOLD  = 0.50;
    /** Below this score nothing is proposed at all. */
    static final double LOW_THRESHOLD  = 0.20;
    /** Max number of confirmation batches produced per import. */
    static final int    MAX_BATCHES    = 50;

    // ------------------------------------------------------------------ lifecycle

    /**
     * Kick off async detection for an import batch.
     * Returns the job ID immediately so the caller can track it.
     * Safe to call again if a job is already queued or running for the batch.
     */
    public Long startDetection(Long importBatchId) {
        if (!importBatchRepo.existsById(importBatchId)) {
            throw new IllegalArgumentException("Import batch not found: " + importBatchId);
        }

        Optional<CategoryDetectionJob> existing =
                detectionJobRepo.findFirstByImportBatchIdOrderByIdDesc(importBatchId);
        if (existing.isPresent()) {
            String status = existing.get().getStatus();
            if ("PENDING".equals(status) || "RUNNING".equals(status)) {
                log.debug("Reusing active detection job {} (status={}) for import batch {}",
                        existing.get().getId(), status, importBatchId);
                return existing.get().getId();
            }
        }

        CategoryDetectionJob job = new CategoryDetectionJob();
        job.setImportBatchId(importBatchId);
        job.setStatus("PENDING");
        job.setPhase("QUEUED");
        job = detectionJobRepo.save(job);
        Long jobId = job.getId();

        detectionWorker.submit(() -> runJob(jobId));
        log.info("Category detection job {} queued for import batch {}", jobId, importBatchId);
        return jobId;
    }

    /** Worker entry point — runs off the request thread via CategoryDetectionWorker. */
    void runJob(Long jobId) {
        if (jobId == null) {
            log.error("runJob called with null jobId");
            return;
        }
        CategoryDetectionJob job = detectionJobRepo.findById(jobId)
                .orElseThrow(() -> new IllegalArgumentException("Detection job not found: " + jobId));

        job.setStatus("RUNNING");
        job.setPhase("PRIOR_LEARNING");
        job.setStartedAt(LocalDateTime.now());
        detectionJobRepo.save(job);
        log.info("Category detection job {} started", jobId);

        try {
            Map<String, Vote> learned = runInTransaction(() -> phase1LearnPriorDecisions(job));

            job.setPhase("RULE_MATCH");
            detectionJobRepo.save(job);

            Phase2Result phase2 = runInTransaction(() -> phase2ScoreAndTag(job, learned));
            job.setAutoCategorized(phase2.autoTagged());
            job.setPhase("CLUSTERING");
            detectionJobRepo.save(job);

            int clustered = runInTransaction(() -> phase3ClusterAmbiguous(job, phase2.proposedHints()));
            job.setNeedsConfirmation(clustered);
            job.setPhase("AUTO_CREATE");
            detectionJobRepo.save(job);

            int created = runInTransaction(() -> phase4AutoCreateCategories(job));
            job.setCategoriesCreated(created);

            runInTransaction(() -> {
                refreshImportBatchCounts(job.getImportBatchId());
                return null;
            });

            job.setPhase("DONE");
            job.setStatus("COMPLETED");
            job.setFinishedAt(LocalDateTime.now());
        } catch (Exception e) {
            log.error("Category detection job {} failed", jobId, e);
            job.setStatus("FAILED");
            job.setErrorMessage(rootMessage(e));
            job.setFinishedAt(LocalDateTime.now());
        }
        detectionJobRepo.save(job);

        log.info("Category detection job {} finished: status={}, auto={}, needsConfirmation={}, created={}",
                jobId, job.getStatus(), job.getAutoCategorized(),
                job.getNeedsConfirmation(), job.getCategoriesCreated());
    }

    /** Latest detection job for a batch (null if none has run yet). */
    @Transactional(readOnly = true)
    public CategoryDetectionJobResponse latestJob(Long importBatchId) {
        return detectionJobRepo.findFirstByImportBatchIdOrderByIdDesc(importBatchId)
                .map(this::toJobDto)
                .orElse(null);
    }

    /** All pending confirmation batches for an import batch (with their transactions). */
    @Transactional(readOnly = true)
    public PendingConfirmationBatchesResponse listPendingBatches(Long importBatchId) {
        List<CategoryConfirmationBatch> pending =
                batchRepo.findByImportBatchIdAndStatus(importBatchId, "PENDING");
        List<CategoryConfirmationBatchResponse> items = new ArrayList<>(pending.size());
        for (CategoryConfirmationBatch b : pending) {
            items.add(toBatchDto(b));
        }
        return PendingConfirmationBatchesResponse.of(importBatchId, items);
    }

    /** Single confirmation batch details with its member transactions. */
    @Transactional(readOnly = true)
    public CategoryConfirmationBatchResponse getBatch(Long batchId) {
        CategoryConfirmationBatch batch = batchRepo.findById(batchId)
                .orElseThrow(() -> new IllegalArgumentException("Confirmation batch not found: " + batchId));
        return toBatchDto(batch);
    }

    /**
     * List bank transactions in an import batch, optionally filtered by detectionStatus
     * (e.g. NEEDS_CONFIRMATION, PENDING_CONFIRMATION, TENTATIVE, AUTO, CONFIRMED, UNMATCHED).
     */
    @Transactional(readOnly = true)
    public List<BankTransactionRecordDto> listTransactions(Long importBatchId, String detectionStatus) {
        if (!importBatchRepo.existsById(importBatchId)) {
            throw new IllegalArgumentException("Import batch not found: " + importBatchId);
        }
        List<BankTransaction> txs = (detectionStatus != null && !detectionStatus.isBlank())
                ? bankTxRepo.findByImportBatchIdAndDetectionStatus(
                        importBatchId, detectionStatus.trim().toUpperCase())
                : bankTxRepo.findByImportBatchId(importBatchId);
        return txs.stream().map(this::toRecordDto).toList();
    }

    /** Confirm a batch: apply the proposed/overridden category to all or selected records in it. */
    @Transactional
    public ConfirmBatchResponse confirmBatch(Long batchId, String category, List<Long> recordIds, String changedBy) {
        CategoryConfirmationBatch batch = batchRepo.findById(batchId)
                .orElseThrow(() -> new IllegalArgumentException("Confirmation batch not found: " + batchId));

        if (!"PENDING".equals(batch.getStatus())) {
            throw new IllegalStateException(
                    "Batch " + batchId + " is already " + batch.getStatus());
        }

        String target = (category != null && !category.isBlank())
                ? category.trim() : batch.getProposedCategory();
        if (target == null || target.isBlank() || "UNCATEGORIZED".equalsIgnoreCase(target)) {
            throw new IllegalArgumentException("Please specify a valid category for confirmation");
        }

        List<CategoryConfirmationItem> items = itemRepo.findByConfirmationBatchId(batchId);
        Set<Long> batchTxIds = new LinkedHashSet<>();
        for (CategoryConfirmationItem item : items) {
            batchTxIds.add(item.getBankTransactionId());
        }

        List<Long> txIds;
        if (recordIds != null && !recordIds.isEmpty()) {
            List<Long> distinctIds = recordIds.stream().distinct().toList();
            for (Long id : distinctIds) {
                if (!batchTxIds.contains(id)) {
                    throw new IllegalArgumentException(
                            "Transaction " + id + " does not belong to confirmation batch " + batchId);
                }
            }
            txIds = distinctIds;
        } else {
            txIds = new ArrayList<>(batchTxIds);
        }

        if (txIds.isEmpty()) {
            throw new IllegalArgumentException("Batch " + batchId + " has no transactions");
        }

        ensureCategoryExists(target);

        int updated = applyCategoryToRecords(txIds, target, changedBy, "Batch confirmation " + batchId);

        // Unpicked transactions in a partial confirmation go back to NEEDS_CONFIRMATION for review.
        Set<Long> confirmedSet = new HashSet<>(txIds);
        for (Long id : batchTxIds) {
            if (!confirmedSet.contains(id)) {
                bankTxRepo.findById(id).ifPresent(tx -> {
                    if ("PENDING_CONFIRMATION".equals(tx.getDetectionStatus())) {
                        tx.setDetectionStatus("NEEDS_CONFIRMATION");
                        bankTxRepo.save(tx);
                    }
                });
            }
        }

        batch.setStatus("CONFIRMED");
        batch.setProposedCategory(target);
        batch.setRecordCount(updated);
        batch.setResolvedAt(LocalDateTime.now());
        batch.setResolvedBy(changedBy);
        batchRepo.save(batch);

        refreshImportBatchCounts(batch.getImportBatchId());

        log.info("Confirmation batch {} confirmed as '{}' ({} records) by {}",
                batchId, target, updated, changedBy);
        return new ConfirmBatchResponse(batchId, target, updated, "Batch confirmed");
    }

    /** Reject a batch: keep the records uncategorized and close the batch out. */
    @Transactional
    public void rejectBatch(Long batchId, String changedBy) {
        CategoryConfirmationBatch batch = batchRepo.findById(batchId)
                .orElseThrow(() -> new IllegalArgumentException("Confirmation batch not found: " + batchId));

        if (!"PENDING".equals(batch.getStatus())) {
            throw new IllegalStateException(
                    "Batch " + batchId + " is already " + batch.getStatus());
        }

        batch.setStatus("REJECTED");
        batch.setResolvedAt(LocalDateTime.now());
        batch.setResolvedBy(changedBy);
        batchRepo.save(batch);

        List<CategoryConfirmationItem> items = itemRepo.findByConfirmationBatchId(batchId);
        for (CategoryConfirmationItem item : items) {
            bankTxRepo.findById(item.getBankTransactionId()).ifPresent(tx -> {
                tx.setDetectionStatus("REJECTED");
                bankTxRepo.save(tx);
            });
        }
        log.info("Confirmation batch {} rejected by {}", batchId, changedBy);
    }

    /**
     * Allow the user to pick specific transactions that belong to a category
     * (from any detection state). Learns from the selection so subsequent
     * imports auto-categorize matching transactions to this user pre-selection.
     */
    @Transactional
    public AssignCategoryResponse pickTransactionsForCategory(
            String category, List<Long> transactionIds, String changedBy) {
        if (category == null || category.isBlank() || "UNCATEGORIZED".equalsIgnoreCase(category.trim())) {
            throw new IllegalArgumentException("Category must not be blank or UNCATEGORIZED");
        }
        if (transactionIds == null || transactionIds.isEmpty()) {
            throw new IllegalArgumentException("At least one transactionId must be provided");
        }

        String target = category.trim();
        List<Long> uniqueIds = transactionIds.stream().distinct().toList();

        List<BankTransaction> found = bankTxRepo.findAllById(uniqueIds);
        if (found.size() != uniqueIds.size()) {
            Set<Long> foundIds = new HashSet<>();
            for (BankTransaction tx : found) {
                foundIds.add(tx.getId());
            }
            List<Long> missing = uniqueIds.stream().filter(id -> !foundIds.contains(id)).toList();
            throw new IllegalArgumentException("Bank transactions not found: " + missing);
        }

        ensureCategoryExists(target);

        int updated = applyCategoryToRecords(
                uniqueIds, target, changedBy, "User selection via detection controller");

        // Detach picked transactions from any pending confirmation batches and
        // close batches that now have no remaining pending items.
        Set<Long> affectedConfirmationBatchIds = new HashSet<>();
        for (Long txId : uniqueIds) {
            for (CategoryConfirmationItem item : itemRepo.findByBankTransactionId(txId)) {
                affectedConfirmationBatchIds.add(item.getConfirmationBatchId());
            }
        }
        if (!affectedConfirmationBatchIds.isEmpty()) {
            itemRepo.deleteByBankTransactionIdIn(uniqueIds);
            for (Long cbId : affectedConfirmationBatchIds) {
                batchRepo.findById(cbId).ifPresent(cb -> {
                    if (!"PENDING".equals(cb.getStatus())) return;
                    long remaining = itemRepo.countByConfirmationBatchId(cbId);
                    if (remaining == 0) {
                        cb.setStatus("CONFIRMED");
                        cb.setProposedCategory(target);
                        cb.setRecordCount(0);
                        cb.setResolvedAt(LocalDateTime.now());
                        cb.setResolvedBy(changedBy);
                    } else {
                        cb.setRecordCount((int) remaining);
                    }
                    batchRepo.save(cb);
                });
            }
        }

        Set<Long> affectedImportBatchIds = new HashSet<>();
        for (BankTransaction tx : found) {
            if (tx.getImportBatch() != null) {
                affectedImportBatchIds.add(tx.getImportBatch().getId());
            }
        }
        for (Long ibId : affectedImportBatchIds) {
            refreshImportBatchCounts(ibId);
        }

        log.info("Assigned {} transactions to category '{}' by {}", updated, target, changedBy);
        return new AssignCategoryResponse(target, updated, uniqueIds, "Transactions assigned to category");
    }

    // ------------------------------------------------------------------ phase 1

    /**
     * Learn how this user maps descriptions to categories, from two sources:
     *  - the audit log (every manual re-categorization or confirmation the user made)
     *  - transactions the user categorized by hand
     *
     * Returns description(normalized) -> weighted vote for the category.
     */
    Map<String, Vote> phase1LearnPriorDecisions(CategoryDetectionJob job) {
        Map<String, Map<String, Long>> votes = new HashMap<>();

        for (Object[] row : auditLogRepo.aggregateUserDecisions()) {
            String desc = (String) row[0];
            String cat  = (String) row[1];
            long   n    = ((Number) row[2]).longValue();
            addVotes(votes, desc, cat, n);
        }
        for (Object[] row : bankTxRepo.aggregateManualDecisions()) {
            String desc = (String) row[0];
            String cat  = (String) row[1];
            long   n    = ((Number) row[2]).longValue();
            addVotes(votes, desc, cat, n);
        }

        Map<String, Vote> result = new HashMap<>(votes.size());
        for (Map.Entry<String, Map<String, Long>> e : votes.entrySet()) {
            String normalized = normalize(e.getKey());
            if (normalized == null) continue;
            Vote vote = result.computeIfAbsent(normalized, k -> new Vote());
            for (Map.Entry<String, Long> c : e.getValue().entrySet()) {
                vote.add(c.getKey(), c.getValue());
            }
        }

        log.debug("Prior learning: {} distinct descriptions with user decisions", result.size());
        return result;
    }

    private void addVotes(Map<String, Map<String, Long>> votes, String desc, String cat, long n) {
        String normalized = normalize(desc);
        if (normalized == null || cat == null || cat.isBlank()) return;
        votes.computeIfAbsent(normalized, k -> new HashMap<>()).merge(cat, n, Long::sum);
    }

    // ------------------------------------------------------------------ phase 2

    /**
     * Score every uncategorized (or tentative) record and assign a category
     * where confident, honoring prior user pre-selections and enabled rules.
     */
    Phase2Result phase2ScoreAndTag(CategoryDetectionJob job, Map<String, Vote> learned) {
        List<BankTransaction> txs = bankTxRepo.findByImportBatchId(job.getImportBatchId());
        job.setRecordsScanned(txs.size());

        List<CategoryRule> rules = ruleRepo.findByEnabledTrueOrderByPriorityAsc();
        Map<Long, String> proposedHints = new HashMap<>();

        int autoTagged = 0;
        int changed = 0;
        for (BankTransaction tx : txs) {
            if (tx.isManualCategory() || "CONFIRMED".equals(tx.getDetectionStatus())) {
                if (!"CONFIRMED".equals(tx.getDetectionStatus()) || tx.getDetectionConfidence() == null) {
                    tx.setDetectionStatus("CONFIRMED");
                    if (tx.getDetectionConfidence() == null) tx.setDetectionConfidence(1.0);
                    changed++;
                }
                continue;
            }

            if (tx.getCategory() != null && !tx.getCategory().isBlank()
                    && !"TENTATIVE".equals(tx.getDetectionStatus())) {
                // Already tagged by rule during import
                if (tx.getDetectionStatus() == null || "PENDING".equals(tx.getDetectionStatus())) {
                    tx.setDetectionStatus("AUTO");
                }
                if (tx.getDetectionConfidence() == null) {
                    tx.setDetectionConfidence(1.0);
                }
                if (tx.getConfidence() == null) {
                    tx.setConfidence(tx.getDetectionConfidence());
                }
                autoTagged++;
                changed++;
                continue;
            }

            // 2a. rules — first matching rule (priority order) wins
            double ruleScore = 0.0;
            String  ruleCategory = null;
            String  rulePattern  = null;
            if (tx.getDescription() != null) {
                for (CategoryRule rule : rules) {
                    if (matches(rule, tx.getDescription())) {
                        ruleScore = ruleScore(rule);
                        ruleCategory = rule.getCategory();
                        rulePattern  = rule.getPattern();
                        break;
                    }
                }
            }

            // 2b. learned votes — user's prior pre-selection for this description
            Vote vote = (tx.getDescription() != null)
                    ? learned.get(normalize(tx.getDescription())) : null;
            String learnedCategory = vote != null ? vote.top() : null;
            double learnedScore   = vote != null ? vote.confidence() : 0.0;

            // 2c. combine — prefer user's pre-selection when it agrees with a rule
            //     or when learned confidence meets/exceeds rule confidence
            double bestScore;
            String bestCategory;
            String bestPattern;

            if (learnedCategory != null
                    && (ruleCategory == null || learnedCategory.equals(ruleCategory) || learnedScore >= ruleScore)) {
                bestScore = Math.max(ruleScore, learnedScore);
                bestCategory = learnedCategory;
                bestPattern  = (rulePattern != null && learnedCategory.equals(ruleCategory))
                        ? rulePattern
                        : "learned:" + tx.getDescription();
            } else {
                bestScore = ruleScore;
                bestCategory = ruleCategory;
                bestPattern  = rulePattern;
            }

            tx.setDetectionConfidence(round(bestScore));
            tx.setConfidence(tx.getDetectionConfidence());

            if (bestScore >= HIGH_THRESHOLD && bestCategory != null) {
                ensureCategoryExists(bestCategory);
                tx.setCategory(bestCategory);
                tx.setAutoTagged(true);
                tx.setManualCategory(false);
                tx.setMatchedRule(truncate(bestPattern, 500));
                tx.setDetectionStatus("AUTO");
                autoTagged++;
            } else if (bestScore >= MED_THRESHOLD && bestCategory != null) {
                ensureCategoryExists(bestCategory);
                tx.setCategory(bestCategory);       // tentative — visible, still correctable
                tx.setAutoTagged(true);
                tx.setManualCategory(false);
                tx.setMatchedRule(truncate(bestPattern, 500));
                tx.setDetectionStatus("TENTATIVE");
                autoTagged++;
            } else {
                if (bestCategory != null && bestScore >= LOW_THRESHOLD) {
                    proposedHints.put(tx.getId(), bestCategory);
                }
                tx.setDetectionStatus(bestScore >= LOW_THRESHOLD ? "NEEDS_CONFIRMATION" : "UNMATCHED");
            }
            changed++;
        }

        if (changed > 0) bankTxRepo.saveAll(txs);
        return new Phase2Result(autoTagged, proposedHints);
    }

    /** Weighted score in [0,1] for a rule hit: reliability of the rule itself. */
    private double ruleScore(CategoryRule rule) {
        int hits = rule.getHitCount();
        int overrides = rule.getOverrideCount();
        if (hits <= 0) return 0.85;                       // newly learned or user-created rule
        double accuracy = (double) (hits - overrides) / hits;
        double sampleWeight = Math.min(1.0, hits / 5.0);
        return clamp(0.55 + 0.45 * accuracy * sampleWeight);
    }

    private boolean matches(CategoryRule rule, String description) {
        if (description == null || rule.getPattern() == null) return false;
        String desc = rule.isCaseInsensitive() ? description.toLowerCase() : description;
        String pattern = rule.isCaseInsensitive() ? rule.getPattern().toLowerCase() : rule.getPattern();
        try {
            if (rule.isRegex()) {
                return Pattern.compile(pattern).matcher(desc).find();
            }
            return desc.contains(pattern);
        } catch (Exception e) {
            log.warn("Rule {} has invalid pattern '{}': {}", rule.getId(), rule.getPattern(), e.getMessage());
            return false;
        }
    }

    // ------------------------------------------------------------------ phase 3

    /**
     * Group the still-ambiguous/unmatched records by description similarity so the user
     * can confirm a whole batch at once instead of one record at a time.
     * Returns the number of confirmation batches created.
     */
    int phase3ClusterAmbiguous(CategoryDetectionJob job, Map<Long, String> proposedHints) {
        List<BankTransaction> ambiguous = bankTxRepo.findByImportBatchIdAndDetectionStatusIn(
                job.getImportBatchId(), List.of("NEEDS_CONFIRMATION", "UNMATCHED"));

        if (ambiguous.isEmpty()) {
            return 0;
        }

        Map<String, List<BankTransaction>> clusters = new LinkedHashMap<>();
        for (BankTransaction tx : ambiguous) {
            clusters.computeIfAbsent(clusterKey(tx.getDescription()), k -> new ArrayList<>()).add(tx);
        }

        int created = 0;
        for (List<BankTransaction> group : clusters.values()) {
            // Singletons or batches past the cap stay NEEDS_CONFIRMATION for individual selection.
            if (group.size() < 2 || created >= MAX_BATCHES) {
                for (BankTransaction tx : group) {
                    tx.setDetectionStatus("NEEDS_CONFIRMATION");
                    bankTxRepo.save(tx);
                }
                continue;
            }

            String proposed = guessCategory(group, proposedHints);

            CategoryConfirmationBatch batch = new CategoryConfirmationBatch();
            batch.setDetectionJobId(job.getId());
            batch.setImportBatchId(job.getImportBatchId());
            batch.setProposedCategory(proposed);
            batch.setConfidence(round(averageConfidence(group)));
            batch.setRecordCount(group.size());
            batch.setStatus("PENDING");
            batch.setSampleDescription(group.get(0).getDescription());
            batch = batchRepo.save(batch);

            for (BankTransaction tx : group) {
                CategoryConfirmationItem item = new CategoryConfirmationItem();
                item.setConfirmationBatchId(batch.getId());
                item.setBankTransactionId(tx.getId());
                itemRepo.save(item);

                tx.setDetectionStatus("PENDING_CONFIRMATION");
                bankTxRepo.save(tx);
            }
            created++;
        }

        log.debug("Clustered {} ambiguous records into {} confirmation batches",
                ambiguous.size(), created);
        return created;
    }

    /** Cluster key: the first few meaningful words of the description, lowercased. */
    private String clusterKey(String description) {
        if (description == null || description.isBlank()) return "unknown";
        Set<String> noise = Set.of("the", "a", "an", "of", "to", "in", "for", "and",
                "with", "on", "at", "from", "by", "vietcombank", "techcombank");
        String[] words = description.toLowerCase().split("\\s+");
        List<String> key = Arrays.stream(words)
                .filter(w -> !w.isBlank())
                .filter(w -> !noise.contains(w))
                .limit(2)
                .toList();
        return key.isEmpty() ? "unknown" : String.join(" ", key);
    }

    /** Best category guess for a cluster: majority of any categories or hints present. */
    private String guessCategory(List<BankTransaction> group, Map<Long, String> proposedHints) {
        Map<String, Long> counts = new HashMap<>();
        for (BankTransaction tx : group) {
            String candidate = (tx.getCategory() != null && !tx.getCategory().isBlank())
                    ? tx.getCategory()
                    : proposedHints.get(tx.getId());
            if (candidate != null && !candidate.isBlank()) {
                counts.merge(candidate, 1L, Long::sum);
            }
        }
        if (counts.isEmpty()) return "UNCATEGORIZED";
        return counts.entrySet().stream()
                .max(Map.Entry.comparingByValue())
                .map(Map.Entry::getKey)
                .orElse("UNCATEGORIZED");
    }

    private double averageConfidence(List<BankTransaction> group) {
        return group.stream()
                .mapToDouble(tx -> tx.getDetectionConfidence() != null ? tx.getDetectionConfidence() : 0.0)
                .average()
                .orElse(0.0);
    }

    // ------------------------------------------------------------------ phase 4

    /**
     * Make sure every category referenced by this batch exists in `categories`,
     * creating user-defined categories where needed.
     */
    int phase4AutoCreateCategories(CategoryDetectionJob job) {
        Set<String> referenced = new HashSet<>();
        for (BankTransaction tx : bankTxRepo.findByImportBatchId(job.getImportBatchId())) {
            if (tx.getCategory() != null && !tx.getCategory().isBlank()) {
                referenced.add(tx.getCategory());
            }
        }

        int created = 0;
        for (String name : referenced) {
            if (categoryRepo.findByName(name).isPresent()) continue;
            if (!ensureCategoryExists(name)) continue;
            created++;
            log.debug("Auto-created category '{}' during detection", name);
        }
        return created;
    }

    /** Create the category if it is missing; returns true when it was created. */
    private boolean ensureCategoryExists(String name) {
        if (name == null || name.isBlank()) return false;
        if ("UNCATEGORIZED".equalsIgnoreCase(name)) return false;
        if (categoryRepo.findByName(name).isPresent()) return false;

        Category category = new Category();
        category.setName(name);
        category.setType("EXPENSE");
        category.setSystemDefined(false);
        category.setDescription("Auto-created by category detection");
        categoryRepo.save(category);
        return true;
    }

    // ------------------------------------------------------------------ helpers

    /**
     * Apply a category to records: update each transaction, write an audit row,
     * and learn a rule so later imports benefit.
     */
    private int applyCategoryToRecords(List<Long> txIds, String category,
                                       String changedBy, String reason) {
        int updated = 0;
        for (Long id : txIds) {
            BankTransaction tx = bankTxRepo.findById(id).orElse(null);
            if (tx == null) continue;

            String old = tx.getCategory();
            String oldMatchedRule = tx.getMatchedRule();
            boolean wasAutoTagged = tx.isAutoTagged();

            tx.setCategory(category);
            tx.setManualCategory(true);
            tx.setAutoTagged(false);
            tx.setMatchedRule(null);
            tx.setDetectionStatus("CONFIRMED");
            tx.setDetectionConfidence(1.0);
            tx.setConfidence(1.0);
            tx.setConfirmedAt(LocalDateTime.now());
            tx.setUpdatedAt(LocalDateTime.now());
            bankTxRepo.save(tx);

            CategoryAuditLog audit = new CategoryAuditLog();
            audit.setBankTransaction(tx);
            audit.setOldCategory(old);
            audit.setNewCategory(category);
            audit.setChangedBy(changedBy);
            audit.setReason(reason);
            auditLogRepo.save(audit);

            String overridePattern = (oldMatchedRule != null && !oldMatchedRule.startsWith("learned:"))
                    ? oldMatchedRule
                    : null;
            if (wasAutoTagged || overridePattern != null || old == null || !category.equals(old)) {
                categoryRuleService.learnFromOverride(overridePattern, category, tx.getDescription());
            }

            updated++;
        }
        return updated;
    }

    private void refreshImportBatchCounts(Long importBatchId) {
        importBatchRepo.findById(importBatchId).ifPresent(batch -> {
            List<BankTransaction> txs = bankTxRepo.findByImportBatchId(importBatchId);
            int autoCount = 0;
            int manualCount = 0;
            int uncategorizedCount = 0;
            for (BankTransaction tx : txs) {
                if (tx.getCategory() == null || tx.getCategory().isBlank()) {
                    uncategorizedCount++;
                } else if (tx.isManualCategory()) {
                    manualCount++;
                } else {
                    autoCount++;
                }
            }
            batch.setTotalRecords(txs.size());
            batch.setAutoTaggedRecords(autoCount);
            batch.setManualTaggedRecords(manualCount);
            batch.setUncategorizedRecords(uncategorizedCount);
            batch.setUpdatedAt(LocalDateTime.now());
            importBatchRepo.save(batch);
        });
    }

    /** Normalize a description for matching: lowercased, alphanumerics only. */
    private String normalize(String description) {
        if (description == null) return null;
        String n = description.toLowerCase().replaceAll("[^a-z0-9 ]", " ").trim().replaceAll("\\s+", " ");
        return n.isBlank() ? null : n;
    }

    private static String truncate(String s, int maxLen) {
        if (s == null || s.length() <= maxLen) return s;
        return s.substring(0, maxLen);
    }

    private static double clamp(double v) {
        return Math.max(0.0, Math.min(1.0, v));
    }

    private static double round(double v) {
        return Math.round(clamp(v) * 1000.0) / 1000.0;
    }

    private static String rootMessage(Throwable t) {
        Throwable cur = t;
        while (cur.getCause() != null && cur.getCause() != cur) cur = cur.getCause();
        return cur.getClass().getSimpleName() + ": " + cur.getMessage();
    }

    /** Run a unit of detection work in its own transaction. */
    private <T> T runInTransaction(Supplier<T> work) {
        TransactionTemplate template = new TransactionTemplate(txManager);
        return template.execute(status -> work.get());
    }

    record Phase2Result(int autoTagged, Map<Long, String> proposedHints) {}

    /** Weighted category votes learned from prior user decisions. */
    static final class Vote {
        final Map<String, Long> counts = new HashMap<>();

        void add(String category, long n) {
            counts.merge(category, n, Long::sum);
        }

        String top() {
            return counts.entrySet().stream()
                    .max(Map.Entry.comparingByValue())
                    .map(Map.Entry::getKey)
                    .orElse(null);
        }

        /**
         * Fraction of votes for the top category. Unanimous prior user
         * pre-selections are trusted immediately; conflicting history requires
         * multiple samples.
         */
        double confidence() {
            long total = counts.values().stream().mapToLong(Long::longValue).sum();
            if (total <= 0) return 0.0;
            long topN = counts.values().stream().mapToLong(Long::longValue).max().orElse(0);
            double purity = (double) topN / total;
            if (purity == 1.0) {
                return total >= 2 ? 0.95 : 0.85;
            }
            double sampleWeight = Math.min(1.0, total / 3.0);
            return clamp(purity * sampleWeight);
        }
    }

    private CategoryConfirmationBatchResponse toBatchDto(CategoryConfirmationBatch b) {
        CategoryConfirmationBatchResponse r = new CategoryConfirmationBatchResponse();
        r.setId(b.getId());
        r.setDetectionJobId(b.getDetectionJobId());
        r.setImportBatchId(b.getImportBatchId());
        r.setProposedCategory(b.getProposedCategory());
        r.setConfidence(b.getConfidence() != null ? b.getConfidence() : 0.0);
        r.setRecordCount(b.getRecordCount());
        r.setStatus(b.getStatus());
        r.setSampleDescription(b.getSampleDescription());
        r.setCreatedAt(b.getCreatedAt());
        r.setResolvedAt(b.getResolvedAt());
        r.setResolvedBy(b.getResolvedBy());

        List<CategoryConfirmationItem> items = itemRepo.findByConfirmationBatchId(b.getId());
        if (!items.isEmpty()) {
            List<Long> txIds = items.stream().map(CategoryConfirmationItem::getBankTransactionId).toList();
            List<BankTransactionRecordDto> txDtos = bankTxRepo.findAllById(txIds).stream()
                    .map(this::toRecordDto)
                    .toList();
            r.setTransactions(txDtos);
        } else {
            r.setTransactions(List.of());
        }
        return r;
    }

    private BankTransactionRecordDto toRecordDto(BankTransaction tx) {
        BankTransactionRecordDto dto = new BankTransactionRecordDto();
        dto.setId(tx.getId());
        dto.setImportBatchId(tx.getImportBatch() != null ? tx.getImportBatch().getId() : null);
        dto.setTransactionDate(tx.getTransactionDate());
        dto.setValueDate(tx.getValueDate());
        dto.setDescription(tx.getDescription());
        dto.setReference(tx.getReference());
        dto.setAmount(tx.getAmount());
        dto.setCurrency(tx.getCurrency());
        dto.setRunningBalance(tx.getRunningBalance());
        dto.setCategory(tx.getCategory());
        dto.setManualCategory(tx.isManualCategory());
        dto.setAutoTagged(tx.isAutoTagged());
        dto.setMatchedRule(tx.getMatchedRule());
        dto.setConfidence(tx.getConfidence());
        dto.setDetectionStatus(tx.getDetectionStatus());
        dto.setDetectionConfidence(tx.getDetectionConfidence());
        dto.setConfirmedAt(tx.getConfirmedAt());
        dto.setNotes(tx.getNotes());
        dto.setCreatedAt(tx.getCreatedAt());
        dto.setUpdatedAt(tx.getUpdatedAt());
        return dto;
    }

    private CategoryDetectionJobResponse toJobDto(CategoryDetectionJob j) {
        CategoryDetectionJobResponse r = new CategoryDetectionJobResponse();
        r.setId(j.getId());
        r.setImportBatchId(j.getImportBatchId());
        r.setStatus(j.getStatus());
        r.setPhase(j.getPhase());
        r.setRecordsScanned(j.getRecordsScanned());
        r.setAutoCategorized(j.getAutoCategorized());
        r.setNeedsConfirmation(j.getNeedsConfirmation());
        r.setCategoriesCreated(j.getCategoriesCreated());
        r.setErrorMessage(j.getErrorMessage());
        r.setStartedAt(j.getStartedAt());
        r.setFinishedAt(j.getFinishedAt());
        return r;
    }

    /** Simple DTO for confirmation responses. */
    public record ConfirmBatchResponse(
            Long batchId,
            String category,
            int recordsUpdated,
            String message
    ) {}

    /** Simple DTO for picking transactions into a category. */
    public record AssignCategoryResponse(
            String category,
            int recordsUpdated,
            List<Long> transactionIds,
            String message
    ) {}
}
