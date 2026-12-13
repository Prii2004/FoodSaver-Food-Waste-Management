
package com.foodsaver;

import jakarta.servlet.http.HttpSession;

import java.math.BigDecimal;
import java.sql.Date;
import java.sql.Timestamp;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/food")
@CrossOrigin(origins = "http://127.0.0.1:5500", allowCredentials = "true")
public class FoodUsageController {

    private final JdbcTemplate jdbcTemplate;

    public FoodUsageController(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    private int getUserId(HttpSession session) {
        Object userId = session.getAttribute("userId");

        if (userId == null) {
            throw new ResponseStatusException(
                HttpStatus.UNAUTHORIZED, "Please login first");
        }

        return ((Number) userId).intValue();
    }

    public static class ConsumptionRequest {
        public String foodName;
        public BigDecimal quantity;
        public String unit;
    }

    private String normalizeUnit(String unit) {
        String normalized = unit.trim().toLowerCase();

        if (normalized.equals("l")) {
            return "litre";
        }

        return normalized;
    }

    private void validateRequest(ConsumptionRequest request) {
        if (request.foodName == null || request.foodName.isBlank()) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST, "Food name is required.");
        }

        if (request.quantity == null ||
                request.quantity.compareTo(BigDecimal.ZERO) <= 0) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Enter a quantity greater than zero.");
        }

        if (request.unit == null || request.unit.isBlank()) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST, "Quantity unit is required.");
        }
    }

    private Map<String, Object> saveConsumption(
            ConsumptionRequest request,
            int userId,
            String transactionId,
            Timestamp usedAt) {

        validateRequest(request);

        String foodName = request.foodName.trim();
        String unit = normalizeUnit(request.unit);

        BigDecimal remainingToUse = request.quantity;

        List<Map<String, Object>> batches = jdbcTemplate.queryForList(
            "SELECT id, quantity, expiry_date FROM food_items " +
            "WHERE user_id = ? " +
            "AND LOWER(TRIM(name)) = LOWER(?) " +
            "AND LOWER(unit) = LOWER(?) " +
            "AND quantity > 0 AND expiry_date >= CURRENT_DATE " +
            "ORDER BY expiry_date ASC, id ASC FOR UPDATE",
            userId, foodName, unit
        );

        BigDecimal available = batches.stream()
            .map(row -> new BigDecimal(row.get("quantity").toString()))
            .reduce(BigDecimal.ZERO, BigDecimal::add);

        if (available.compareTo(request.quantity) < 0) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Insufficient non-expired stock. Available: " +
                available.stripTrailingZeros().toPlainString() + " " + unit
            );
        }

        List<Map<String, Object>> deductions = new ArrayList<>();

        for (Map<String, Object> batch : batches) {

            if (remainingToUse.compareTo(BigDecimal.ZERO) <= 0) {
                break;
            }

            int batchId = ((Number) batch.get("id")).intValue();

            BigDecimal batchQuantity =
                new BigDecimal(batch.get("quantity").toString());

            BigDecimal used = batchQuantity.min(remainingToUse);
            BigDecimal newQuantity = batchQuantity.subtract(used);

            LocalDate expiryDate = batch.get("expiry_date") instanceof Date
                ? ((Date) batch.get("expiry_date")).toLocalDate()
                : LocalDate.parse(batch.get("expiry_date").toString());

            jdbcTemplate.update(
                "UPDATE food_items SET quantity = ? " +
                "WHERE id = ? AND user_id = ?",
                newQuantity, batchId, userId
            );

            jdbcTemplate.update(
                "INSERT INTO food_usage_history " +
                "(transaction_id, food_item_id, food_name, quantity_used, " +
                "unit, batch_expiry_date, remaining_quantity_after, " +
                "used_at, user_id) " +
                "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                transactionId, batchId, foodName, used, unit,
                expiryDate, newQuantity, usedAt, userId
            );

            Map<String, Object> deduction = new LinkedHashMap<>();
            deduction.put("batchId", batchId);
            deduction.put("quantityUsed",
                used.stripTrailingZeros().toPlainString());
            deduction.put("remainingQuantity",
                newQuantity.stripTrailingZeros().toPlainString());
            deduction.put("expiryDate", expiryDate.toString());

            deductions.add(deduction);

            remainingToUse = remainingToUse.subtract(used);
        }

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("message", "Food consumption saved successfully.");
        result.put("transactionId", transactionId);
        result.put("foodName", foodName);
        result.put("quantityUsed",
            request.quantity.stripTrailingZeros().toPlainString());
        result.put("unit", unit);
        result.put("deductions", deductions);

        return result;
    }

    @PostMapping("/consume")
    @Transactional
    public Map<String, Object> consumeFood(
            @RequestBody ConsumptionRequest request,
            HttpSession session) {

        int userId = getUserId(session);

        return saveConsumption(
            request,
            userId,
            UUID.randomUUID().toString(),
            new Timestamp(System.currentTimeMillis())
        );
    }

    @GetMapping("/usage-history")
    public List<Map<String, Object>> getUsageHistory(
            HttpSession session) {

        int userId = getUserId(session);

        return jdbcTemplate.queryForList(
            "SELECT id, transaction_id, food_item_id, food_name, " +
            "quantity_used, unit, batch_expiry_date, " +
            "remaining_quantity_after, used_at " +
            "FROM food_usage_history " +
            "WHERE user_id = ? ORDER BY used_at DESC, id DESC",
            userId
        );
    }

    private List<Map<String, Object>> getTransactionRows(
            String transactionId, int userId) {

        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
            "SELECT id, food_item_id, food_name, quantity_used, unit, " +
            "used_at FROM food_usage_history " +
            "WHERE transaction_id = ? AND user_id = ? " +
            "ORDER BY id ASC FOR UPDATE",
            transactionId, userId
        );

        if (rows.isEmpty()) {
            throw new ResponseStatusException(
                HttpStatus.NOT_FOUND, "Usage record not found.");
        }

        return rows;
    }

    private void restoreTransaction(
            List<Map<String, Object>> rows, int userId) {

        for (Map<String, Object> row : rows) {

            Object batchValue = row.get("food_item_id");

            if (batchValue == null) {
                throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "This older usage record cannot be restored safely.");
            }

            int batchId = ((Number) batchValue).intValue();

            BigDecimal quantity =
                new BigDecimal(row.get("quantity_used").toString());

            jdbcTemplate.update(
                "UPDATE food_items SET quantity = quantity + ? " +
                "WHERE id = ? AND user_id = ?",
                quantity, batchId, userId
            );

            Timestamp usedAt = (Timestamp) row.get("used_at");
            int recordId = ((Number) row.get("id")).intValue();

            jdbcTemplate.update(
                "UPDATE food_usage_history " +
                "SET remaining_quantity_after = " +
                "remaining_quantity_after + ? " +
                "WHERE food_item_id = ? AND user_id = ? " +
                "AND (used_at > ? OR (used_at = ? AND id > ?))",
                quantity, batchId, userId,
                usedAt, usedAt, recordId
            );
        }
    }

    @PutMapping("/usage-history/{transactionId}")
    @Transactional
    public Map<String, Object> editUsage(
            @PathVariable String transactionId,
            @RequestBody ConsumptionRequest request,
            HttpSession session) {

        int userId = getUserId(session);
        validateRequest(request);

        List<Map<String, Object>> rows =
            getTransactionRows(transactionId, userId);

        Timestamp originalUsedAt = (Timestamp) rows.get(0).get("used_at");

        restoreTransaction(rows, userId);

        jdbcTemplate.update(
            "DELETE FROM food_usage_history " +
            "WHERE transaction_id = ? AND user_id = ?",
            transactionId, userId
        );

        return saveConsumption(
            request, userId, transactionId, originalUsedAt
        );
    }

    @DeleteMapping("/usage-history/{transactionId}")
    @Transactional
    public Map<String, String> deleteUsage(
            @PathVariable String transactionId,
            HttpSession session) {

        int userId = getUserId(session);

        List<Map<String, Object>> rows =
            getTransactionRows(transactionId, userId);

        restoreTransaction(rows, userId);

        jdbcTemplate.update(
            "DELETE FROM food_usage_history " +
            "WHERE transaction_id = ? AND user_id = ?",
            transactionId, userId
        );

        return Map.of(
            "message", "Usage record deleted and stock restored successfully."
        );
    }
}