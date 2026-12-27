package com.property.transaction.repository;

import com.property.transaction.domain.CategoryDetectionJob;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface CategoryDetectionJobRepository extends JpaRepository<CategoryDetectionJob, Long> {

    List<CategoryDetectionJob> findByImportBatchId(Long importBatchId);

    java.util.Optional<CategoryDetectionJob> findFirstByImportBatchIdOrderByIdDesc(Long importBatchId);
}