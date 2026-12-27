package com.property.transaction.repository;

import com.property.transaction.domain.Category;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface CategoryRepository extends JpaRepository<Category, Long> {

    List<Category> findByTypeOrderByName(String type);

    List<Category> findBySystemDefinedTrueOrderByName();

    List<Category> findBySystemDefinedFalseOrderByName();

    java.util.Optional<Category> findByName(String name);
}