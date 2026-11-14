package com.property.transaction.service;

import com.property.transaction.domain.Category;
import com.property.transaction.domain.CategoryRule;
import com.property.transaction.dto.CategoryDto;
import com.property.transaction.dto.CategoryRuleDto;
import com.property.transaction.repository.CategoryRepository;
import com.property.transaction.repository.CategoryRuleRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/**
 * CRUD for categories and auto-categorization rules.
 */
@Service
@RequiredArgsConstructor
@Transactional
public class CategoryService {

    private final CategoryRepository categoryRepository;
    private final CategoryRuleRepository ruleRepository;

    // --- Categories ---

    public List<CategoryDto> listCategories(String type) {
        List<Category> categories = (type == null || type.isBlank())
                ? categoryRepository.findAll()
                : categoryRepository.findByTypeOrderByName(type);
        return categories.stream().map(this::toDto).toList();
    }

    public CategoryDto createCategory(CategoryDto request) {
        if (categoryRepository.findByName(request.getName()).isPresent()) {
            throw new IllegalArgumentException("Category already exists: " + request.getName());
        }
        Category category = new Category();
        category.setName(request.getName());
        category.setDescription(request.getDescription());
        category.setType(request.getType() != null ? request.getType() : "EXPENSE");
        category.setSystemDefined(false);
        Category saved = categoryRepository.save(category);
        return toDto(saved);
    }

    public CategoryDto updateCategory(Long id, CategoryDto request) {
        Category category = categoryRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Category not found: " + id));
        if (request.getDescription() != null) category.setDescription(request.getDescription());
        if (request.getType() != null) category.setType(request.getType());
        Category saved = categoryRepository.save(category);
        return toDto(saved);
    }

    public void deleteCategory(Long id) {
        Category category = categoryRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Category not found: " + id));
        if (category.isSystemDefined()) {
            throw new IllegalArgumentException("Cannot delete system-defined category: " + category.getName());
        }
        categoryRepository.delete(category);
    }

    // --- Rules ---

    public List<CategoryRuleDto> listRules() {
        return ruleRepository.findAll().stream()
                .sorted((a, b) -> Integer.compare(a.getPriority(), b.getPriority()))
                .map(this::toDto)
                .toList();
    }

    public CategoryRuleDto createRule(CategoryRuleDto request) {
        CategoryRule rule = new CategoryRule();
        rule.setPattern(request.getPattern());
        rule.setRegex(request.isRegex());
        rule.setCaseInsensitive(request.isCaseInsensitive());
        rule.setCategory(request.getCategory());
        rule.setPriority(request.getPriority());
        rule.setEnabled(request.isEnabled());
        rule.setHitCount(0);
        rule.setOverrideCount(0);
        CategoryRule saved = ruleRepository.save(rule);
        return toDto(saved);
    }

    public CategoryRuleDto updateRule(Long ruleId, CategoryRuleDto request) {
        CategoryRule rule = ruleRepository.findById(ruleId)
                .orElseThrow(() -> new IllegalArgumentException("Rule not found: " + ruleId));
        if (request.getPattern() != null) rule.setPattern(request.getPattern());
        rule.setRegex(request.isRegex());
        rule.setCaseInsensitive(request.isCaseInsensitive());
        if (request.getCategory() != null) rule.setCategory(request.getCategory());
        rule.setPriority(request.getPriority());
        rule.setEnabled(request.isEnabled());
        CategoryRule saved = ruleRepository.save(rule);
        return toDto(saved);
    }

    public void deleteRule(Long ruleId) {
        ruleRepository.deleteById(ruleId);
    }

    public CategoryRuleDto toggleRule(Long ruleId, boolean enabled) {
        CategoryRule rule = ruleRepository.findById(ruleId)
                .orElseThrow(() -> new IllegalArgumentException("Rule not found: " + ruleId));
        rule.setEnabled(enabled);
        CategoryRule saved = ruleRepository.save(rule);
        return toDto(saved);
    }

    private CategoryDto toDto(Category c) {
        CategoryDto dto = new CategoryDto();
        dto.setId(c.getId());
        dto.setName(c.getName());
        dto.setDescription(c.getDescription());
        dto.setType(c.getType());
        dto.setSystemDefined(c.isSystemDefined());
        dto.setCreatedAt(c.getCreatedAt());
        dto.setUpdatedAt(c.getUpdatedAt());
        return dto;
    }

    private CategoryRuleDto toDto(CategoryRule r) {
        CategoryRuleDto dto = new CategoryRuleDto();
        dto.setId(r.getId());
        dto.setPattern(r.getPattern());
        dto.setRegex(r.isRegex());
        dto.setCaseInsensitive(r.isCaseInsensitive());
        dto.setCategory(r.getCategory());
        dto.setPriority(r.getPriority());
        dto.setEnabled(r.isEnabled());
        dto.setHitCount(r.getHitCount());
        dto.setOverrideCount(r.getOverrideCount());
        dto.setCreatedAt(r.getCreatedAt());
        dto.setUpdatedAt(r.getUpdatedAt());
        return dto;
    }
}